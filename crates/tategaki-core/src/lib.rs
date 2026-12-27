//! Pure typesetting rules for vertical Japanese text.
//!
//! `no_std` + `alloc`: no dependencies, so the rules can be embedded in any
//! host (including freestanding targets).
//!
//! The oracle for every function here is the Lean spec under `lean/`: the
//! inline parser and HTML ruby extractor mirror `Jlreq.Inline` / `App.Ruby`,
//! and the character classes, line-break rules and spacing mirror
//! `Jlreq.Class`. Conformance is checked differentially against
//! `lake exe vectors` (see `tests/lean_vectors.rs`).

#![no_std]

extern crate alloc;

pub mod class;
pub mod inline;
pub mod layout;
