//! Turns a layout page into GPU instance lists: glyph quads and a page rect.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec;
use alloc::vec::Vec;

use bytemuck::{Pod, Zeroable};
use swash::scale::{Render, ScaleContext, Source};
use tategaki_core::layout::Layout;

use crate::atlas::Atlas;
use crate::font::Font;

#[repr(C)]
#[derive(Clone, Copy, Debug, Pod, Zeroable)]
pub struct GlyphInstance {
    pub rect: [f32; 4],
    /// Atlas pixel rect (x0, y0, x1, y1); the shader samples with textureLoad.
    pub uv: [f32; 4],
    pub color: [f32; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Debug, Pod, Zeroable)]
pub struct RectInstance {
    pub rect: [f32; 4],
    pub radius: f32,
    pub color: [f32; 4],
    pub pad: [f32; 3],
}

pub struct Scene {
    pub width: u32,
    pub height: u32,
    pub background: [f32; 4],
    pub atlas: Atlas,
    pub atlas_generation: u64,
    pub glyphs: Vec<GlyphInstance>,
    pub rects: Vec<RectInstance>,
}

const ATLAS_SIZE: u32 = 1024;
const PAGE_MARGIN: f32 = 8.0;
const PAGE_RADIUS: f32 = 6.0;

#[derive(Clone, Copy)]
struct GlyphSlot {
    left: i32,
    top: i32,
    width: u32,
    height: u32,
    atlas_x: u32,
    atlas_y: u32,
}

/// Reusable glyph atlas and rasterization cache across frames.
///
/// Scrolling redraws every touch move; without this cache each frame would
/// re-shape and re-rasterize every visible glyph.
pub struct SceneCache {
    atlas: Atlas,
    slots: BTreeMap<(char, u32), Option<GlyphSlot>>,
    scale_ctx: ScaleContext,
    generation: u64,
}

impl Default for SceneCache {
    fn default() -> Self {
        Self {
            atlas: Atlas::new(ATLAS_SIZE, ATLAS_SIZE),
            slots: BTreeMap::new(),
            scale_ctx: ScaleContext::new(),
            generation: 0,
        }
    }
}

impl SceneCache {
    #[must_use]
    pub const fn generation(&self) -> u64 {
        self.generation
    }

    /// Build a scene from page `page_index` of `layout`, reusing cached glyph
    /// rasters. Clears the atlas and retries once when a long episode fills it.
    ///
    /// # Errors
    ///
    /// Returns an error when the font is invalid.
    #[allow(
        clippy::cast_precision_loss,
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        clippy::too_many_arguments
    )] // Page pixel geometry is non-negative and well under 2^24.
    pub fn build_page(
        &mut self,
        font: &Font,
        layout: &Layout,
        page_index: usize,
        canvas_width: u32,
        canvas_height: u32,
        x_offset: f32,
        ink: [f32; 4],
        paper: [f32; 4],
        background: [f32; 4],
    ) -> Result<Scene, String> {
        match self.try_build_page(
            font,
            layout,
            page_index,
            canvas_width,
            canvas_height,
            x_offset,
            ink,
            paper,
            background,
        ) {
            Ok(scene) => Ok(scene),
            Err(err) if err == "glyph atlas is full" => {
                self.atlas = Atlas::new(ATLAS_SIZE, ATLAS_SIZE);
                self.slots.clear();
                self.generation += 1;
                self.try_build_page(
                    font,
                    layout,
                    page_index,
                    canvas_width,
                    canvas_height,
                    x_offset,
                    ink,
                    paper,
                    background,
                )
            }
            Err(err) => Err(err),
        }
    }

    #[allow(
        clippy::cast_precision_loss,
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        clippy::too_many_arguments
    )]
    fn try_build_page(
        &mut self,
        font: &Font,
        layout: &Layout,
        page_index: usize,
        canvas_width: u32,
        canvas_height: u32,
        x_offset: f32,
        ink: [f32; 4],
        paper: [f32; 4],
        background: [f32; 4],
    ) -> Result<Scene, String> {
        let width = canvas_width.max(1);
        let height = canvas_height.max(1);
        let mut glyphs = Vec::new();
        let rects = vec![RectInstance {
            rect: [
                PAGE_MARGIN,
                PAGE_MARGIN,
                width as f32 - PAGE_MARGIN,
                height as f32 - PAGE_MARGIN,
            ],
            radius: PAGE_RADIUS,
            color: paper,
            pad: [0.0; 3],
        }];

        let Some(page) = layout.pages.get(page_index) else {
            return Ok(Scene {
                width,
                height,
                background,
                atlas: self.atlas.clone(),
                atlas_generation: self.generation,
                glyphs,
                rects,
            });
        };

        let ascent_em = font.em_metrics()?.ascent;
        let render = Render::new(&[Source::Outline]);
        let font_ref = swash::FontRef::from_index(font.data(), font.index() as usize);

        for placement in &page.glyphs {
            // Scroll mode lays every column out on one page; only rasterize what
            // can appear on the canvas (the atlas is one screen's worth of glyphs).
            let screen_x = placement.center_x + x_offset;
            if screen_x + placement.size < 0.0 || screen_x - placement.size > width as f32 {
                continue;
            }
            let key = (placement.ch, placement.size.to_bits());
            let slot = if let Some(slot) = self.slots.get(&key) {
                *slot
            } else {
                let slot = make_slot(
                    font,
                    font_ref,
                    &mut self.scale_ctx,
                    &render,
                    &mut self.atlas,
                    placement.ch,
                    placement.size,
                )?;
                if slot.is_some() {
                    self.generation += 1;
                }
                self.slots.insert(key, slot);
                slot
            };
            let Some(slot) = slot else { continue };
            let size = placement.size;
            // Full-width glyphs are centred in the em cell; half-width ASCII is
            // centred by its 0.5em advance.
            // shortcut: ASCII advance is a fixed half em, not shaped metrics; replace
            // when orientation/縦中横 lands and ASCII gets real advances.
            let advance = if placement.ch.is_ascii() {
                size * 0.5
            } else {
                size
            };
            let pen_x = placement.center_x + x_offset - advance / 2.0;
            let baseline = libm::fmaf(ascent_em, size, placement.top_y);
            let x = libm::roundf(pen_x + slot.left as f32);
            let y = libm::roundf(baseline - slot.top as f32);
            let w = slot.width as f32;
            let h = slot.height as f32;
            glyphs.push(GlyphInstance {
                rect: [x, y, x + w, y + h],
                uv: [
                    slot.atlas_x as f32,
                    slot.atlas_y as f32,
                    slot.atlas_x as f32 + w,
                    slot.atlas_y as f32 + h,
                ],
                color: ink,
            });
        }

        Ok(Scene {
            width,
            height,
            background,
            atlas: self.atlas.clone(),
            atlas_generation: self.generation,
            glyphs,
            rects,
        })
    }
}

/// Build a scene from the first page of `layout`, sized to the layout.
///
/// # Errors
///
/// Returns an error when the font is invalid or the glyph atlas is full.
#[allow(
    clippy::cast_precision_loss,
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss
)] // Page pixel geometry is non-negative and well under 2^24.
pub fn build_scene(
    font: &Font,
    layout: &Layout,
    ink: [f32; 4],
    paper: [f32; 4],
    background: [f32; 4],
) -> Result<Scene, String> {
    let width = (libm::ceilf(layout.width) as u32).max(1);
    let height = (libm::ceilf(layout.height) as u32).max(1);
    build_scene_canvas(font, layout, width, height, ink, paper, background)
}

/// Build a scene from the first page of `layout` on a `width` x `height`
/// canvas; columns are flush to the right edge as vertical text expects.
///
/// # Errors
///
/// Returns an error when the font is invalid or the glyph atlas is full.
#[allow(
    clippy::cast_precision_loss,
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss
)] // Page pixel geometry is non-negative and well under 2^24.
pub fn build_scene_canvas(
    font: &Font,
    layout: &Layout,
    canvas_width: u32,
    canvas_height: u32,
    ink: [f32; 4],
    paper: [f32; 4],
    background: [f32; 4],
) -> Result<Scene, String> {
    let width = canvas_width.max(1);
    build_scene_page(
        font,
        layout,
        0,
        width,
        canvas_height,
        libm::floorf(width as f32 - layout.width),
        ink,
        paper,
        background,
    )
}

/// Build a scene from page `page_index` of `layout` on a canvas, shifting
/// glyphs by `x_offset` (used for right alignment and scrolling).
///
/// # Errors
///
/// Returns an error when the font is invalid or the glyph atlas is full.
#[allow(
    clippy::cast_precision_loss,
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    clippy::too_many_arguments
)] // Page pixel geometry is non-negative and well under 2^24.
pub fn build_scene_page(
    font: &Font,
    layout: &Layout,
    page_index: usize,
    canvas_width: u32,
    canvas_height: u32,
    x_offset: f32,
    ink: [f32; 4],
    paper: [f32; 4],
    background: [f32; 4],
) -> Result<Scene, String> {
    let mut cache = SceneCache::default();
    cache.build_page(
        font,
        layout,
        page_index,
        canvas_width,
        canvas_height,
        x_offset,
        ink,
        paper,
        background,
    )
}

fn make_slot(
    font: &Font,
    font_ref: Option<swash::FontRef<'_>>,
    scale_ctx: &mut ScaleContext,
    render: &Render<'_>,
    atlas: &mut Atlas,
    ch: char,
    size_px: f32,
) -> Result<Option<GlyphSlot>, String> {
    let glyph_id = u16::try_from(font.shape_vertical(ch).unwrap_or(0)).unwrap_or(0);
    let Some(font_ref) = font_ref else {
        return Ok(None);
    };
    let mut scaler = scale_ctx.builder(font_ref).size(size_px).hint(true).build();
    let Some(image) = render.render(&mut scaler, glyph_id) else {
        return Ok(None);
    };
    let width = image.placement.width;
    let height = image.placement.height;
    if width == 0 || height == 0 {
        return Ok(None);
    }
    let Some((atlas_x, atlas_y)) = atlas.alloc(width, height) else {
        return Err(String::from("glyph atlas is full"));
    };
    atlas.blit(atlas_x, atlas_y, width, height, &image.data);
    Ok(Some(GlyphSlot {
        left: image.placement.left,
        top: image.placement.top,
        width,
        height,
        atlas_x,
        atlas_y,
    }))
}
