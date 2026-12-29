/**
 * The app icon as code: vector shapes and a small rasteriser without any dependencies. Used for the
 * website (generate-icons.mjs) and for the mobile apps (mobile-prepare.mjs).
 */
import zlib from 'node:zlib';

const INK = '#1f1b18';
const CREAM = '#fffdf8';
const FUR = '#4b4550';

/** Shapes are drawn in order on a 512×512 canvas. Paths may use absolute M, L, C, Q and Z. */
const BACKGROUND = [
  { d: 'M0 0 L512 0 L512 512 L0 512 Z', fill: '#ffd84f' },
  // Sun rays behind the head.
  ...Array.from({ length: 8 }, (_, i) => {
    const point = (turn) => {
      const a = (turn * Math.PI) / 8;
      return `${(256 + 460 * Math.cos(a)).toFixed(1)} ${(270 + 460 * Math.sin(a)).toFixed(1)}`;
    };
    return { d: `M256 270 L${point(2 * i)} L${point(2 * i + 1)} Z`, fill: '#ffe68a' };
  }),
];
const CAT = [
  // Ears.
  { d: 'M128 236 C104 176 104 126 118 94 C156 104 196 134 214 164 Z', fill: FUR, stroke: INK, width: 16 },
  { d: 'M384 236 C408 176 408 126 394 94 C356 104 316 134 298 164 Z', fill: FUR, stroke: INK, width: 16 },
  { d: 'M142 200 C132 164 132 142 138 124 C160 134 180 150 192 168 Z', fill: '#f7a8b8' },
  { d: 'M370 200 C380 164 380 142 374 124 C352 134 332 150 320 168 Z', fill: '#f7a8b8' },
  // Head with the white tuxedo blaze.
  { d: 'M256 142 C356 142 412 204 412 278 C412 354 346 394 256 394 C166 394 100 354 100 278 C100 204 156 142 256 142 Z', fill: FUR },
  { d: 'M256 200 C272 252 296 268 340 288 C384 312 366 372 330 384 C284 397 228 397 182 384 C146 372 128 312 172 288 C216 268 240 252 256 200 Z', fill: CREAM },
  { d: 'M256 142 C356 142 412 204 412 278 C412 354 346 394 256 394 C166 394 100 354 100 278 C100 204 156 142 256 142 Z', stroke: INK, width: 16 },
  // Happy closed eyes, cheeks, nose, open smile.
  { d: 'M158 278 Q188 238 218 278', stroke: INK, width: 26 },
  { d: 'M294 278 Q324 238 354 278', stroke: INK, width: 26 },
  { d: 'M158 278 Q188 238 218 278', stroke: '#fff', width: 11 },
  { d: 'M294 278 Q324 238 354 278', stroke: '#fff', width: 11 },
  { d: 'M150 320 C150 304 190 304 190 320 C190 336 150 336 150 320 Z', fill: '#ff9d94' },
  { d: 'M322 320 C322 304 362 304 362 320 C362 336 322 336 322 320 Z', fill: '#ff9d94' },
  { d: 'M220 330 Q256 346 292 330 C294 378 274 388 256 388 C238 388 218 378 220 330 Z', fill: '#a83b4c', stroke: INK, width: 10 },
  { d: 'M238 372 Q256 352 274 372 Q266 383 256 383 Q246 383 238 372 Z', fill: '#ff9fae' },
  { d: 'M238 304 Q256 296 274 304 Q268 326 256 328 Q244 326 238 304 Z', fill: '#f2788c', stroke: INK, width: 8 },
  { d: 'M116 300 L58 288 M116 326 L60 336 M396 300 L454 288 M396 326 L452 336', stroke: INK, width: 9 },
  // Fish biscuit held in front.
  { d: 'M318 436 C346 408 372 396 392 396 C398 420 390 434 382 444 C390 454 398 470 392 492 C372 490 346 470 318 436 Z', fill: '#dd5148', stroke: INK, width: 13 },
  { d: 'M126 438 C146 394 196 378 246 384 C294 390 326 412 332 438 C322 470 288 494 240 496 C190 498 144 480 126 438 Z', fill: '#ff7f73', stroke: INK, width: 13 },
  { d: 'M168 418 C188 402 214 396 238 398', stroke: '#ffb3a8', width: 13 },
  { d: 'M232 402 C250 422 250 454 232 476', stroke: INK, width: 9 },
  { d: 'M190 430 C190 416 210 416 210 430 C210 444 190 444 190 430 Z', fill: INK },
  { d: 'M272 424 C272 415 284 415 284 424 C284 433 272 433 272 424 Z M290 450 C290 441 302 441 302 450 C302 459 290 459 290 450 Z M264 466 C264 457 276 457 276 466 C276 475 264 475 264 466 Z', fill: INK },
  // Paws.
  { d: 'M108 470 C100 430 120 414 144 414 C168 414 188 430 180 470 C174 492 114 492 108 470 Z', fill: CREAM, stroke: INK, width: 13 },
  { d: 'M290 480 C282 440 302 424 326 424 C350 424 370 440 362 480 C356 502 296 502 290 480 Z', fill: CREAM, stroke: INK, width: 13 },
  { d: 'M134 426 L134 446 M156 426 L156 446 M316 436 L316 456 M338 436 L338 456', stroke: INK, width: 9 },
];
const SHAPES = [...BACKGROUND, ...CAT];

const rgb = (hex) => {
  const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};

/** Turns a path into polylines, one per subpath. */
function flatten(d) {
  const tokens = d.match(/[MLCQZ]|-?\d+(?:\.\d+)?/g);
  const lines = [];
  let line = [];
  let i = 0;
  const point = () => [Number(tokens[i++]), Number(tokens[i++])];
  while (i < tokens.length) {
    const command = tokens[i++];
    if (command === 'M') lines.push((line = [point()]));
    else if (command === 'L') line.push(point());
    else if (command === 'Z') line.push(line[0]);
    else {
      const p = [line[line.length - 1], ...Array.from({ length: command === 'C' ? 3 : 2 }, point)];
      for (let s = 1; s <= 24; s++) {
        // De Casteljau's algorithm works for any degree.
        let q = p;
        const t = s / 24;
        while (q.length > 1) {
          q = q.slice(1).map(([x, y], k) => [q[k][0] + (x - q[k][0]) * t, q[k][1] + (y - q[k][1]) * t]);
        }
        line.push(q[0]);
      }
    }
  }
  return lines;
}

const prepare = (shapes) =>
  shapes.map((shape) => {
    const lines = flatten(shape.d);
    const ys = lines.flat().map((p) => p[1]);
    const r = (shape.width ?? 0) / 2;
    return {
      segments: lines.flatMap((line) => line.slice(1).map((end, i) => [...line[i], ...end])),
      r,
      fill: shape.fill && rgb(shape.fill),
      stroke: shape.stroke && rgb(shape.stroke),
      y0: Math.min(...ys) - r,
      y1: Math.max(...ys) + r,
    };
  });

const LAYERS = { full: prepare(SHAPES), background: prepare(BACKGROUND), cat: prepare(CAT) };

/** Reduces the shapes to what matters on one line, topmost shape first. */
function scanline(shapes, y) {
  const row = [];
  for (const { segments, r, fill, stroke, y0, y1 } of shapes) {
    if (y < y0 || y > y1) continue;
    const near = stroke
      ? segments.filter((s) => Math.min(s[1], s[3]) - r <= y && Math.max(s[1], s[3]) + r >= y)
      : [];
    const crossings = fill
      ? segments
          .filter((s) => s[1] > y !== s[3] > y)
          .map(([x1, y1, x2, y2]) => ((x2 - x1) * (y - y1)) / (y2 - y1) + x1)
      : [];
    if (near.length || crossings.length) row.unshift({ near, crossings, r, fill, stroke });
  }
  return row;
}

function colorAt(row, x, y) {
  for (const { near, crossings, r, fill, stroke } of row) {
    for (const [x1, y1, x2, y2] of near) {
      if (x < Math.min(x1, x2) - r || x > Math.max(x1, x2) + r) continue;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
      if ((x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2 <= r * r) return stroke;
    }
    let hit = false;
    for (const crossing of crossings) if (x < crossing) hit = !hit;
    if (hit) return fill;
  }
  return null;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function crc32(buffer) {
  let crc = ~0;
  for (const byte of buffer) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

const SAMPLES = 4;

/**
 * Draws a PNG file.
 *
 * - `layer`: `full`, `background` or `cat`
 * - `view`: `[x, y, width]` of the visible part of the 512×512 canvas
 * - `canvas`: colour around the canvas. Without it, everything that is not painted is transparent.
 * - `round`: cuts out a circle
 *
 * Icons without transparency are written as plain RGB: iOS paints transparent icons black, and the
 * App Store refuses them.
 */
export function renderPng(
  width,
  { height = width, layer = 'full', view = [0, 0, 512], canvas = null, round = false } = {},
) {
  const scale = view[2] / width;
  const back = canvas && rgb(canvas);
  const alpha = !back && (layer === 'cat' || round);
  const channels = alpha ? 4 : 3;
  const raw = Buffer.alloc(height * (width * channels + 1));
  const sums = new Float64Array(width * 4);
  let at = 0;
  for (let y = 0; y < height; y++) {
    sums.fill(0);
    for (let sy = 0; sy < SAMPLES; sy++) {
      const cy = view[1] + (y + (sy + 0.5) / SAMPLES) * scale;
      const outside = back && (cy < 0 || cy > 512);
      const row = outside ? [] : scanline(LAYERS[layer], cy);
      for (let i = 0; i < width * SAMPLES; i++) {
        const px = (i + 0.5) / SAMPLES;
        const cx = view[0] + px * scale;
        if (round && Math.hypot(px - width / 2, y + (sy + 0.5) / SAMPLES - height / 2) > width / 2) continue;
        const color = (back && (outside || cx < 0 || cx > 512) ? null : colorAt(row, cx, cy)) ?? back;
        if (!color) continue;
        const k = Math.floor(i / SAMPLES) * 4;
        for (let c = 0; c < 3; c++) sums[k + c] += color[c];
        sums[k + 3]++;
      }
    }
    raw[at++] = 0;
    for (let k = 0; k < sums.length; k += 4) {
      for (let c = 0; c < 3; c++) raw[at++] = Math.round(sums[k + c] / (sums[k + 3] || 1));
      if (alpha) raw[at++] = Math.round((sums[k + 3] / SAMPLES ** 2) * 255);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, alpha ? 6 : 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export function renderSvg() {
  const paths = SHAPES.map(({ d, fill, stroke, width }) => {
    const line = stroke
      ? ` stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`
      : '';
    return `  <path d="${d}" fill="${fill ?? 'none'}"${line}/>`;
  });
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">',
    '  <clipPath id="r"><rect width="512" height="512" rx="112"/></clipPath>',
    '  <g clip-path="url(#r)">',
    ...paths,
    '  </g>',
    '</svg>',
    '',
  ].join('\n');
}
