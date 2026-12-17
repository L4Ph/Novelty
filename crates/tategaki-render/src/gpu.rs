//! Headless wgpu renderer: two instanced pipelines (glyph quads and
//! SDF rounded rects) drawing into an offscreen sRGB target.

use alloc::format;
use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;
use core::future::Future;
use core::pin::pin;
use core::sync::atomic::{AtomicBool, Ordering};
use core::task::{Context, Poll, Waker};

use crate::scene::{GlyphInstance, RectInstance, Scene};

const TARGET_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8UnormSrgb;

pub struct Renderer {
    device: wgpu::Device,
    queue: wgpu::Queue,
    bind_group_layout: wgpu::BindGroupLayout,
    glyph_pipeline: wgpu::RenderPipeline,
    rect_pipeline: wgpu::RenderPipeline,
    camera_buffer: wgpu::Buffer,
    adapter_info: String,
    format: wgpu::TextureFormat,
    /// Cached atlas texture/view and the generation it was uploaded for.
    atlas: Option<(wgpu::TextureView, u64)>,
}

impl Renderer {
    /// Create a headless device from the first available adapter.
    ///
    /// # Errors
    ///
    /// Returns an error when no wgpu adapter or device is available (for
    /// example in a CI container without a Vulkan/Metal driver).
    pub fn new() -> Result<Self, String> {
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
        let adapter = block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::LowPower,
            force_fallback_adapter: false,
            compatible_surface: None,
            ..Default::default()
        }))
        .or_else(|_| {
            block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::LowPower,
                force_fallback_adapter: true,
                compatible_surface: None,
                ..Default::default()
            }))
        })
        .map_err(|e| format!("no wgpu adapter: {e}"))?;
        let adapter_info = format!("{:?}", adapter.get_info());
        let (device, queue) = block_on(adapter.request_device(&wgpu::DeviceDescriptor {
            label: Some("tategaki"),
            required_features: wgpu::Features::empty(),
            required_limits: wgpu::Limits::downlevel_defaults().using_resolution(adapter.limits()),
            ..Default::default()
        }))
        .map_err(|e| format!("no wgpu device: {e}"))?;

        Ok(Self::from_device(
            device,
            queue,
            TARGET_FORMAT,
            adapter_info,
        ))
    }

    /// Build pipelines on an existing device, targeting `format`
    /// (for example a surface format chosen by the host).
    #[must_use]
    pub fn from_device(
        device: wgpu::Device,
        queue: wgpu::Queue,
        format: wgpu::TextureFormat,
        adapter_info: String,
    ) -> Self {
        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("tategaki"),
            source: wgpu::ShaderSource::Wgsl(include_str!("shader.wgsl").into()),
        });
        let bind_group_layout = create_bind_group_layout(&device);
        let pipeline_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("tategaki"),
            bind_group_layouts: &[Some(&bind_group_layout)],
            immediate_size: 0,
        });
        let (glyph_pipeline, rect_pipeline) =
            create_pipelines(&device, &shader, &pipeline_layout, format);
        let camera_buffer = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("camera"),
            size: 16,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        Self {
            device,
            queue,
            bind_group_layout,
            glyph_pipeline,
            rect_pipeline,
            camera_buffer,
            adapter_info,
            format,
            atlas: None,
        }
    }

    #[must_use]
    pub const fn device(&self) -> &wgpu::Device {
        &self.device
    }

    #[must_use]
    pub const fn queue(&self) -> &wgpu::Queue {
        &self.queue
    }

    #[must_use]
    pub const fn format(&self) -> wgpu::TextureFormat {
        self.format
    }

    #[must_use]
    pub fn adapter_info(&self) -> &str {
        &self.adapter_info
    }

    /// Render `scene` into an RGBA8 image (sRGB-encoded bytes, rows top-down).
    ///
    /// # Errors
    ///
    /// Returns an error when mapping the readback buffer fails.
    pub fn render(&mut self, scene: &Scene) -> Result<Vec<u8>, String> {
        let (width, height) = (scene.width, scene.height);
        let size = wgpu::Extent3d {
            width,
            height,
            depth_or_array_layers: 1,
        };
        let target = self.device.create_texture(&wgpu::TextureDescriptor {
            label: Some("target"),
            size,
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: self.format,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
            texture_binding_view_dimension: None,
        });
        let target_view = target.create_view(&wgpu::TextureViewDescriptor::default());
        let bind_group = self.create_bind_group(scene);
        let glyph_buffer = self.instance_buffer(&scene.glyphs);
        let rect_buffer = self.instance_buffer(&scene.rects);

        let mut encoder = self
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("tategaki"),
            });
        self.encode_pass(
            &mut encoder,
            &target_view,
            scene,
            &bind_group,
            glyph_buffer.as_ref(),
            rect_buffer.as_ref(),
        );

        let bytes_per_row = (width * 4).div_ceil(256) * 256;
        let readback = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("readback"),
            size: u64::from(bytes_per_row * height),
            usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ,
            mapped_at_creation: false,
        });
        encoder.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo {
                texture: &target,
                mip_level: 0,
                origin: wgpu::Origin3d::ZERO,
                aspect: wgpu::TextureAspect::All,
            },
            wgpu::TexelCopyBufferInfo {
                buffer: &readback,
                layout: wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(bytes_per_row),
                    rows_per_image: Some(height),
                },
            },
            size,
        );
        self.queue.submit(Some(encoder.finish()));

        self.read_pixels(&readback, width, height, bytes_per_row)
    }

    /// Draw `scene` into a host-provided view (for example a surface frame)
    /// and submit it.
    pub fn render_to_view(&mut self, view: &wgpu::TextureView, scene: &Scene) {
        let bind_group = self.create_bind_group(scene);
        let glyph_buffer = self.instance_buffer(&scene.glyphs);
        let rect_buffer = self.instance_buffer(&scene.rects);
        let mut encoder = self
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("tategaki"),
            });
        self.encode_pass(
            &mut encoder,
            view,
            scene,
            &bind_group,
            glyph_buffer.as_ref(),
            rect_buffer.as_ref(),
        );
        self.queue.submit(Some(encoder.finish()));
    }

    fn encode_pass(
        &self,
        encoder: &mut wgpu::CommandEncoder,
        view: &wgpu::TextureView,
        scene: &Scene,
        bind_group: &wgpu::BindGroup,
        glyph_buffer: Option<&wgpu::Buffer>,
        rect_buffer: Option<&wgpu::Buffer>,
    ) {
        let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            label: Some("tategaki"),
            color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                view,
                depth_slice: None,
                resolve_target: None,
                ops: wgpu::Operations {
                    load: wgpu::LoadOp::Clear(wgpu::Color {
                        r: f64::from(scene.background[0]),
                        g: f64::from(scene.background[1]),
                        b: f64::from(scene.background[2]),
                        a: f64::from(scene.background[3]),
                    }),
                    store: wgpu::StoreOp::Store,
                },
            })],
            depth_stencil_attachment: None,
            timestamp_writes: None,
            occlusion_query_set: None,
            multiview_mask: None,
        });
        pass.set_bind_group(0, bind_group, &[]);
        if let Some(rect_buffer) = rect_buffer {
            pass.set_pipeline(&self.rect_pipeline);
            pass.set_vertex_buffer(0, rect_buffer.slice(..));
            pass.draw(
                0..6,
                0..u32::try_from(scene.rects.len()).unwrap_or(u32::MAX),
            );
        }
        if let Some(glyph_buffer) = glyph_buffer {
            pass.set_pipeline(&self.glyph_pipeline);
            pass.set_vertex_buffer(0, glyph_buffer.slice(..));
            pass.draw(
                0..6,
                0..u32::try_from(scene.glyphs.len()).unwrap_or(u32::MAX),
            );
        }
    }

    fn read_pixels(
        &self,
        readback: &wgpu::Buffer,
        width: u32,
        height: u32,
        bytes_per_row: u32,
    ) -> Result<Vec<u8>, String> {
        let slice = readback.slice(..);
        let mapped_ok = Arc::new(AtomicBool::new(false));
        let callback_flag = Arc::clone(&mapped_ok);
        slice.map_async(wgpu::MapMode::Read, move |result| {
            if result.is_ok() {
                callback_flag.store(true, Ordering::Release);
            }
        });
        self.device
            .poll(wgpu::PollType::wait_indefinitely())
            .map_err(|e| format!("poll failed: {e}"))?;
        if !mapped_ok.load(Ordering::Acquire) {
            return Err(String::from("buffer map failed"));
        }
        let mapped = slice
            .get_mapped_range()
            .map_err(|e| format!("mapped range failed: {e}"))?;
        let mut pixels = Vec::with_capacity((width * height * 4) as usize);
        for row in 0..height as usize {
            let start = row * bytes_per_row as usize;
            pixels.extend_from_slice(&mapped[start..start + (width * 4) as usize]);
        }
        drop(mapped);
        readback.unmap();
        Ok(pixels)
    }

    #[allow(clippy::cast_precision_loss)] // Viewport dimensions stay well under f32's 24-bit mantissa.
    fn create_bind_group(&mut self, scene: &Scene) -> wgpu::BindGroup {
        if self
            .atlas
            .as_ref()
            .is_none_or(|(_, generation)| *generation != scene.atlas_generation)
        {
            let atlas_texture = self.device.create_texture(&wgpu::TextureDescriptor {
                label: Some("atlas"),
                size: wgpu::Extent3d {
                    width: scene.atlas.width,
                    height: scene.atlas.height,
                    depth_or_array_layers: 1,
                },
                mip_level_count: 1,
                sample_count: 1,
                dimension: wgpu::TextureDimension::D2,
                format: wgpu::TextureFormat::R8Unorm,
                usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
                view_formats: &[],
                texture_binding_view_dimension: None,
            });
            self.queue.write_texture(
                wgpu::TexelCopyTextureInfo {
                    texture: &atlas_texture,
                    mip_level: 0,
                    origin: wgpu::Origin3d::ZERO,
                    aspect: wgpu::TextureAspect::All,
                },
                &scene.atlas.pixels,
                wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(scene.atlas.width),
                    rows_per_image: Some(scene.atlas.height),
                },
                wgpu::Extent3d {
                    width: scene.atlas.width,
                    height: scene.atlas.height,
                    depth_or_array_layers: 1,
                },
            );
            let atlas_view = atlas_texture.create_view(&wgpu::TextureViewDescriptor::default());
            self.atlas = Some((atlas_view, scene.atlas_generation));
        }

        self.queue.write_buffer(
            &self.camera_buffer,
            0,
            bytemuck::cast_slice(&[scene.width as f32, scene.height as f32, 0.0f32, 0.0f32]),
        );

        let Some((atlas_view, _)) = &self.atlas else {
            unreachable!("atlas view is created above");
        };
        self.device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("tategaki"),
            layout: &self.bind_group_layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: self.camera_buffer.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(atlas_view),
                },
            ],
        })
    }

    fn instance_buffer<T: bytemuck::Pod>(&self, instances: &[T]) -> Option<wgpu::Buffer> {
        if instances.is_empty() {
            return None;
        }
        let bytes = bytemuck::cast_slice(instances);
        let buffer = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("instances"),
            size: bytes.len() as u64,
            usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        self.queue.write_buffer(&buffer, 0, bytes);
        Some(buffer)
    }
}

/// Minimal block-on with `Waker::noop`: wgpu's native adapter/device futures
/// resolve on the calling thread, so spinning on `poll` is enough and needs no
/// standard library or `unsafe` waker.
fn block_on<F: Future>(future: F) -> F::Output {
    let mut future = pin!(future);
    let waker = Waker::noop();
    let mut cx = Context::from_waker(waker);
    loop {
        match future.as_mut().poll(&mut cx) {
            Poll::Ready(output) => return output,
            Poll::Pending => core::hint::spin_loop(),
        }
    }
}

fn create_bind_group_layout(device: &wgpu::Device) -> wgpu::BindGroupLayout {
    device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
        label: Some("tategaki"),
        entries: &[
            wgpu::BindGroupLayoutEntry {
                binding: 0,
                visibility: wgpu::ShaderStages::VERTEX_FRAGMENT,
                ty: wgpu::BindingType::Buffer {
                    ty: wgpu::BufferBindingType::Uniform,
                    has_dynamic_offset: false,
                    min_binding_size: None,
                },
                count: None,
            },
            wgpu::BindGroupLayoutEntry {
                binding: 1,
                visibility: wgpu::ShaderStages::FRAGMENT,
                ty: wgpu::BindingType::Texture {
                    sample_type: wgpu::TextureSampleType::Float { filterable: false },
                    view_dimension: wgpu::TextureViewDimension::D2,
                    multisampled: false,
                },
                count: None,
            },
        ],
    })
}

fn create_pipelines(
    device: &wgpu::Device,
    shader: &wgpu::ShaderModule,
    pipeline_layout: &wgpu::PipelineLayout,
    format: wgpu::TextureFormat,
) -> (wgpu::RenderPipeline, wgpu::RenderPipeline) {
    let glyph_layout = wgpu::VertexBufferLayout {
        array_stride: core::mem::size_of::<GlyphInstance>() as u64,
        step_mode: wgpu::VertexStepMode::Instance,
        attributes: &[
            wgpu::VertexAttribute {
                format: wgpu::VertexFormat::Float32x4,
                offset: 0,
                shader_location: 0,
            },
            wgpu::VertexAttribute {
                format: wgpu::VertexFormat::Float32x4,
                offset: 16,
                shader_location: 1,
            },
            wgpu::VertexAttribute {
                format: wgpu::VertexFormat::Float32x4,
                offset: 32,
                shader_location: 2,
            },
        ],
    };
    let rect_layout = wgpu::VertexBufferLayout {
        array_stride: core::mem::size_of::<RectInstance>() as u64,
        step_mode: wgpu::VertexStepMode::Instance,
        attributes: &[
            wgpu::VertexAttribute {
                format: wgpu::VertexFormat::Float32x4,
                offset: 0,
                shader_location: 0,
            },
            wgpu::VertexAttribute {
                format: wgpu::VertexFormat::Float32,
                offset: 16,
                shader_location: 1,
            },
            wgpu::VertexAttribute {
                format: wgpu::VertexFormat::Float32x4,
                offset: 20,
                shader_location: 2,
            },
        ],
    };
    let make_pipeline = |vs: &str, fs: &str, vertex_layout: wgpu::VertexBufferLayout| {
        device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some(vs),
            layout: Some(pipeline_layout),
            vertex: wgpu::VertexState {
                module: shader,
                entry_point: Some(vs),
                compilation_options: wgpu::PipelineCompilationOptions::default(),
                buffers: &[Some(vertex_layout)],
            },
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: None,
            multisample: wgpu::MultisampleState::default(),
            fragment: Some(wgpu::FragmentState {
                module: shader,
                entry_point: Some(fs),
                compilation_options: wgpu::PipelineCompilationOptions::default(),
                targets: &[Some(wgpu::ColorTargetState {
                    format,
                    blend: Some(wgpu::BlendState::ALPHA_BLENDING),
                    write_mask: wgpu::ColorWrites::ALL,
                })],
            }),
            multiview_mask: None,
            cache: None,
        })
    };
    (
        make_pipeline("vs_glyph", "fs_glyph", glyph_layout),
        make_pipeline("vs_rect", "fs_rect", rect_layout),
    )
}
