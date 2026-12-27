//! Layout benchmark: parse + vertical layout of a ~14k character chapter.
//!
//! Run with `mise run bench`.

use std::time::{Duration, Instant};

use tategaki_core::inline::parse_inline;
use tategaki_core::layout::{LayoutParams, layout_vertical};

const BASE: &str = "吾輩は｜猫《ねこ》である。名前はまだ無い。どこで生れたかとんと見当がつかぬ。\
何でも薄暗いじめじめした所でニャーニャー泣いていた事だけは記憶している。\
吾輩はここで始めて人間というものを見た。\n";
const CHARS: usize = 14_000;
const RUNS: usize = 20;

fn median(mut values: Vec<Duration>) -> Duration {
    values.sort();
    values[values.len() / 2]
}

const fn p90(values: &[Duration]) -> Duration {
    values[values.len().saturating_sub(1) * 9 / 10]
}

#[allow(clippy::cast_precision_loss)] // Report-only conversion of a small duration.
fn ms(d: Duration) -> f64 {
    d.as_secs_f64() * 1000.0
}

fn main() {
    let mut text = String::new();
    while text.chars().count() < CHARS {
        text.push_str(BASE);
    }
    let params = LayoutParams {
        em: 57.75,
        line_height: 1.3,
        column_height: 2316.0,
        columns_per_page: 4096,
        ruby_scale: 0.5,
    };

    let mut glyphs = 0;
    let mut pages = 0;
    for _ in 0..3 {
        let layout = layout_vertical(&parse_inline(&text), &params);
        pages = layout.pages.len();
        glyphs = layout.pages.first().map_or(0, |p| p.glyphs.len());
    }
    let mut runs = Vec::with_capacity(RUNS);
    for _ in 0..RUNS {
        let start = Instant::now();
        let parsed = parse_inline(&text);
        let layout = layout_vertical(&parsed, &params);
        std::hint::black_box(&layout);
        runs.push(start.elapsed());
    }
    runs.sort();
    println!(
        "layout: chars={} pages={pages} glyphs={glyphs} runs={RUNS} median={:.2}ms p90={:.2}ms min={:.2}ms max={:.2}ms",
        text.chars().count(),
        ms(median(runs.clone())),
        ms(p90(&runs)),
        ms(runs[0]),
        ms(*runs.last().expect("runs is non-empty")),
    );
}
