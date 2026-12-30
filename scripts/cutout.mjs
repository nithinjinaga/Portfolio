// Cuts you out of the flat background in photo/me.jpg and writes public/me.webp.
// Run: npm run cutout            (or: npm run cutout -- 24   to remove more background)
import sharp from 'sharp';
import { existsSync } from 'node:fs';

const src = ['photo/me.jpg', 'photo/me.jpeg', 'photo/me.png'].find(existsSync);
if (!src) { console.error('Put your picture at photo/me.jpg first.'); process.exit(1); }
const TOL = Number(process.argv[2] || 16);

const { data, info } = await sharp(src).rotate().resize({ width: 1200, height: 1500, fit: 'inside', withoutEnlargement: true })
  .removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;

// Background colour: the median of the top edge and the upper half of both sides.
const s = [[], [], []];
const take = i => { for (let c = 0; c < 3; c++) s[c].push(data[i * 3 + c]); };
for (let x = 0; x < w; x++) take(x + 2 * w);
for (let y = 0; y < h / 2; y++) { take(y * w + 2); take(y * w + w - 3); }
const bg = s.map(a => a.sort((p, q) => p - q)[a.length >> 1]);
const dist = i => Math.hypot(data[i * 3] - bg[0], data[i * 3 + 1] - bg[1], data[i * 3 + 2] - bg[2]);

// Flood fill from the top and sides. The bottom edge is left out: your shoulders run off it.
const out = new Uint8Array(w * h), stack = [];
const push = i => { if (!out[i] && dist(i) < TOL) { out[i] = 1; stack.push(i); } };
for (let x = 0; x < w; x++) push(x);
for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
while (stack.length) {
  const i = stack.pop(), x = i % w;
  if (x) push(i - 1);
  if (x < w - 1) push(i + 1);
  if (i >= w) push(i - w);
  if (i < w * (h - 1)) push(i + w);
}

// Soft edge: pixels beside the background keep only as much as they differ from it, so hair and rim light survive.
const alpha = Buffer.alloc(w * h);
for (let i = 0; i < w * h; i++) {
  if (out[i]) continue;
  const x = i % w, y = (i / w) | 0;
  let near = false;
  for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) {
    const X = x + dx, Y = y + dy;
    if (X >= 0 && Y >= 0 && X < w && Y < h && out[Y * w + X]) { near = true; break; }
  }
  alpha[i] = near ? Math.min(255, Math.max(70, (dist(i) / (TOL * 3)) * 255)) : 255;
}
const removed = out.reduce((a, b) => a + b, 0) / out.length;
const png = await sharp(data, { raw: { width: w, height: h, channels: 3 } })
  .joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } }).png().toBuffer();
await sharp(png).trim().webp({ quality: 88 }).toFile('public/me.webp');
console.log(`Saved public/me.webp from ${src}. Removed ${(removed * 100).toFixed(0)}% as background.`);
if (removed < .15 || removed > .85) console.log('That looks off. Check the background is one flat colour, or try another number: npm run cutout -- 24');
