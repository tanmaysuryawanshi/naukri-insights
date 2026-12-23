// Draws the icon (three rising bars on a teal tile) and writes the PNG sizes.
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(zlib.crc32(body), body.length + 4);
  return out;
}

// Rounded rectangles in the 128 grid: x, y, width, height, radius, colour.
const SHAPES = [
  [16, 16, 96, 96, 20, [15, 118, 110]],
  [34, 66, 14, 28, 4, [255, 255, 255]],
  [57, 50, 14, 44, 4, [255, 255, 255]],
  [80, 34, 14, 60, 4, [255, 255, 255]],
];

function inside(x, y, [left, top, w, h, r]) {
  const dx = Math.max(left + r - x, 0, x - (left + w - r));
  const dy = Math.max(top + r - y, 0, y - (top + h - r));
  return x >= left && x <= left + w && y >= top && y <= top + h && dx * dx + dy * dy <= r * r;
}

function png(size) {
  const samples = 4;
  const rows = [];
  for (let py = 0; py < size; py++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let px = 0; px < size; px++) {
      const sum = [0, 0, 0];
      let hits = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const x = ((px + (sx + 0.5) / samples) * 128) / size;
          const y = ((py + (sy + 0.5) / samples) * 128) / size;
          const shape = SHAPES.findLast((s) => inside(x, y, s));
          if (!shape) continue;
          hits++;
          shape[5].forEach((v, i) => (sum[i] += v));
        }
      }
      if (!hits) continue;
      const rgba = [...sum.map((v) => Math.round(v / hits)), Math.round((hits / samples ** 2) * 255)];
      row.set(rgba, 1 + px * 4);
    }
    rows.push(row);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6], 8); // 8-bit RGBA
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const size of [16, 32, 48, 128]) {
  fs.writeFileSync(path.join(__dirname, "..", "icons", `icon${size}.png`), png(size));
}
