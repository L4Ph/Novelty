//! UAX #50 vertical orientation lookup.

use crate::tategaki::orientation_data::{ENDS, STARTS, VALUES};

pub(crate) fn is_rotated(code: u32) -> bool {
    let mut low = 0_usize;
    let mut high = STARTS.len();
    while low < high {
        let mid = (low + high) / 2;
        if code < STARTS[mid] {
            high = mid;
        } else if code > ENDS[mid] {
            low = mid + 1;
        } else {
            return VALUES[mid] == 1;
        }
    }
    false
}
