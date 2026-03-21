/**
 * Generate a 256x256 PNG icon for the Markdown Editor.
 * Uses only Node.js built-in modules (no external dependencies).
 * Draws a rounded-rect background in Catppuccin Mocha blue with a white "M" letter.
 */
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const SIZE = 256;

// Colors (Catppuccin Mocha)
const BG = [30, 30, 46, 255];       // #1e1e2e
const ACCENT = [137, 180, 250, 255]; // #89b4fa
const WHITE = [205, 214, 244, 255];  // #cdd6f4

function dist(x, y, cx, cy) {
  return Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
}

function inRoundedRect(x, y, rx, ry, rw, rh, radius) {
  if (x < rx || x >= rx + rw || y < ry || y >= ry + rh) return false;
  // Check corners
  const corners = [
    [rx + radius, ry + radius],
    [rx + rw - radius, ry + radius],
    [rx + radius, ry + rh - radius],
    [rx + rw - radius, ry + rh - radius],
  ];
  for (const [cx, cy] of corners) {
    const inCornerRegion =
      (x < rx + radius || x >= rx + rw - radius) &&
      (y < ry + radius || y >= ry + rh - radius);
    if (inCornerRegion && dist(x, y, cx, cy) > radius) return false;
  }
  return true;
}

// Draw the "M" as a polygon-fill approach
function inLetterM(x, y) {
  // M bounding box
  const mx = 58, my = 70, mw = 140, mh = 116;
  if (x < mx || x >= mx + mw || y < my || y >= my + mh) return false;

  const strokeW = 22;
  const cx = mx + mw / 2; // center x = 128

  // Left vertical stroke
  if (x >= mx && x < mx + strokeW) return true;
  // Right vertical stroke
  if (x >= mx + mw - strokeW && x < mx + mw) return true;

  // Left diagonal (from top-left going to center-bottom)
  const diagTopY = my;
  const diagBotY = my + mh * 0.6;
  const diagLeftTopX = mx;
  const diagLeftBotX = cx;
  if (y >= diagTopY && y <= diagBotY) {
    const t = (y - diagTopY) / (diagBotY - diagTopY);
    const lineX = diagLeftTopX + t * (diagLeftBotX - diagLeftTopX);
    if (Math.abs(x - lineX) < strokeW / 2) return true;
  }

  // Right diagonal (from top-right going to center-bottom)
  const diagRightTopX = mx + mw;
  const diagRightBotX = cx;
  if (y >= diagTopY && y <= diagBotY) {
    const t = (y - diagTopY) / (diagBotY - diagTopY);
    const lineX = diagRightTopX + t * (diagRightBotX - diagRightTopX);
    if (Math.abs(x - lineX) < strokeW / 2) return true;
  }

  return false;
}

// Generate pixel data
const pixels = Buffer.alloc(SIZE * SIZE * 4);

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const idx = (y * SIZE + x) * 4;
    let color;

    if (inRoundedRect(x, y, 16, 16, 224, 224, 40)) {
      if (inLetterM(x, y)) {
        color = WHITE;
      } else {
        // Subtle gradient on the background
        const gradientFactor = 0.85 + 0.15 * (1 - y / SIZE);
        color = ACCENT.map((c, i) => i === 3 ? c : Math.round(c * gradientFactor));
      }
    } else {
      color = [0, 0, 0, 0]; // transparent
    }

    pixels[idx] = color[0];
    pixels[idx + 1] = color[1];
    pixels[idx + 2] = color[2];
    pixels[idx + 3] = color[3];
  }
}

// Encode PNG
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuffer, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

// IHDR
const ihdrData = Buffer.alloc(13);
ihdrData.writeUInt32BE(SIZE, 0);
ihdrData.writeUInt32BE(SIZE, 4);
ihdrData[8] = 8;  // bit depth
ihdrData[9] = 6;  // RGBA
ihdrData[10] = 0; // compression
ihdrData[11] = 0; // filter
ihdrData[12] = 0; // interlace

// Raw image data with filter bytes
const rawData = Buffer.alloc(SIZE * (SIZE * 4 + 1));
for (let y = 0; y < SIZE; y++) {
  rawData[y * (SIZE * 4 + 1)] = 0; // no filter
  pixels.copy(rawData, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}

const compressed = zlib.deflateSync(rawData, { level: 9 });

const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const png = Buffer.concat([
  signature,
  makeChunk('IHDR', ihdrData),
  makeChunk('IDAT', compressed),
  makeChunk('IEND', Buffer.alloc(0)),
]);

const outPath = path.join(__dirname, '..', 'build', 'icon.png');
fs.writeFileSync(outPath, png);
console.log(`Icon generated: ${outPath} (${png.length} bytes)`);
