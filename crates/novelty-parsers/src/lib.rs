//! Site HTML body parsers.

pub mod kakuyomu;
pub mod narou;

pub use kakuyomu::parse_kakuyomu_content;
pub use narou::parse_narou_content;
