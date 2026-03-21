/**
 * Convert a 256x256 PNG file to ICO format.
 * ICO with a single 256x256 PNG entry (Vista+ style).
 */
const fs = require('fs');
const path = require('path');

const pngPath = path.join(__dirname, '..', 'build', 'icon.png');
const icoPath = path.join(__dirname, '..', 'build', 'icon.ico');

const pngData = fs.readFileSync(pngPath);

// Parse PNG to get dimensions
if (pngData[0] !== 137 || pngData[1] !== 80) {
  throw new Error('Not a valid PNG file');
}

// Read IHDR width/height
const width = pngData.readUInt32BE(16);
const height = pngData.readUInt32BE(20);

if (width !== 256 || height !== 256) {
  throw new Error(`Expected 256x256, got ${width}x${height}`);
}

// ICO format:
// ICONDIR (6 bytes) + ICONDIRENTRY (16 bytes) + PNG data
const iconDir = Buffer.alloc(6);
iconDir.writeUInt16LE(0, 0);      // reserved
iconDir.writeUInt16LE(1, 2);      // type: 1 = ICO
iconDir.writeUInt16LE(1, 4);      // count: 1 image

const iconEntry = Buffer.alloc(16);
iconEntry[0] = 0;                  // width: 0 means 256
iconEntry[1] = 0;                  // height: 0 means 256
iconEntry[2] = 0;                  // color palette
iconEntry[3] = 0;                  // reserved
iconEntry.writeUInt16LE(1, 4);    // color planes
iconEntry.writeUInt16LE(32, 6);   // bits per pixel
iconEntry.writeUInt32LE(pngData.length, 8);  // size of PNG data
iconEntry.writeUInt32LE(22, 12);  // offset = 6 (dir) + 16 (entry)

const ico = Buffer.concat([iconDir, iconEntry, pngData]);
fs.writeFileSync(icoPath, ico);
console.log(`ICO generated: ${icoPath} (${ico.length} bytes)`);
