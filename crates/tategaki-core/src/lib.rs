//! Pure typesetting rules for vertical Japanese text.
//!
//! The oracle for every function here is the Lean spec under `lean/`: the
//! inline parser and HTML ruby extractor mirror `Jlreq.Inline` / `App.Ruby`,
//! and the character classes, line-break rules and spacing mirror
//! `Jlreq.Class`. Conformance is checked differentially against
//! `lake exe vectors` (see `tests/lean_vectors.rs`).

pub mod class;
pub mod inline;
pub mod layout;
