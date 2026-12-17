//! Minimal PNG encoder (RGBA8, filter 0) on `no_std` + `alloc`.

use alloc::string::String;
use alloc::vec::Vec;

const SIGNATURE: [u8; 8] = [0x89, b'P', b'N', b'G', b'\r', b'\n', 0x1a, b'\n'];

const fn crc_table() -> [u32; 256] {
    let mut table = [0u32; 256];
    let mut n = 0u32;
    while n < 256 {
        let mut c = n;
        let mut k = 0;
        while k < 8 {
            c = if c & 1 == 1 {
                0xEDB8_8320 ^ (c >> 1)
            } else {
                c >> 1
            };
            k += 1;
        }
        table[n as usize] = c;
        n += 1;
    }
    table
}

static CRC_TABLE: [u32; 256] = crc_table();

fn crc32(bytes: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for &b in bytes {
        crc = CRC_TABLE[((crc ^ u32::from(b)) & 0xFF) as usize] ^ (crc >> 8);
    }
    crc ^ 0xFFFF_FFFF
}

fn push_chunk(out: &mut Vec<u8>, kind: [u8; 4], data: &[u8]) {
    // Data length is bounded by the page buffer, well under u32::MAX.
    #[allow(clippy::cast_possible_truncation)]
    out.extend_from_slice(&(data.len() as u32).to_be_bytes());
    out.extend_from_slice(&kind);
    out.extend_from_slice(data);
    let mut crc_input = Vec::with_capacity(4 + data.len());
    crc_input.extend_from_slice(&kind);
    crc_input.extend_from_slice(data);
    out.extend_from_slice(&crc32(&crc_input).to_be_bytes());
}

/// Encode `rgba` (rows top-down, 4 bytes per pixel) as a PNG.
///
/// # Errors
///
/// Returns an error when the buffer length does not match `width * height * 4`.
pub fn encode_png(width: u32, height: u32, rgba: &[u8]) -> Result<Vec<u8>, String> {
    let row_len = usize::try_from(width)
        .ok()
        .and_then(|w| w.checked_mul(4))
        .ok_or_else(|| alloc::format!("image width {width} overflows"))?;
    let expected = usize::try_from(height)
        .ok()
        .and_then(|h| h.checked_mul(row_len))
        .ok_or_else(|| alloc::format!("image height {height} overflows"))?;
    if rgba.len() != expected {
        return Err(alloc::format!(
            "rgba buffer is {} bytes, expected {expected} for {width}x{height}",
            rgba.len()
        ));
    }

    // Filter byte 0 (None) before every scanline.
    let mut raw = Vec::with_capacity(expected + height as usize);
    for row in rgba.chunks_exact(row_len) {
        raw.push(0);
        raw.extend_from_slice(row);
    }
    let idat = miniz_oxide::deflate::compress_to_vec_zlib(&raw, 6);

    let mut ihdr = Vec::with_capacity(13);
    ihdr.extend_from_slice(&width.to_be_bytes());
    ihdr.extend_from_slice(&height.to_be_bytes());
    ihdr.extend_from_slice(&[8, 6, 0, 0, 0]); // 8-bit, RGBA, deflate, filter 0, no interlace

    let mut out = Vec::with_capacity(SIGNATURE.len() + 25 + 12 + idat.len() + 12);
    out.extend_from_slice(&SIGNATURE);
    push_chunk(&mut out, *b"IHDR", &ihdr);
    push_chunk(&mut out, *b"IDAT", &idat);
    push_chunk(&mut out, *b"IEND", &[]);
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_a_tiny_png() {
        let rgba = [255u8, 0, 0, 255, 0, 0, 0, 0];
        let png = encode_png(1, 2, &rgba).unwrap();
        assert_eq!(&png[..8], &SIGNATURE);
        // IHDR chunk starts at 8: length(4) + "IHDR"(4) + 13 data + crc(4).
        assert_eq!(&png[12..16], b"IHDR");
        assert!(png.len() > 33);
    }

    #[test]
    fn rejects_wrong_buffer_length() {
        assert!(encode_png(2, 2, &[0u8; 4]).is_err());
    }
}
