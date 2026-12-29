//! UAX #50 vertical orientation lookup.

use crate::tategaki::orientation_data::{ENDS, STARTS, VALUES};

pub(crate) const fn is_rotated(code: u32) -> bool {
    let mut low = 0_usize;
    let mut high = STARTS.len();
    while low < high {
        let mid = usize::midpoint(low, high);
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_range_of_the_table_is_found_to_its_ends_and_no_further() {
        for (i, (&start, &end)) in STARTS.iter().zip(ENDS).enumerate() {
            let turned = VALUES[i] == 1;
            assert_eq!(
                (is_rotated(start), is_rotated(end)),
                (turned, turned),
                "{start:x}"
            );
            if STARTS.get(i + 1).is_none_or(|next| *next > end + 1) {
                assert!(!is_rotated(end + 1), "{end:x}");
            }
        }
        // As UAX #50 has them: Latin lies down, kana and kanji stand.
        assert!(is_rotated('A' as u32) && !is_rotated('あ' as u32) && !is_rotated('漢' as u32));
    }
}
