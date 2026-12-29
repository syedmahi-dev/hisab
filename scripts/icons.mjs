// Draws the app icon files, so no design program is needed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

// Three bars in a 108 x 108 square: left, top, colour, strength. Each is 20 wide and ends at 78.
const BARS = [
  [28, 50, [255, 162, 77], 1],
  [44, 30, [255, 79, 147], 0.88],
  [60, 40, [124, 92, 255], 0.88],
];

function chunk(name, data) {
  const body = Buffer.concat([Buffer.from(name, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function draw(file, { size = 864, zoom = 1, back = null, white = null }) {
  const row = size * 4 + 1;
  const pixels = Buffer.alloc(row * size);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (((i + 0.5) * 108) / size - 54) / zoom + 54;
      const y = (((j + 0.5) * 108) / size - 54) / zoom + 54;
      let [r, g, b, a] = back ? [...back, 1] : [0, 0, 0, 0];
      BARS.forEach(([left, top, color, strength], n) => {
        const far = Math.hypot(x - left - 10, y - Math.min(Math.max(y, top + 10), 68));
        const edge = Math.min(Math.max(((10 - far) * size * zoom) / 108 + 0.5, 0), 1);
        const over = edge * (white ? white[n] : strength);
        const [cr, cg, cb] = white ? [255, 255, 255] : color;
        const under = a * (1 - over);
        const sum = over + under;
        if (sum > 0) {
          r = (cr * over + r * under) / sum;
          g = (cg * over + g * under) / sum;
          b = (cb * over + b * under) / sum;
        }
        a = sum;
      });
      pixels.set([Math.round(r), Math.round(g), Math.round(b), Math.round(a * 255)], j * row + 1 + i * 4);
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const start = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  writeFileSync(
    `assets/${file}`,
    Buffer.concat([start, chunk('IHDR', head), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]),
  );
}

mkdirSync('assets', { recursive: true });
draw('icon.png', { size: 1024, zoom: 1.3, back: [12, 15, 24] });
draw('icon-front.png', {});
draw('icon-mono.png', { white: [0.5, 0.95, 0.7] });
draw('splash.png', { zoom: 1.9 });
console.log('Made the app icons.');
