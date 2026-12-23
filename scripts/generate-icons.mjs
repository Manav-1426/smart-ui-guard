import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const ICON_SIZES = [16, 48, 128];
const OUT_DIR = resolve(process.cwd(), 'public/icons');

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function blendPixel(pixels, size, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= size || y >= size || a <= 0) return;
  const idx = (y * size + x) * 4;
  const srcA = Math.min(1, a);
  const dstA = pixels[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  pixels[idx] = Math.round((r * srcA + pixels[idx] * dstA * (1 - srcA)) / outA);
  pixels[idx + 1] = Math.round((g * srcA + pixels[idx + 1] * dstA * (1 - srcA)) / outA);
  pixels[idx + 2] = Math.round((b * srcA + pixels[idx + 2] * dstA * (1 - srcA)) / outA);
  pixels[idx + 3] = Math.round(outA * 255);
}

function roundedRectSignedDistance(px, py, halfW, halfH, radius) {
  const qx = Math.abs(px) - halfW + radius;
  const qy = Math.abs(py) - halfH + radius;
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    radius
  );
}

function renderIcon(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const center = (size - 1) / 2;
  const outerHalf = size * 0.44;
  const outerRadius = size * 0.22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x - center;
      const py = y - center;

      // Deep slate background tile
      const bgDist = roundedRectSignedDistance(px, py, outerHalf, outerHalf, outerRadius);
      if (bgDist < 0.75) {
        const alpha = Math.max(0, Math.min(1, 0.75 - bgDist));
        blendPixel(pixels, size, x, y, 17, 24, 39, alpha);
      }

      // Inner inspection frame (stroke)
      const frameHalf = size * 0.26;
      const frameStroke = Math.max(1.1, size * 0.065);
      const frameDist = Math.abs(
        roundedRectSignedDistance(px, py, frameHalf, frameHalf, size * 0.05),
      );
      if (frameDist < frameStroke * 0.5 + 0.5) {
        const alpha = Math.max(0, Math.min(1, frameStroke * 0.5 + 0.5 - frameDist));
        // Subtle corner reticle look by fading midpoints slightly less crisp? Keep solid clean stroke.
        blendPixel(pixels, size, x, y, 248, 250, 252, alpha);
      }

      // Crisp emerald check/status dot in upper-right corner of the frame
      const dotX = size * 0.2;
      const dotY = -size * 0.2;
      const dotR = Math.max(1.4, size * 0.085);
      const dotDist = Math.hypot(px - dotX, py - dotY) - dotR;
      if (dotDist < 0.75) {
        const alpha = Math.max(0, Math.min(1, 0.75 - dotDist));
        blendPixel(pixels, size, x, y, 16, 185, 129, alpha);
      }

      // Horizontal ruler / scan line accent inside frame
      const barHalfW = size * 0.14;
      const barHalfH = Math.max(0.7, size * 0.032);
      const barDist = roundedRectSignedDistance(px, py - size * 0.04, barHalfW, barHalfH, barHalfH);
      if (barDist < 0.6) {
        const alpha = Math.max(0, Math.min(1, 0.6 - barDist));
        blendPixel(pixels, size, x, y, 245, 158, 11, alpha);
      }
    }
  }

  const rawRows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    rawRows[y * (size * 4 + 1)] = 0;
    pixels.copy(rawRows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(rawRows, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const size of ICON_SIZES) {
  const filePath = resolve(OUT_DIR, `icon-${size}.png`);
  writeFileSync(filePath, renderIcon(size));
}
console.log(`Generated icons (${ICON_SIZES.join(', ')}px) in ${OUT_DIR}`);
