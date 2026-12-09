// Signature photo -> transparent ink: uneven light, a table around the paper, specks, blank pages.
import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { photoToInk } from "../src/lib/contracts/photo-ink.ts";
import { signatureProblem } from "../src/lib/contracts/core.ts";

const W = 900;
const H = 600;

// A loopy signature path, like a hand-written name.
const SIG =
  "M 260 330 C 300 230, 340 230, 330 330 S 380 420, 420 320 C 440 270, 470 270, 480 330 " +
  "C 490 380, 520 380, 540 320 C 560 260, 600 260, 600 330 C 600 380, 640 380, 660 300";

async function photo({
  paper = 225,
  dimTo = paper,
  ink = 40,
  table = false,
  specks = false,
  blank = false,
  stroke = 5,
} = {}) {
  const tableRect = table
    ? `<rect width="${W}" height="${H}" fill="rgb(95,70,50)"/>`
    : "";
  const paperRect = table
    ? `<rect x="70" y="50" width="${W - 140}" height="${H - 100}" fill="url(#g)"/>`
    : `<rect width="${W}" height="${H}" fill="url(#g)"/>`;
  const dots = specks
    ? Array.from(
        { length: 40 },
        (_, i) =>
          `<circle cx="${100 + ((i * 97) % 700)}" cy="${80 + ((i * 53) % 440)}" r="1" fill="rgb(60,60,60)"/>`,
      ).join("")
    : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0" stop-color="rgb(${paper},${paper},${paper - 6})"/>
      <stop offset="1" stop-color="rgb(${dimTo},${dimTo},${dimTo - 6})"/>
    </linearGradient></defs>
    ${tableRect}${paperRect}${dots}
    ${blank ? "" : `<path d="${SIG}" fill="none" stroke="rgb(${ink},${ink},${ink + 20})" stroke-width="${stroke}" stroke-linecap="round"/>`}
  </svg>`;
  const { data, info } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { d: new Uint8ClampedArray(data), w: info.width, h: info.height };
}

// Crops the converted pixels the way the pages do, then runs the server's check on the alpha.
function serverCheck(d, w, r) {
  const alpha = new Uint8Array(r.w * r.h);
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++)
      alpha[y * r.w + x] = d[((r.y + y) * w + r.x + x) * 4 + 3];
  return signatureProblem(alpha, r.w, r.h);
}

for (const [name, opts] of [
  ["bright paper", {}],
  ["dim, uneven light", { paper: 150, dimTo: 95, ink: 25 }],
  ["paper on a table", { table: true }],
  ["blue-ish ballpoint and specks", { ink: 70, specks: true }],
  ["thick marker on a table, dim", { stroke: 14, table: true, paper: 170, dimTo: 120 }],
]) {
  test(`photo: ${name}`, async () => {
    const { d, w, h } = await photo(opts);
    const r = photoToInk(d, w, h);
    assert.equal(r.ok, true, r.error);
    // The crop hugs the signature (x 250-670, y 220-420), not the paper or table.
    assert.ok(r.x > 200 && r.x < 262, `x ${r.x}`);
    assert.ok(r.x + r.w > 655 && r.x + r.w < 720, `right ${r.x + r.w}`);
    assert.ok(r.y > 180 && r.y + r.h < 460, `y ${r.y}..${r.y + r.h}`);
    assert.equal(serverCheck(d, w, r), null);
  });
}

test("photo: blank paper is refused", async () => {
  const { d, w, h } = await photo({ blank: true, table: true });
  const r = photoToInk(d, w, h);
  assert.equal(r.ok, false);
  assert.match(r.error, /No clear signature/);
});

test("photoToInk survives toString embedding (sign page)", async () => {
  const embedded = new Function(`${photoToInk.toString()}; return photoToInk;`)();
  const { d, w, h } = await photo();
  assert.equal(embedded(d, w, h).ok, true);
});
