//! The works of the sites and of the library: got, kept and searched.
//!
//! TSX asks through [`works::Works`], and gets what is another for it: the database, the sites and
//! what is kept in memory are in here and nowhere else.

pub mod content;
pub mod db;
mod recent;
pub mod shelf;
pub mod sites;
pub mod types;
pub mod works;

use nsh_core::prelude::*;

#[native_module("novelty-works")]
fn native(registry: &mut Registry) {
    registry.module::<works::Works>();
}
