//! Vertical layout of `Inline` content into pages of draw placements.
//!
//! Columns run top to bottom and advance right to left. Base characters sit on
//! an em grid; ruby runs on the right side of its base span at `ruby_scale`.
//! Line breaking and spacing follow `class` (the Lean spec).

use alloc::collections::VecDeque;
use alloc::vec::Vec;
use core::mem::take;

use crate::class::{CharClass, aki, can_break, class_of, is_head_prohibited, is_tail_prohibited};
use crate::inline::Inline;

#[derive(Debug, Clone, PartialEq)]
pub struct LayoutParams {
    /// Em size in pixels.
    pub em: f32,
    /// Column pitch as a multiple of `em`.
    pub line_height: f32,
    /// Visible column height in pixels.
    pub column_height: f32,
    /// Columns laid side by side per page.
    pub columns_per_page: usize,
    /// Ruby size as a multiple of `em`.
    pub ruby_scale: f32,
}

impl Default for LayoutParams {
    fn default() -> Self {
        Self {
            em: 32.0,
            line_height: 1.8,
            column_height: 640.0,
            columns_per_page: 8,
            ruby_scale: 0.5,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GlyphKind {
    Base,
    Ruby,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Placement {
    pub ch: char,
    pub kind: GlyphKind,
    /// Horizontal centre of the em cell in page pixels.
    pub center_x: f32,
    /// Top of the em cell in page pixels.
    pub top_y: f32,
    /// Em size in pixels.
    pub size: f32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Page {
    pub glyphs: Vec<Placement>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Layout {
    pub pages: Vec<Page>,
    pub width: f32,
    pub height: f32,
}

#[derive(Debug, Clone)]
enum Atom {
    Char { ch: char, class: CharClass },
    Ruby { base: Vec<char>, ruby: Vec<char> },
    Kenten { base: Vec<char>, mark: Vec<char> },
    NewLine,
}

impl Atom {
    fn first_class(&self) -> CharClass {
        match self {
            Self::Char { class, .. } => *class,
            Self::Ruby { base, .. } | Self::Kenten { base, .. } => {
                base.first().map_or(CharClass::Cl19, |&c| class_of(c))
            }
            Self::NewLine => CharClass::Cl19,
        }
    }

    fn last_class(&self) -> CharClass {
        match self {
            Self::Char { class, .. } => *class,
            Self::Ruby { base, .. } | Self::Kenten { base, .. } => {
                base.last().map_or(CharClass::Cl19, |&c| class_of(c))
            }
            Self::NewLine => CharClass::Cl19,
        }
    }

    // Counts are bounded by the column/page dimensions, far under f32's 24-bit mantissa.
    #[allow(clippy::cast_precision_loss)]
    const fn base_em(&self) -> f32 {
        match self {
            Self::Char { .. } => 1.0,
            Self::Ruby { base, .. } | Self::Kenten { base, .. } => base.len() as f32,
            Self::NewLine => 0.0,
        }
    }
}

fn atoms_of(inlines: &[Inline]) -> Vec<Atom> {
    let mut atoms = Vec::new();
    for inline in inlines {
        match inline {
            Inline::Text(text) => {
                for ch in text.chars() {
                    if ch == '\n' {
                        atoms.push(Atom::NewLine);
                    } else {
                        atoms.push(Atom::Char {
                            ch,
                            class: class_of(ch),
                        });
                    }
                }
            }
            Inline::Ruby { base, ruby } => atoms.push(Atom::Ruby {
                base: base.chars().collect(),
                ruby: ruby.chars().collect(),
            }),
            Inline::Kenten { base, mark } => atoms.push(Atom::Kenten {
                base: base.chars().collect(),
                mark: mark.chars().collect(),
            }),
        }
    }
    atoms
}

/// Pack atoms into columns, applying kinsoku at each column boundary.
///
/// A boundary is preferred at a legal break. When the next atom cannot start a
/// column (行頭禁則) or the last one cannot end it (行末禁則), preceding atoms
/// are pushed into the next column (追い出し). When nothing is left to push,
/// the atom hangs past the column bottom rather than starting the next column
/// illegally.
fn pack_columns(atoms: Vec<Atom>, params: &LayoutParams) -> Vec<Vec<Atom>> {
    let em = params.em;
    let eps = 1e-3;
    let mut columns: Vec<Vec<Atom>> = Vec::new();
    let mut queue: VecDeque<Atom> = atoms.into();
    let mut current: Vec<Atom> = Vec::new();
    let mut height = 0.0f32;

    while let Some(atom) = queue.pop_front() {
        if matches!(atom, Atom::NewLine) {
            // Match the Dart column engine: a newline ends the paragraph
            // column and emits a blank column, giving paragraphs their gap
            // (and blank lines their extra blank columns).
            if !current.is_empty() {
                columns.push(take(&mut current));
                height = 0.0;
            }
            columns.push(Vec::new());
            continue;
        }
        loop {
            let gap = current.last().map_or(0.0, |prev| {
                f32::from(aki(prev.last_class(), atom.first_class())) * em / 8.0
            });
            let need = atom.base_em() * em;
            if current.is_empty() || height + gap + need <= params.column_height + eps {
                height += gap + need;
                current.push(atom);
                break;
            }
            let prev = current.last().expect("current is non-empty");
            let boundary_ok = can_break(prev.last_class(), atom.first_class())
                && !is_head_prohibited(atom.first_class())
                && !is_tail_prohibited(prev.last_class());
            if boundary_ok {
                columns.push(take(&mut current));
                height = 0.0;
                continue;
            }
            // A hanging column is already over its height: keep hanging rather
            // than push a head-prohibited atom into a fresh column.
            if current.len() == 1 || height > params.column_height + eps {
                height += gap + need;
                current.push(atom);
                break;
            }
            let moved = current.pop().expect("current has at least two atoms");
            columns.push(take(&mut current));
            height = 0.0;
            queue.push_front(atom);
            queue.push_front(moved);
            break;
        }
    }
    if !current.is_empty() {
        columns.push(current);
    }
    columns
}

/// Lay out inline content into pages of glyph placements.
// Counts are bounded by the column/page dimensions, far under f32's 24-bit mantissa.
#[allow(clippy::cast_precision_loss)]
#[must_use]
pub fn layout_vertical(inlines: &[Inline], params: &LayoutParams) -> Layout {
    let pitch = params.em * params.line_height;
    let width = params.columns_per_page as f32 * pitch;
    let columns = pack_columns(atoms_of(inlines), params);
    if columns.is_empty() || params.columns_per_page == 0 {
        return Layout {
            pages: Vec::new(),
            width,
            height: params.column_height,
        };
    }
    let mut pages: Vec<Page> = Vec::new();
    for (col_idx, column) in columns.iter().enumerate() {
        let page_idx = col_idx / params.columns_per_page;
        if page_idx == pages.len() {
            pages.push(Page { glyphs: Vec::new() });
        }
        let Some(page) = pages.get_mut(page_idx) else {
            continue;
        };
        let col_in_page = col_idx % params.columns_per_page;
        // Vertical columns run right to left: the first column is the rightmost.
        let center_x = (params.columns_per_page - 1 - col_in_page) as f32 * pitch + pitch / 2.0;
        let mut y = 0.0f32;
        for (i, atom) in column.iter().enumerate() {
            if i > 0 {
                let prev = &column[i - 1];
                y += f32::from(aki(prev.last_class(), atom.first_class())) * params.em / 8.0;
            }
            match atom {
                Atom::Char { ch, .. } => {
                    page.glyphs.push(Placement {
                        ch: *ch,
                        kind: GlyphKind::Base,
                        center_x,
                        top_y: y,
                        size: params.em,
                    });
                    y += params.em;
                }
                Atom::Ruby { base, ruby } => {
                    for (k, ch) in base.iter().enumerate() {
                        page.glyphs.push(Placement {
                            ch: *ch,
                            kind: GlyphKind::Base,
                            center_x,
                            top_y: y + k as f32 * params.em,
                            size: params.em,
                        });
                    }
                    // Ruby sits 0.6em right of the column centre so its 0.5em
                    // body stays inside the column pitch.
                    let ruby_size = params.em * params.ruby_scale;
                    let span = base.len() as f32 * params.em;
                    let total = ruby.len() as f32 * ruby_size;
                    let start = y + (span - total) / 2.0;
                    for (k, ch) in ruby.iter().enumerate() {
                        page.glyphs.push(Placement {
                            ch: *ch,
                            kind: GlyphKind::Ruby,
                            center_x: center_x + params.em * 0.6,
                            top_y: start + k as f32 * ruby_size,
                            size: ruby_size,
                        });
                    }
                    y += span;
                }
                Atom::Kenten { base, mark } => {
                    let mark_size = params.em * params.ruby_scale;
                    let first_mark = mark.first().copied().unwrap_or('・');
                    for (k, ch) in base.iter().enumerate() {
                        let top = y + k as f32 * params.em;
                        page.glyphs.push(Placement {
                            ch: *ch,
                            kind: GlyphKind::Base,
                            center_x,
                            top_y: top,
                            size: params.em,
                        });
                        // Emphasis dots sit to the right of each base character.
                        page.glyphs.push(Placement {
                            ch: first_mark,
                            kind: GlyphKind::Ruby,
                            center_x: center_x + params.em * 0.6,
                            top_y: top + (params.em - mark_size) / 2.0,
                            size: mark_size,
                        });
                    }
                    y += base.len() as f32 * params.em;
                }
                // Newlines never reach a column: pack_columns consumes them.
                Atom::NewLine => {}
            }
        }
    }
    Layout {
        pages,
        width,
        height: params.column_height,
    }
}
