//! Single-channel glyph atlas with shelf packing.

use alloc::vec;
use alloc::vec::Vec;

#[derive(Clone)]
pub struct Atlas {
    pub width: u32,
    pub height: u32,
    pub pixels: Vec<u8>,
    next_x: u32,
    shelf_y: u32,
    shelf_height: u32,
}

impl Atlas {
    #[must_use]
    pub fn new(width: u32, height: u32) -> Self {
        Self {
            width,
            height,
            pixels: vec![0; (width * height) as usize],
            next_x: 0,
            shelf_y: 0,
            shelf_height: 0,
        }
    }

    /// Reserve an `w` x `h` slot, keeping a 1px gap between glyphs.
    pub fn alloc(&mut self, w: u32, h: u32) -> Option<(u32, u32)> {
        if w == 0 || h == 0 {
            return None;
        }
        if self.next_x + w > self.width {
            self.next_x = 0;
            self.shelf_y += self.shelf_height + 1;
            self.shelf_height = 0;
        }
        if self.shelf_y + h > self.height {
            return None;
        }
        let origin = (self.next_x, self.shelf_y);
        self.next_x += w + 1;
        self.shelf_height = self.shelf_height.max(h);
        Some(origin)
    }

    pub fn blit(&mut self, x: u32, y: u32, w: u32, h: u32, mask: &[u8]) {
        for row in 0..h {
            let dst = ((y + row) * self.width + x) as usize;
            let src = (row * w) as usize;
            let row_len = w as usize;
            self.pixels[dst..dst + row_len].copy_from_slice(&mask[src..src + row_len]);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn packs_on_shelves_without_overlap() {
        let mut atlas = Atlas::new(10, 10);
        let a = atlas.alloc(4, 3).unwrap();
        let b = atlas.alloc(4, 3).unwrap();
        assert_eq!(a, (0, 0));
        assert_eq!(b, (5, 0));
        // No room left on shelf 0; wraps to shelf 1.
        let c = atlas.alloc(4, 3).unwrap();
        assert_eq!(c, (0, 4));
        assert!(atlas.alloc(20, 3).is_none());
    }
}
