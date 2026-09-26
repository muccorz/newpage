// Strict upper bound for saved static images (80 KiB).
export const MAX_IMAGE_BYTES = 80 * 1024;
export const IMAGE_QUALITIES = [82, 72, 62, 52, 42, 34];

// Walk GIF blocks: raw 0x2c bytes inside compressed data are not frame markers.
export function isAnimatedGif(bytes: Uint8Array): boolean {
  const signature = String.fromCharCode(...bytes.subarray(0, 6));
  if ((signature !== "GIF87a" && signature !== "GIF89a") || bytes.length < 13) return false;
  let offset = 13;
  if (bytes[10] & 0x80) offset += 3 * (1 << ((bytes[10] & 7) + 1));
  let frames = 0;
  const skipBlocks = () => {
    while (offset < bytes.length) {
      const size = bytes[offset++];
      if (size === 0) return true;
      offset += size;
    }
    return false;
  };
  while (offset < bytes.length) {
    const block = bytes[offset++];
    if (block === 0x3b) return false;
    if (block === 0x21) {
      offset++; // Extension label.
      if (!skipBlocks()) return false;
    } else if (block === 0x2c) {
      if (offset + 9 > bytes.length) return false;
      const packed = bytes[offset + 8];
      offset += 9;
      if (packed & 0x80) offset += 3 * (1 << ((packed & 7) + 1));
      offset++; // LZW minimum code size.
      if (!skipBlocks()) return false;
      if (++frames > 1) return true;
    } else {
      return false;
    }
  }
  return false;
}
