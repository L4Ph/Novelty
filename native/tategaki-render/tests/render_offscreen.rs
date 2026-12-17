use tategaki_core::{layout_vertical, parse_inline, DrawCommand, GlyphKind, LayoutConfig};
use tategaki_render::{
    find_font, plan_render, render_commands, render_plan, shape_glyph, PlanBatch, RenderError,
};

fn sample_commands() -> Vec<DrawCommand> {
    let elements = parse_inline("吾輩は｜猫《ねこ》である。");
    let layout = layout_vertical(
        &elements,
        &LayoutConfig {
            page_width: 400.0,
            page_height: 480.0,
            margin: 32.0,
            font_size: 28.0,
            column_gap: 16.0,
        },
    );
    layout.pages[0].commands.clone()
}

#[test]
fn font_shaping_and_rasterization_produce_ink() {
    let Some(font_path) = find_font() else {
        eprintln!("skipping: Noto Serif CJK JP not found");
        return;
    };
    let font_data = std::fs::read(&font_path).expect("font readable");
    let glyph_id = shape_glyph(&font_data, '猫', 28.0).expect("shaped");
    assert_ne!(glyph_id, 0);

    let font = fontdue::Font::from_bytes(font_data.as_slice(), fontdue::FontSettings::default())
        .expect("fontdue parses font");
    let (metrics, bitmap) = font.rasterize_indexed(glyph_id, 28.0);
    assert!(metrics.width > 0 && metrics.height > 0);
    assert!(bitmap.iter().any(|&alpha| alpha > 0));
}

#[test]
fn render_plan_matches_command_stream() {
    let Some(font_path) = find_font() else {
        eprintln!("skipping: Noto Serif CJK JP not found");
        return;
    };
    let font_data = std::fs::read(&font_path).expect("font readable");
    let commands = sample_commands();
    let plan = plan_render(&commands, &font_data).expect("plan");

    let glyph_commands = commands
        .iter()
        .filter(|c| matches!(c, DrawCommand::Glyph { .. }))
        .count();
    let rect_commands = commands
        .iter()
        .filter(|c| matches!(c, DrawCommand::Rect { .. }))
        .count();
    assert_eq!(plan.glyphs.len(), glyph_commands);
    assert_eq!(plan.rects.len(), rect_commands);
    assert_eq!(plan.glyph_command_count, glyph_commands);
    assert_eq!(plan.rect_command_count, rect_commands);
    assert_eq!(
        plan.batches,
        vec![
            PlanBatch::Rects(0..rect_commands),
            PlanBatch::Glyphs(0..glyph_commands),
        ]
    );

    // Rect geometry must match the command stream exactly, and glyph UVs
    // must stay inside the atlas.
    let rect_commands_data: Vec<&DrawCommand> = commands
        .iter()
        .filter(|c| matches!(c, DrawCommand::Rect { .. }))
        .collect();
    for (instance, command) in plan.rects.iter().zip(rect_commands_data) {
        let DrawCommand::Rect {
            x,
            y,
            width,
            height,
            radius,
            color,
        } = command
        else {
            unreachable!()
        };
        assert_eq!(instance.rect, [*x, *y, *width, *height]);
        assert_eq!(instance.radius, *radius);
        assert_eq!(instance.color, *color);
    }
    for instance in &plan.glyphs {
        for coordinate in instance.uv {
            assert!((0.0..=1.0).contains(&coordinate));
        }
        assert!(instance.rect[2] >= 0.0 && instance.rect[3] >= 0.0);
    }
    assert!(plan
        .glyphs
        .iter()
        .any(|g| g.color == [0.0, 0.0, 0.0, 1.0]));
    assert!(plan
        .glyphs
        .iter()
        .any(|g| g.color == [0.2, 0.2, 0.2, 1.0]));

    // Every non-empty glyph quad must sit inside its command's em cell.
    let glyph_commands_data: Vec<&DrawCommand> = commands
        .iter()
        .filter(|c| matches!(c, DrawCommand::Glyph { .. }))
        .collect();
    for (instance, command) in plan.glyphs.iter().zip(glyph_commands_data) {
        let DrawCommand::Glyph { x, y, size, .. } = command else {
            unreachable!()
        };
        if instance.rect[2] == 0.0 || instance.rect[3] == 0.0 {
            continue;
        }
        assert!(instance.rect[0] >= *x - 0.01, "{instance:?} vs {command:?}");
        assert!(instance.rect[1] >= *y - 0.01, "{instance:?} vs {command:?}");
        assert!(
            instance.rect[0] + instance.rect[2] <= *x + *size + 0.01,
            "{instance:?} vs {command:?}"
        );
        assert!(
            instance.rect[1] + instance.rect[3] <= *y + *size + 0.01,
            "{instance:?} vs {command:?}"
        );
    }
}

#[test]
fn draw_batches_preserve_command_order() {
    let Some(font_path) = find_font() else {
        eprintln!("skipping: Noto Serif CJK JP not found");
        return;
    };
    let font_data = std::fs::read(&font_path).expect("font readable");
    let commands = vec![
        DrawCommand::Rect {
            x: 0.0,
            y: 0.0,
            width: 10.0,
            height: 10.0,
            radius: 2.0,
            color: [1.0, 1.0, 1.0, 1.0],
        },
        DrawCommand::Glyph {
            ch: "あ".to_string(),
            x: 0.0,
            y: 0.0,
            size: 20.0,
            color: [0.0, 0.0, 0.0, 1.0],
            kind: GlyphKind::Body,
        },
        DrawCommand::Rect {
            x: 1.0,
            y: 1.0,
            width: 5.0,
            height: 5.0,
            radius: 1.0,
            color: [1.0, 0.0, 0.0, 1.0],
        },
        DrawCommand::Glyph {
            ch: "い".to_string(),
            x: 0.0,
            y: 20.0,
            size: 20.0,
            color: [0.0, 0.0, 0.0, 1.0],
            kind: GlyphKind::Body,
        },
    ];
    let plan = plan_render(&commands, &font_data).expect("plan");
    assert_eq!(
        plan.batches,
        vec![
            PlanBatch::Rects(0..1),
            PlanBatch::Glyphs(0..1),
            PlanBatch::Rects(1..2),
            PlanBatch::Glyphs(1..2),
        ]
    );
}

#[test]
fn offscreen_wgpu_render_emits_ink_pixels() {
    let Some(font_path) = find_font() else {
        eprintln!("skipping: Noto Serif CJK JP not found");
        return;
    };
    let commands = sample_commands();
    let rendered = match render_commands(&commands, 400, 480, &font_path) {
        Ok(rendered) => rendered,
        Err(RenderError::NoAdapter) => {
            eprintln!("skipping: no wgpu adapter available");
            return;
        }
        Err(error) => panic!("render failed: {error}"),
    };

    assert_eq!(rendered.plan_glyphs, rendered.glyph_commands);
    assert_eq!(rendered.plan_rects, rendered.rect_commands);
    assert_eq!(rendered.rgba.len(), 400 * 480 * 4);

    let ink_pixels = rendered
        .rgba
        .chunks_exact(4)
        .filter(|pixel| pixel[0] < 180 && pixel[1] < 180 && pixel[2] < 180)
        .count();
    assert!(ink_pixels > 0, "expected dark glyph pixels, got none");
}

#[test]
fn render_plan_without_gpu_is_deterministic() {
    let Some(font_path) = find_font() else {
        eprintln!("skipping: Noto Serif CJK JP not found");
        return;
    };
    let font_data = std::fs::read(&font_path).expect("font readable");
    let commands = sample_commands();
    let first = plan_render(&commands, &font_data).expect("plan");
    let second = plan_render(&commands, &font_data).expect("plan");
    assert_eq!(first.glyphs.len(), second.glyphs.len());
    assert_eq!(first.atlas, second.atlas);
}

#[test]
fn render_plan_can_be_rendered_directly() {
    let Some(font_path) = find_font() else {
        eprintln!("skipping: Noto Serif CJK JP not found");
        return;
    };
    let font_data = std::fs::read(&font_path).expect("font readable");
    let commands = sample_commands();
    let plan = plan_render(&commands, &font_data).expect("plan");
    match render_plan(&plan, 400, 480) {
        Ok(rendered) => assert!(rendered.rgba.iter().any(|&channel| channel < 180)),
        Err(RenderError::NoAdapter) => {
            eprintln!("skipping: no wgpu adapter available");
        }
        Err(error) => panic!("render failed: {error}"),
    }
}
