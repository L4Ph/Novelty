//! wgpu renderer for vertical text.
//!
//! Two pipelines render the core's draw command stream directly: glyphs are
//! instanced quads sampling a rasterized glyph atlas, and rects are instanced
//! rounded rectangles evaluated with an SDF in the fragment shader.

use std::fs::File;
use std::io::BufWriter;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::mpsc;

use bytemuck::{Pod, Zeroable};
use tategaki_core::DrawCommand;
use wgpu::util::DeviceExt;

const ATLAS_WIDTH: u32 = 1024;
const GLYPH_SHADER: &str = r#"
struct Globals {
    resolution: vec2<f32>,
    _pad: vec2<f32>,
};
@group(0) @binding(0) var atlas: texture_2d<f32>;
@group(0) @binding(1) var atlas_sampler: sampler;
@group(0) @binding(2) var<uniform> globals: Globals;

struct VsOut {
    @builtin(position) clip: vec4<f32>,
    @location(0) uv: vec2<f32>,
    @location(1) color: vec4<f32>,
};

@vertex
fn vs(
    @builtin(vertex_index) vertex_index: u32,
    @location(0) rect: vec4<f32>,
    @location(1) uv_rect: vec4<f32>,
    @location(2) color: vec4<f32>,
) -> VsOut {
    var corners = array<vec2<f32>, 6>(
        vec2<f32>(0.0, 0.0),
        vec2<f32>(1.0, 0.0),
        vec2<f32>(0.0, 1.0),
        vec2<f32>(1.0, 0.0),
        vec2<f32>(1.0, 1.0),
        vec2<f32>(0.0, 1.0),
    );
    let corner = corners[vertex_index];
    let pos = rect.xy + corner * rect.zw;
    let ndc = vec2<f32>(
        pos.x / globals.resolution.x * 2.0 - 1.0,
        1.0 - pos.y / globals.resolution.y * 2.0,
    );
    var out: VsOut;
    out.clip = vec4<f32>(ndc, 0.0, 1.0);
    out.uv = uv_rect.xy + corner * (uv_rect.zw - uv_rect.xy);
    out.color = color;
    return out;
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
    let coverage = textureSample(atlas, atlas_sampler, in.uv).r;
    return vec4<f32>(in.color.rgb, in.color.a * coverage);
}
"#;

const RECT_SHADER: &str = r#"
struct Globals {
    resolution: vec2<f32>,
    _pad: vec2<f32>,
};
@group(0) @binding(0) var<uniform> globals: Globals;

struct VsOut {
    @builtin(position) clip: vec4<f32>,
    @location(0) local: vec2<f32>,
    @location(1) size: vec2<f32>,
    @location(2) radius: f32,
    @location(3) color: vec4<f32>,
};

@vertex
fn vs(
    @builtin(vertex_index) vertex_index: u32,
    @location(0) rect: vec4<f32>,
    @location(1) radius: f32,
    @location(2) color: vec4<f32>,
) -> VsOut {
    var corners = array<vec2<f32>, 6>(
        vec2<f32>(0.0, 0.0),
        vec2<f32>(1.0, 0.0),
        vec2<f32>(0.0, 1.0),
        vec2<f32>(1.0, 0.0),
        vec2<f32>(1.0, 1.0),
        vec2<f32>(0.0, 1.0),
    );
    let corner = corners[vertex_index];
    let pos = rect.xy + corner * rect.zw;
    let ndc = vec2<f32>(
        pos.x / globals.resolution.x * 2.0 - 1.0,
        1.0 - pos.y / globals.resolution.y * 2.0,
    );
    var out: VsOut;
    out.clip = vec4<f32>(ndc, 0.0, 1.0);
    out.local = corner * rect.zw;
    out.size = rect.zw;
    out.radius = radius;
    out.color = color;
    return out;
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
    let half_size = in.size * 0.5;
    let p = in.local - half_size;
    let radius = min(in.radius, min(half_size.x, half_size.y));
    let q = abs(p) - (half_size - vec2<f32>(radius, radius));
    let dist = length(max(q, vec2<f32>(0.0, 0.0)))
        + min(max(q.x, q.y), 0.0)
        - radius;
    let coverage = clamp(0.5 - dist, 0.0, 1.0);
    return vec4<f32>(in.color.rgb, in.color.a * coverage);
}
"#;

#[derive(Debug, Clone, PartialEq)]
pub enum RenderError {
    FontNotFound,
    FontLoad(String),
    NoAdapter,
    Gpu(String),
    Io(String),
}

impl std::fmt::Display for RenderError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            RenderError::FontNotFound => write!(f, "Noto Serif CJK JP not found via fc-match"),
            RenderError::FontLoad(message) => write!(f, "failed to load font: {message}"),
            RenderError::NoAdapter => write!(f, "no wgpu adapter available"),
            RenderError::Gpu(message) => write!(f, "wgpu error: {message}"),
            RenderError::Io(message) => write!(f, "io error: {message}"),
        }
    }
}

impl std::error::Error for RenderError {}

/// Font file plus the face index inside a collection (`.ttc`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FontMatch {
    pub path: PathBuf,
    pub face_index: u32,
}

/// Locate Noto Serif CJK JP through fontconfig. Returns `None` when the font
/// is not installed, so tests can skip on minimal environments.
pub fn find_font_face() -> Option<FontMatch> {
    let output = Command::new("fc-match")
        .args(["-f", "%{file}\n%{family}\n%{index}\n", "Noto Serif CJK JP"])
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout);
    let mut lines = text.lines();
    let path = PathBuf::from(lines.next()?.trim());
    let family = lines.next().unwrap_or("");
    let face_index = lines.next().unwrap_or("0").trim().parse().unwrap_or(0);
    if !family.contains("Noto Serif CJK JP") || !path.exists() {
        return None;
    }
    Some(FontMatch { path, face_index })
}

/// Convenience wrapper returning only the font path (face index 0).
pub fn find_font() -> Option<PathBuf> {
    find_font_face().map(|found| found.path)
}

#[derive(Debug, Clone, Copy, Pod, Zeroable)]
#[repr(C)]
pub struct GlyphInstance {
    pub rect: [f32; 4],
    pub uv: [f32; 4],
    pub color: [f32; 4],
}

#[derive(Debug, Clone, Copy, Pod, Zeroable)]
#[repr(C)]
pub struct RectInstance {
    pub rect: [f32; 4],
    pub radius: f32,
    pub _pad: [f32; 3],
    pub color: [f32; 4],
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
struct RasterKey {
    glyph_id: u16,
    size_px: u32,
}

/// A contiguous run of same-pipeline instances, preserving command order.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PlanBatch {
    Glyphs(std::ops::Range<usize>),
    Rects(std::ops::Range<usize>),
}

/// Deterministic CPU-side render plan: one glyph instance per `Glyph`
/// command and one rect instance per `Rect` command.
#[derive(Debug, Clone)]
pub struct RenderPlan {
    pub atlas: Vec<u8>,
    pub atlas_width: u32,
    pub atlas_height: u32,
    pub glyphs: Vec<GlyphInstance>,
    pub rects: Vec<RectInstance>,
    pub batches: Vec<PlanBatch>,
    pub glyph_command_count: usize,
    pub rect_command_count: usize,
}

fn shape_glyph_with_face(
    face: &mut rustybuzz::Face,
    ch: char,
    size_px: f32,
) -> Option<u16> {
    let mut buffer = rustybuzz::UnicodeBuffer::new();
    buffer.push_str(&ch.to_string());
    buffer.set_direction(rustybuzz::Direction::TopToBottom);
    buffer.guess_segment_properties();
    face.set_pixels_per_em(Some((size_px as u16, size_px as u16)));
    let output = rustybuzz::shape(face, &[], buffer);
    output.glyph_infos().first().map(|info| info.glyph_id as u16)
}

/// Shape a single character with rustybuzz and return its glyph id.
pub fn shape_glyph(font_data: &[u8], ch: char, size_px: f32) -> Option<u16> {
    shape_glyph_in_face(font_data, ch, size_px, 0)
}

/// Shape with an explicit collection face index.
pub fn shape_glyph_in_face(
    font_data: &[u8],
    ch: char,
    size_px: f32,
    face_index: u32,
) -> Option<u16> {
    let mut face = rustybuzz::Face::from_slice(font_data, face_index)?;
    shape_glyph_with_face(&mut face, ch, size_px)
}

struct GlyphRequest {
    key: RasterKey,
    glyph_id: u16,
    x: f32,
    y: f32,
    size: f32,
    color: [f32; 4],
}

struct Rasterized {
    width: usize,
    height: usize,
    bitmap: Vec<u8>,
    atlas_x: u32,
    atlas_y: u32,
}

/// Build the glyph atlas and instanced draw lists with face index 0.
pub fn plan_render(commands: &[DrawCommand], font_data: &[u8]) -> Result<RenderPlan, RenderError> {
    plan_render_with_face(commands, font_data, 0)
}

/// Build the glyph atlas and instanced draw lists from core draw commands.
pub fn plan_render_with_face(
    commands: &[DrawCommand],
    font_data: &[u8],
    face_index: u32,
) -> Result<RenderPlan, RenderError> {
    let font = fontdue::Font::from_bytes(
        font_data,
        fontdue::FontSettings {
            collection_index: face_index,
            ..Default::default()
        },
    )
    .map_err(|error| RenderError::FontLoad(format!("{error:?}")))?;
    let mut shaper = rustybuzz::Face::from_slice(font_data, face_index);

    let mut requests = Vec::new();
    let mut rects = Vec::new();
    let mut glyph_command_count = 0usize;
    let mut command_is_glyph: Vec<bool> = Vec::with_capacity(commands.len());

    for command in commands {
        match command {
            DrawCommand::Rect {
                x,
                y,
                width,
                height,
                radius,
                color,
            } => {
                command_is_glyph.push(false);
                rects.push(RectInstance {
                    rect: [*x, *y, *width, *height],
                    radius: *radius,
                    _pad: [0.0; 3],
                    color: *color,
                });
            }
            DrawCommand::Glyph {
                ch,
                x,
                y,
                size,
                color,
                kind,
            } => {
                command_is_glyph.push(true);
                glyph_command_count += 1;
                let _ = kind;
                let character = ch.chars().next().unwrap_or('\u{3000}');
                let glyph_id = shaper
                    .as_mut()
                    .and_then(|face| shape_glyph_with_face(face, character, *size))
                    .unwrap_or_else(|| font.lookup_glyph_index(character));
                let key = RasterKey {
                    glyph_id,
                    size_px: (*size * 16.0).round().max(1.0) as u32,
                };
                requests.push(GlyphRequest {
                    key,
                    glyph_id,
                    x: *x,
                    y: *y,
                    size: *size,
                    color: *color,
                });
            }
        }
    }

    // Rasterize each unique (glyph id, size) once.
    let mut rasterized: Vec<Rasterized> = Vec::new();
    let mut index_by_key: std::collections::HashMap<RasterKey, usize> =
        std::collections::HashMap::new();
    for request in &requests {
        if index_by_key.contains_key(&request.key) {
            continue;
        }
        let size = request.key.size_px as f32 / 16.0;
        let (metrics, bitmap) = font.rasterize_indexed(request.glyph_id, size);
        let slot = rasterized.len();
        index_by_key.insert(request.key, slot);
        rasterized.push(Rasterized {
            width: metrics.width,
            height: metrics.height,
            bitmap,
            atlas_x: 0,
            atlas_y: 0,
        });
    }

    // Shelf-pack the bitmaps into an R8Unorm atlas with 2px padding so linear
    // filtering never bleeds between neighbouring glyphs.
    const PADDING: u32 = 2;
    let mut cursor_x = 0u32;
    let mut cursor_y = 0u32;
    let mut shelf_height = 0u32;
    for item in &mut rasterized {
        let w = item.width as u32;
        let h = item.height as u32;
        let slot_w = w + 2 * PADDING;
        let slot_h = h + 2 * PADDING;
        if slot_w > ATLAS_WIDTH {
            return Err(RenderError::Gpu(format!(
                "glyph bitmap {w}px exceeds atlas width"
            )));
        }
        if cursor_x + slot_w > ATLAS_WIDTH {
            cursor_x = 0;
            cursor_y += shelf_height;
            shelf_height = 0;
        }
        item.atlas_x = cursor_x + PADDING;
        item.atlas_y = cursor_y + PADDING;
        cursor_x += slot_w;
        shelf_height = shelf_height.max(slot_h);
    }
    let atlas_height = (cursor_y + shelf_height).max(1);
    let mut atlas = vec![0u8; ATLAS_WIDTH as usize * atlas_height as usize];
    for item in &rasterized {
        let w = item.width;
        let h = item.height;
        for row in 0..h {
            let src = &item.bitmap[row * w..(row + 1) * w];
            let dst_start = (item.atlas_y as usize + row) * ATLAS_WIDTH as usize
                + item.atlas_x as usize;
            atlas[dst_start..dst_start + w].copy_from_slice(src);
        }
    }

    let glyphs = requests
        .iter()
        .map(|request| {
            let item = &rasterized[index_by_key[&request.key]];
            let inset = 0.5;
            let uv = if item.width == 0 || item.height == 0 {
                [0.0, 0.0, 0.0, 0.0]
            } else {
                [
                    (item.atlas_x as f32 + inset) / ATLAS_WIDTH as f32,
                    (item.atlas_y as f32 + inset) / atlas_height as f32,
                    (item.atlas_x + item.width as u32) as f32 / ATLAS_WIDTH as f32 - inset / ATLAS_WIDTH as f32,
                    (item.atlas_y + item.height as u32) as f32 / atlas_height as f32 - inset / atlas_height as f32,
                ]
            };
            let bitmap_w = item.width as f32;
            let bitmap_h = item.height as f32;
            // Vertical cells are em squares: center the rasterized ink box in
            // the cell so body and ruby stay aligned regardless of font
            // ascent/descent metrics.
            let glyph_x = request.x + (request.size - bitmap_w) / 2.0;
            let glyph_y = request.y + (request.size - bitmap_h) / 2.0;
            let rect = if item.width == 0 || item.height == 0 {
                [glyph_x, glyph_y, 0.0, 0.0]
            } else {
                [glyph_x, glyph_y, bitmap_w, bitmap_h]
            };
            GlyphInstance {
                rect,
                uv,
                color: request.color,
            }
        })
        .collect();

    let mut batches = Vec::new();
    let mut glyph_index = 0usize;
    let mut rect_index = 0usize;
    let mut cursor = 0usize;
    while cursor < command_is_glyph.len() {
        let is_glyph = command_is_glyph[cursor];
        let start = cursor;
        while cursor < command_is_glyph.len() && command_is_glyph[cursor] == is_glyph {
            cursor += 1;
        }
        let len = cursor - start;
        if is_glyph {
            batches.push(PlanBatch::Glyphs(glyph_index..glyph_index + len));
            glyph_index += len;
        } else {
            batches.push(PlanBatch::Rects(rect_index..rect_index + len));
            rect_index += len;
        }
    }

    let rect_command_count = rects.len();
    Ok(RenderPlan {
        atlas,
        atlas_width: ATLAS_WIDTH,
        atlas_height,
        glyphs,
        rects,
        batches,
        glyph_command_count,
        rect_command_count,
    })
}

/// Result of an offscreen render.
#[derive(Debug, Clone)]
pub struct RenderedPage {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
    pub plan_glyphs: usize,
    pub plan_rects: usize,
    pub glyph_commands: usize,
    pub rect_commands: usize,
}

/// Render draw commands offscreen and read back RGBA8 pixels.
pub fn render_commands(
    commands: &[DrawCommand],
    width: u32,
    height: u32,
    font_path: &Path,
) -> Result<RenderedPage, RenderError> {
    render_commands_with_face(commands, width, height, font_path, 0)
}

/// Render draw commands with an explicit font collection face index.
pub fn render_commands_with_face(
    commands: &[DrawCommand],
    width: u32,
    height: u32,
    font_path: &Path,
    face_index: u32,
) -> Result<RenderedPage, RenderError> {
    let font_data = std::fs::read(font_path)
        .map_err(|error| RenderError::Io(format!("{}: {error}", font_path.display())))?;
    let plan = plan_render_with_face(commands, &font_data, face_index)?;
    render_plan(&plan, width, height)
}

/// Render an already-built plan (useful for tests that need the plan counts).
pub fn render_plan(plan: &RenderPlan, width: u32, height: u32) -> Result<RenderedPage, RenderError> {
    let instance = wgpu::Instance::new(&wgpu::InstanceDescriptor::default());
    let adapter = pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
        power_preference: wgpu::PowerPreference::LowPower,
        compatible_surface: None,
        force_fallback_adapter: false,
    }))
    .or_else(|| {
        pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::LowPower,
            compatible_surface: None,
            force_fallback_adapter: true,
        }))
    })
    .ok_or(RenderError::NoAdapter)?;
    let (device, queue) = pollster::block_on(adapter.request_device(
        &wgpu::DeviceDescriptor {
            label: Some("tategaki-render"),
            required_features: wgpu::Features::empty(),
            required_limits: wgpu::Limits::default(),
            memory_hints: wgpu::MemoryHints::default(),
        },
        None,
    ))
    .map_err(|error| RenderError::Gpu(error.to_string()))?;

    let atlas_texture = device.create_texture(&wgpu::TextureDescriptor {
        label: Some("glyph-atlas"),
        size: wgpu::Extent3d {
            width: plan.atlas_width,
            height: plan.atlas_height,
            depth_or_array_layers: 1,
        },
        mip_level_count: 1,
        sample_count: 1,
        dimension: wgpu::TextureDimension::D2,
        format: wgpu::TextureFormat::R8Unorm,
        usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
        view_formats: &[],
    });
    queue.write_texture(
        wgpu::TexelCopyTextureInfo {
            texture: &atlas_texture,
            mip_level: 0,
            origin: wgpu::Origin3d::ZERO,
            aspect: wgpu::TextureAspect::All,
        },
        &plan.atlas,
        wgpu::TexelCopyBufferLayout {
            offset: 0,
            bytes_per_row: Some(plan.atlas_width),
            rows_per_image: Some(plan.atlas_height),
        },
        wgpu::Extent3d {
            width: plan.atlas_width,
            height: plan.atlas_height,
            depth_or_array_layers: 1,
        },
    );
    let atlas_view = atlas_texture.create_view(&wgpu::TextureViewDescriptor::default());
    let sampler = device.create_sampler(&wgpu::SamplerDescriptor {
        label: Some("glyph-sampler"),
        mag_filter: wgpu::FilterMode::Linear,
        min_filter: wgpu::FilterMode::Linear,
        ..Default::default()
    });

    let globals = Globals {
        resolution: [width as f32, height as f32],
        _pad: [0.0; 2],
    };
    let globals_buffer = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
        label: Some("globals"),
        contents: bytemuck::bytes_of(&globals),
        usage: wgpu::BufferUsages::UNIFORM,
    });

    let glyph_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
        label: Some("glyph-bgl"),
        entries: &[
            wgpu::BindGroupLayoutEntry {
                binding: 0,
                visibility: wgpu::ShaderStages::FRAGMENT,
                ty: wgpu::BindingType::Texture {
                    sample_type: wgpu::TextureSampleType::Float { filterable: true },
                    view_dimension: wgpu::TextureViewDimension::D2,
                    multisampled: false,
                },
                count: None,
            },
            wgpu::BindGroupLayoutEntry {
                binding: 1,
                visibility: wgpu::ShaderStages::FRAGMENT,
                ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering),
                count: None,
            },
            wgpu::BindGroupLayoutEntry {
                binding: 2,
                visibility: wgpu::ShaderStages::VERTEX,
                ty: wgpu::BindingType::Buffer {
                    ty: wgpu::BufferBindingType::Uniform,
                    has_dynamic_offset: false,
                    min_binding_size: None,
                },
                count: None,
            },
        ],
    });
    let rect_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
        label: Some("rect-bgl"),
        entries: &[wgpu::BindGroupLayoutEntry {
            binding: 0,
            visibility: wgpu::ShaderStages::VERTEX,
            ty: wgpu::BindingType::Buffer {
                ty: wgpu::BufferBindingType::Uniform,
                has_dynamic_offset: false,
                min_binding_size: None,
            },
            count: None,
        }],
    });
    let glyph_bind_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
        label: Some("glyph-bg"),
        layout: &glyph_layout,
        entries: &[
            wgpu::BindGroupEntry {
                binding: 0,
                resource: wgpu::BindingResource::TextureView(&atlas_view),
            },
            wgpu::BindGroupEntry {
                binding: 1,
                resource: wgpu::BindingResource::Sampler(&sampler),
            },
            wgpu::BindGroupEntry {
                binding: 2,
                resource: globals_buffer.as_entire_binding(),
            },
        ],
    });
    let rect_bind_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
        label: Some("rect-bg"),
        layout: &rect_layout,
        entries: &[wgpu::BindGroupEntry {
            binding: 0,
            resource: globals_buffer.as_entire_binding(),
        }],
    });

    let glyph_pipeline_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
        label: Some("glyph-pl"),
        bind_group_layouts: &[&glyph_layout],
        push_constant_ranges: &[],
    });
    let rect_pipeline_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
        label: Some("rect-pl"),
        bind_group_layouts: &[&rect_layout],
        push_constant_ranges: &[],
    });

    let glyph_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
        label: Some("glyph-shader"),
        source: wgpu::ShaderSource::Wgsl(GLYPH_SHADER.into()),
    });
    let rect_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
        label: Some("rect-shader"),
        source: wgpu::ShaderSource::Wgsl(RECT_SHADER.into()),
    });

    let blend = Some(wgpu::BlendState::ALPHA_BLENDING);
    let target = [Some(wgpu::ColorTargetState {
        format: wgpu::TextureFormat::Rgba8Unorm,
        blend,
        write_mask: wgpu::ColorWrites::ALL,
    })];
    let glyph_pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("glyph-pipeline"),
        layout: Some(&glyph_pipeline_layout),
        vertex: wgpu::VertexState {
            module: &glyph_shader,
            entry_point: Some("vs"),
            compilation_options: wgpu::PipelineCompilationOptions::default(),
            buffers: &[wgpu::VertexBufferLayout {
                array_stride: std::mem::size_of::<GlyphInstance>() as wgpu::BufferAddress,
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
            }],
        },
        primitive: wgpu::PrimitiveState::default(),
        depth_stencil: None,
        multisample: wgpu::MultisampleState::default(),
        fragment: Some(wgpu::FragmentState {
            module: &glyph_shader,
            entry_point: Some("fs"),
            compilation_options: wgpu::PipelineCompilationOptions::default(),
            targets: &target,
        }),
        multiview: None,
        cache: None,
    });
    let rect_pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("rect-pipeline"),
        layout: Some(&rect_pipeline_layout),
        vertex: wgpu::VertexState {
            module: &rect_shader,
            entry_point: Some("vs"),
            compilation_options: wgpu::PipelineCompilationOptions::default(),
            buffers: &[wgpu::VertexBufferLayout {
                array_stride: std::mem::size_of::<RectInstance>() as wgpu::BufferAddress,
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
                        offset: 32,
                        shader_location: 2,
                    },
                ],
            }],
        },
        primitive: wgpu::PrimitiveState::default(),
        depth_stencil: None,
        multisample: wgpu::MultisampleState::default(),
        fragment: Some(wgpu::FragmentState {
            module: &rect_shader,
            entry_point: Some("fs"),
            compilation_options: wgpu::PipelineCompilationOptions::default(),
            targets: &target,
        }),
        multiview: None,
        cache: None,
    });

    let render_target = device.create_texture(&wgpu::TextureDescriptor {
        label: Some("render-target"),
        size: wgpu::Extent3d {
            width,
            height,
            depth_or_array_layers: 1,
        },
        mip_level_count: 1,
        sample_count: 1,
        dimension: wgpu::TextureDimension::D2,
        format: wgpu::TextureFormat::Rgba8Unorm,
        usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
        view_formats: &[],
    });
    let render_view = render_target.create_view(&wgpu::TextureViewDescriptor::default());

    let glyph_buffer = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
        label: Some("glyphs"),
        contents: if plan.glyphs.is_empty() {
            &[0u8; 48]
        } else {
            bytemuck::cast_slice(&plan.glyphs)
        },
        usage: wgpu::BufferUsages::VERTEX,
    });
    let rect_buffer = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
        label: Some("rects"),
        contents: if plan.rects.is_empty() {
            &[0u8; 48]
        } else {
            bytemuck::cast_slice(&plan.rects)
        },
        usage: wgpu::BufferUsages::VERTEX,
    });

    let mut encoder = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
        label: Some("encode"),
    });
    {
        let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            label: Some("render"),
            color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                view: &render_view,
                resolve_target: None,
                ops: wgpu::Operations {
                    load: wgpu::LoadOp::Clear(wgpu::Color::WHITE),
                    store: wgpu::StoreOp::Store,
                },
            })],
            depth_stencil_attachment: None,
            timestamp_writes: None,
            occlusion_query_set: None,
        });
        for batch in &plan.batches {
            match batch {
                PlanBatch::Rects(range) => {
                    if range.is_empty() {
                        continue;
                    }
                    let stride = std::mem::size_of::<RectInstance>() as wgpu::BufferAddress;
                    pass.set_pipeline(&rect_pipeline);
                    pass.set_bind_group(0, &rect_bind_group, &[]);
                    pass.set_vertex_buffer(
                        0,
                        rect_buffer.slice(
                            range.start as u64 * stride..range.end as u64 * stride,
                        ),
                    );
                    pass.draw(0..6, 0..range.len() as u32);
                }
                PlanBatch::Glyphs(range) => {
                    if range.is_empty() {
                        continue;
                    }
                    let stride = std::mem::size_of::<GlyphInstance>() as wgpu::BufferAddress;
                    pass.set_pipeline(&glyph_pipeline);
                    pass.set_bind_group(0, &glyph_bind_group, &[]);
                    pass.set_vertex_buffer(
                        0,
                        glyph_buffer.slice(
                            range.start as u64 * stride..range.end as u64 * stride,
                        ),
                    );
                    pass.draw(0..6, 0..range.len() as u32);
                }
            }
        }
    }

    let unpadded_bytes_per_row = width * 4;
    let aligned_bytes_per_row = unpadded_bytes_per_row.div_ceil(256) * 256;
    let readback_buffer = device.create_buffer(&wgpu::BufferDescriptor {
        label: Some("readback"),
        size: aligned_bytes_per_row as u64 * height as u64,
        usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ,
        mapped_at_creation: false,
    });
    encoder.copy_texture_to_buffer(
        wgpu::TexelCopyTextureInfo {
            texture: &render_target,
            mip_level: 0,
            origin: wgpu::Origin3d::ZERO,
            aspect: wgpu::TextureAspect::All,
        },
        wgpu::TexelCopyBufferInfo {
            buffer: &readback_buffer,
            layout: wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(aligned_bytes_per_row),
                rows_per_image: Some(height),
            },
        },
        wgpu::Extent3d {
            width,
            height,
            depth_or_array_layers: 1,
        },
    );
    queue.submit(Some(encoder.finish()));

    let slice = readback_buffer.slice(..);
    let (sender, receiver) = mpsc::channel();
    slice.map_async(wgpu::MapMode::Read, move |result| {
        let _ = sender.send(result);
    });
    device.poll(wgpu::Maintain::Wait);
    receiver
        .recv()
        .map_err(|error| RenderError::Gpu(error.to_string()))?
        .map_err(|error| RenderError::Gpu(error.to_string()))?;
    let mapped = slice.get_mapped_range();
    let mut rgba = Vec::with_capacity((width * height * 4) as usize);
    for row in 0..height as usize {
        let start = row * aligned_bytes_per_row as usize;
        rgba.extend_from_slice(&mapped[start..start + unpadded_bytes_per_row as usize]);
    }
    drop(mapped);
    readback_buffer.unmap();

    Ok(RenderedPage {
        width,
        height,
        rgba,
        plan_glyphs: plan.glyphs.len(),
        plan_rects: plan.rects.len(),
        glyph_commands: plan.glyph_command_count,
        rect_commands: plan.rect_command_count,
    })
}

/// Encode RGBA8 pixels as PNG and write them to `path`.
pub fn write_png(path: &Path, width: u32, height: u32, rgba: &[u8]) -> Result<(), RenderError> {
    let file = File::create(path)
        .map_err(|error| RenderError::Io(format!("{}: {error}", path.display())))?;
    let mut encoder = png::Encoder::new(BufWriter::new(file), width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder
        .write_header()
        .map_err(|error| RenderError::Io(error.to_string()))?;
    writer
        .write_image_data(rgba)
        .map_err(|error| RenderError::Io(error.to_string()))?;
    Ok(())
}

/// Convenience: render commands and write a PNG in one call.
pub fn render_to_png(
    commands: &[DrawCommand],
    width: u32,
    height: u32,
    font_path: &Path,
    output: &Path,
) -> Result<RenderedPage, RenderError> {
    let page = render_commands(commands, width, height, font_path)?;
    write_png(output, width, height, &page.rgba)?;
    Ok(page)
}

#[derive(Debug, Clone, Copy, Pod, Zeroable)]
#[repr(C)]
struct Globals {
    resolution: [f32; 2],
    _pad: [f32; 2],
}
