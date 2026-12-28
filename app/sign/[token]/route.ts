// The signing page. Plain HTML from a route handler on purpose: no root layout, so no analytics or third-party
// script ever sees the link token. No external fonts or scripts either: everything is inline.
import {
  CONSENT_TEXT,
  isSignable,
  maskEmail,
  SIGNATURE_HELP,
} from "@/lib/contracts/core";
import { loadContract, PRIVATE_HEADERS } from "@/lib/contracts/http";
import { photoToInk } from "@/lib/contracts/photo-ink";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Black and white, like the PDFs (src/lib/pdf/doc-kit.tsx): white paper, black ink, gray text and hairlines,
// no colour at all. Strokes are exported from a transparent canvas, so the server's alpha check and the PDF
// ink do not depend on these colours. The script below mixes the --accent and --ink variables, so keep them.
const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#FFFFFF;--card:#FFFFFF;--text:#000000;--muted:#555555;--accent:#000000;--ink:#000000;--line:#E5E5E5;--rule:#D4D4D4;--field:#FFFFFF;--soft:#F5F5F5;--ease:cubic-bezier(.22,1,.36,1);--spring:cubic-bezier(.34,1.56,.64,1)}
html{background:var(--bg);color-scheme:light}
body{background:var(--bg);color:var(--text);font:16px/1.55 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:24px 16px 56px;-webkit-font-smoothing:antialiased}
main{position:relative;max-width:520px;margin:0 auto;padding:28px 0 0}
h1{font:700 28px/1.2 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);letter-spacing:-.02em}
h2{font-size:15px;color:var(--ink);margin:0 0 12px;display:flex;align-items:center;gap:10px;font-weight:600}
p{color:var(--muted)}
section{padding:22px 0;border-top:1px solid var(--line)}
a.doc,button,label.doc{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 20px;border:1px solid var(--rule);border-radius:10px;font:600 15px Inter,system-ui,sans-serif;cursor:pointer;text-decoration:none;color:var(--ink);background:var(--card);transition:background .2s var(--ease),border-color .2s,color .2s,transform .2s var(--spring),opacity .2s}
a.doc:hover,button:not(:disabled):hover,label.doc:hover{border-color:var(--ink);background:var(--soft)}
button.primary{background:var(--ink);border-color:var(--ink);color:#FFFFFF;width:100%;margin-top:24px;min-height:54px;font-size:16px;gap:10px}
button.primary:not(:disabled):hover{background:#262626;border-color:#262626}
button.small,label.doc{min-height:44px;font-size:14px;padding:0 16px}
button:disabled{opacity:.35;cursor:default}
input[type=text]{width:100%;min-height:52px;padding:0 16px;border:1px solid var(--rule);border-radius:10px;background:var(--field);color:var(--ink);font:16px Inter,system-ui,sans-serif;transition:border-color .2s,box-shadow .2s}
input[type=text]::placeholder{color:#999999}
input[type=text]:focus{outline:none;border-color:var(--ink);box-shadow:0 0 0 3px rgba(0,0,0,.12)}
:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
label.check{display:flex;gap:12px;align-items:flex-start;margin-top:8px;padding-top:22px;border-top:1px solid var(--line);font-size:14px;color:var(--text);cursor:pointer}
label.check input{width:20px;height:20px;margin-top:2px;flex:none;accent-color:#000000}
.row{display:flex;gap:10px;align-items:center;margin-top:10px;flex-wrap:wrap}
#msg{margin-top:16px;font-weight:600;min-height:24px;color:var(--ink)}
/* Progress: a thin black line across the top of the page */
.bar{position:fixed;left:0;right:0;top:0;height:3px;background:var(--line);overflow:hidden;z-index:5}
.bar i{display:block;height:100%;background:var(--ink);transform-origin:left;transform:scaleX(0);transition:transform .6s var(--ease)}
h2 b{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;border:1.5px solid var(--ink);font-size:13px;font-weight:600;color:var(--ink);transition:background .3s var(--ease),color .3s,transform .4s var(--spring)}
section.done h2 b{background:var(--ink);color:#FFFFFF;transform:scale(1.06)}
/* Entrance: each block rises in on its own beat */
.rise{opacity:0;transform:translateY(10px);animation:rise .6s var(--ease) forwards;animation-delay:var(--d,0ms)}
@keyframes rise{to{opacity:1;transform:none}}
.intro{font-size:15px;margin-top:8px}
.eyebrow{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin-bottom:10px;font-weight:600}
.hint{font-size:14px;margin-top:10px;color:var(--muted)}
/* Signature pad: white box, black ink (canvas is transparent, so exports stay alpha-only) */
.pad{position:relative;border-radius:12px;background:var(--field);box-shadow:inset 0 0 0 1.5px var(--rule);overflow:hidden;transition:box-shadow .3s var(--ease)}
.pad:focus-within{box-shadow:inset 0 0 0 1.5px var(--ink)}
.pad canvas{width:100%;height:210px;display:block;background:transparent;border:0;touch-action:none;cursor:crosshair}
.pad>span{position:absolute;left:20px;right:20px;bottom:46px;border-bottom:1px dashed #BBBBBB;padding-bottom:4px;color:#999999;font-size:13px;pointer-events:none;transition:opacity .3s var(--ease),transform .3s var(--ease)}
.pad.inked>span{opacity:0;transform:translateY(6px)}
/* Signature: photo first, drawing as the other choice. One pad serves both, so the export is the same. */
.seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:12px;background:var(--soft);margin-bottom:12px}
.seg button{min-height:44px;border:0;border-radius:9px;font-size:14px;gap:8px;white-space:nowrap;color:var(--muted);background:transparent}
.seg button svg{width:16px;height:16px}
.seg button[aria-pressed=true],.seg button[aria-pressed=true]:hover{background:var(--ink);color:#FFFFFF}
.drop{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:16px;text-align:center;cursor:pointer;background:var(--field);border:1.5px dashed var(--rule);border-radius:12px;transition:background .2s,border-color .2s}
.drop:hover,.drop.over{background:var(--soft);border-color:var(--ink)}
.drop>svg{width:30px;height:30px;color:var(--ink)}
.drop strong{font:600 15px Inter,system-ui,sans-serif;color:var(--ink)}
.drop small{font-size:14px;line-height:1.45;color:var(--muted);max-width:300px}
.drop .cta{display:inline-flex;align-items:center;gap:8px;min-height:44px;margin-top:6px;padding:0 22px;border-radius:10px;background:var(--ink);color:#FFFFFF;font:600 14px Inter,system-ui,sans-serif;transition:transform .2s var(--spring)}
.drop:hover .cta{transform:translateY(-1px)}
#s2:has(#photo:focus-visible) .cta{outline:2px solid var(--ink);outline-offset:3px}
.sr{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}
#s2[data-mode=draw] .drop,#s2.has-photo .drop,#s2[data-mode=photo] .pad>span,#s2[data-mode=draw] .only-photo,#s2[data-mode=photo] .only-draw,#s2:not(.has-photo) .only-photo,#s2.has-photo .pad{display:none}
#s2[data-mode=photo] canvas{pointer-events:none}
/* Preview: the signature as it will sit on the agreement, above a signature line with the typed name */
.preview{margin-top:14px;padding:16px 18px 14px;border:1px solid var(--line);border-radius:12px;background:#FFFFFF}
.preview[hidden]{display:none}
.preview .cap{font-size:12px;letter-spacing:.12em;text-transform:uppercase;font-weight:600;color:var(--muted)}
.preview .sig{display:flex;align-items:flex-end;justify-content:center;min-height:96px;padding:10px 0 6px}
.preview img{display:block;max-width:100%;max-height:96px;width:auto;height:auto}
.preview .line{border-top:1px solid var(--ink);padding-top:6px;font-size:13px;color:var(--muted);min-height:26px}
/* One-time code: six boxes drawn over one real input, so paste and autofill still work. Springs
   move them (script below): a digit drops in with a bounce, the active box lights up, and a full
   code pulls the boxes together into one gray strip that says the code is in (tinted, not solid,
   so it never reads as a second button next to Sign). */
.otp{position:relative;height:58px;margin-top:8px}
/* The code boxes stay folded away (and the input disabled, so no keyboard) until a code is sent */
.reveal{display:none}
.reveal.open{display:block;animation:reveal .55s var(--ease) both}
@keyframes reveal{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
#s3:not(.sent) .post,#s3.sent .pre{display:none}
.otp input{position:absolute;inset:0;width:100%;height:100%;opacity:0;border:0;font-size:16px;z-index:2;cursor:text;caret-color:transparent}
.bx{position:absolute;top:0;height:58px;border-radius:10px;background:var(--field);box-shadow:inset 0 0 0 1.5px var(--rule);display:grid;place-items:center;font:600 22px Inter,system-ui,sans-serif;font-variant-numeric:tabular-nums;color:var(--ink)}
.bx i{font-style:normal;display:block}
.bx .car{position:absolute;width:2px;height:22px;border-radius:1px;background:var(--ink);left:50%;top:18px;margin-left:-1px;opacity:0}
.otp .ok{position:absolute;top:0;left:0;height:58px;display:flex;align-items:center;justify-content:center;gap:8px;font:600 15px Inter,system-ui,sans-serif;color:var(--ink);opacity:0;pointer-events:none}
.otp .ok svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
/* Primary button: squash on press, spinner while busy, tick on success */
button.primary{transition:transform .18s var(--spring),background .3s,opacity .2s}
button.primary:active:not(:disabled){transform:scale(.97)}
button.primary.busy::before{content:"";width:16px;height:16px;border:2px solid rgba(255,255,255,.3);border-top-color:#FFFFFF;border-radius:50%;animation:spin .7s linear infinite}
button.primary.ok{background:var(--ink);border-color:var(--ink);opacity:1;animation:pop .5s var(--spring)}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pop{0%{transform:scale(.96)}100%{transform:scale(1)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important;opacity:1!important;transform:none!important}}
`;

function page(body: string, status = 200) {
  const html = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light"><meta name="theme-color" content="#FFFFFF">
<title>Sign agreement · Meteoric</title>
<style>${CSS}</style></head><body><main>${body}</main></body></html>`;
  return new Response(html, {
    status,
    headers: { ...PRIVATE_HEADERS, "Content-Type": "text/html; charset=utf-8" },
  });
}

const notice = (title: string, text: string, extra = "", status = 200) =>
  page(
    `<h1 class="rise" style="--d:0ms">${esc(title)}</h1><p class="rise intro" style="--d:90ms">${esc(text)}</p>${extra}`,
    status,
  );

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const found = await loadContract(token);
  if (!found)
    return notice(
      "Link not found",
      "Check the link in your email, or ask Meteoric to send a new one.",
      "",
      404,
    );
  const { contract } = found;
  const base = `/sign/${token}`;

  if (contract.status === "signed" || contract.status === "completed") {
    const done = contract.status === "completed";
    return notice(
      "Already signed",
      done
        ? "This agreement is signed and countersigned. The completed copy was emailed to you."
        : "Your signature is in. Meteoric countersigns next and emails the completed copy to you.",
      `<p class="rise" style="--d:180ms;margin-top:24px"><a class="doc" href="${base}/document" target="_blank" rel="noopener">${done ? "Open completed copy" : "Open your signed copy"}</a></p>`,
    );
  }
  if (!isSignable(contract)) {
    return notice(
      "Link no longer active",
      "This version was replaced, cancelled or expired. Ask Meteoric for a new link.",
    );
  }

  return page(`<div class="bar" aria-hidden="true"><i id="progress"></i></div>
<p class="eyebrow rise" style="--d:0ms">Meteoric · Agreement</p>
<h1 class="rise" style="--d:40ms">${esc(contract.title)}</h1>
<p class="rise intro" style="--d:110ms">Sent to ${esc(maskEmail(contract.signer_email))}</p>

<p class="rise" style="--d:150ms;margin-top:16px"><a class="doc" href="${base}/document" target="_blank" rel="noopener">View the agreement (PDF)</a><span class="hint" style="display:block;margin-top:8px">Optional. You can sign without opening it.</span></p>

<section id="s1" class="rise" style="--d:210ms">
<h2><b>1</b>Your full name</h2>
<input type="text" id="name" autocomplete="name" aria-label="Your full name" value="${esc(contract.signer_name || "")}">
</section>

<section id="s2" class="rise" style="--d:270ms" data-mode="photo">
<h2 id="pad-label"><b>2</b>Add your signature</h2>
<div class="seg" role="group" aria-label="How to add your signature">
<button type="button" data-mode="photo" aria-pressed="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/></svg>Upload photo</button>
<button type="button" data-mode="draw" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.4 3.6a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>Draw</button>
</div>
<p class="intro only-draw" style="margin:0 0 10px">${esc(SIGNATURE_HELP)}</p>
<input type="file" id="photo" class="sr" accept="image/*" aria-label="Choose a photo of your signature">
<div class="pad" id="padbox"><canvas id="pad" aria-labelledby="pad-label"></canvas><span>Sign here</span>
<label class="drop" id="drop" for="photo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg><strong>Photo of your signature</strong><small>Sign on plain white paper with a dark pen, then take a clear photo in good light.</small><span class="cta">Choose photo</span></label></div>
<div class="row"><button class="small only-draw" type="button" id="undo">Undo</button><button class="small only-draw" type="button" id="clear">Clear</button><label class="doc only-photo" for="photo">Choose another photo</label><button class="small only-photo" type="button" id="remove">Remove</button></div>
<p id="photo-note" class="hint" role="status"></p>
<div class="preview" id="prev" hidden><div class="cap">How it will look</div><div class="sig"><img id="prev-img" alt="Preview of your signature"></div><div class="line" id="prev-name"></div></div>
</section>

<section id="s3" class="rise" style="--d:330ms">
<h2><b>3</b>Confirm your email</h2>
<div class="row"><button class="small" type="button" id="send">Email me a code</button></div>
<p class="hint" style="margin-top:14px"><span class="pre">We will email a 6 digit code to</span><span class="post">Enter the 6 digit code we sent to</span> <b style="color:var(--ink);font-weight:600">${esc(maskEmail(contract.signer_email))}</b></p>
<p class="hint" id="code-note" role="status"></p>
<div class="reveal" id="entry"><div><div class="otp" id="otp"><input type="text" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="6 digit code" disabled></div></div></div>
</section>

<div class="rise" style="--d:390ms">
<label class="check"><input type="checkbox" id="agree"><span>${esc(CONSENT_TEXT)}</span></label>
<button class="primary" type="button" id="sign">Sign agreement</button>
<p id="msg" role="status"></p>
</div>

<script>
(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $("pad"), ctx = canvas.getContext("2d");
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.clientWidth * ratio; canvas.height = canvas.clientHeight * ratio;
  ctx.scale(ratio, ratio); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#000000"; ctx.fillStyle = "#000000";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Each point is { x, y, w }: w is the ink width there. Strokes are kept so Undo can redraw them.
  // The pen tip is a spring that trails the pointer, so a shaky hand draws smooth lines, and the
  // width thins with speed like a nib. Start of a stroke tapers in.
  const MAX_W = 3.2, MIN_W = 1.1, SPEED_MIN = 1800, TIP_K = 2600, TIP_D = 78, STEP = 1 / 240, MIN_GAP = 0.6, TAPER = 7;
  let strokes = [], photo = null;
  const tip = { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, w: MAX_W, held: false, stroke: null, drawn: 0, raf: 0, last: 0, carry: 0 };
  // Size of the pad in CSS pixels, read once: the pad is hidden in photo mode once a photo is in.
  const CW = canvas.clientWidth, CH = canvas.clientHeight;
  const point = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function segment(a, b) {
    ctx.lineWidth = (a.w + b.w) / 2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  function dot(p) { ctx.beginPath(); ctx.arc(p.x, p.y, p.w * 0.45, 0, Math.PI * 2); ctx.fill(); }
  function drawStroke(s) {
    if (s.length === 1) return dot(s[0]);
    for (let i = 1; i < s.length; i++) segment(s[i - 1], s[i]);
  }
  // Draws only the new part of the stroke being written.
  function flush() {
    const s = tip.stroke;
    if (!s) return;
    if (!tip.drawn) { dot(s[0]); tip.drawn = 1; }
    for (let i = tip.drawn; i < s.length; i++) segment(s[i - 1], s[i]);
    tip.drawn = s.length;
  }
  function redraw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (photo) {
      // Fit the signature inside the pad without stretching it.
      const cw = CW, ch = CH;
      const k = Math.min((cw * 0.92) / photo.width, (ch * 0.86) / photo.height);
      const dw = photo.width * k, dh = photo.height * k;
      ctx.drawImage(photo, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
    } else strokes.forEach(drawStroke); // with a photo, strokes holds only a marker that ink is present
    $("padbox").classList.toggle("inked", strokes.length > 0);
    steps();
    if (!tip.stroke) preview();
  }
  function stepTip() {
    const ax = (tip.tx - tip.x) * TIP_K - tip.vx * TIP_D, ay = (tip.ty - tip.y) * TIP_K - tip.vy * TIP_D;
    tip.vx += ax * STEP; tip.vy += ay * STEP; tip.x += tip.vx * STEP; tip.y += tip.vy * STEP;
    const speed = Math.hypot(tip.vx, tip.vy);
    const goal = MAX_W - (MAX_W - MIN_W) * Math.min(Math.max(speed / SPEED_MIN, 0), 1);
    tip.w += (goal - tip.w) * 0.08;
    const s = tip.stroke;
    if (s) {
      const p = s[s.length - 1];
      if (Math.hypot(tip.x - p.x, tip.y - p.y) >= MIN_GAP) s.push({ x: tip.x, y: tip.y, w: tip.w * (0.35 + 0.65 * Math.min(1, s.length / TAPER)) });
    }
    return speed;
  }
  function tick(now) {
    tip.raf = 0;
    const dt = tip.last ? Math.min((now - tip.last) / 1000, 0.05) : STEP;
    tip.last = now; tip.carry += dt;
    let speed = 0;
    while (tip.carry >= STEP) { speed = stepTip(); tip.carry -= STEP; }
    flush();
    // Lifted and caught up: the stroke is finished.
    if (!tip.held && Math.hypot(tip.tx - tip.x, tip.ty - tip.y) < 0.3 && speed < 5) {
      tip.stroke = null; tip.drawn = 0; tip.last = 0; tip.carry = 0;
      steps(); preview();
      return;
    }
    tip.raf = requestAnimationFrame(tick);
  }
  // Stops a stroke that is still settling, so Undo and Clear act on the ink already there.
  function settleNow() {
    if (tip.raf) cancelAnimationFrame(tip.raf);
    tip.raf = 0; tip.held = false; tip.stroke = null; tip.drawn = 0; tip.last = 0; tip.carry = 0;
  }
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    if (tip.stroke) settleNow();
    const [x, y] = point(e);
    Object.assign(tip, { x, y, tx: x, ty: y, vx: 0, vy: 0, w: MAX_W, held: true, drawn: 0 });
    tip.stroke = [{ x, y, w: MAX_W * 0.35 }];
    strokes.push(tip.stroke);
    $("padbox").classList.add("inked");
    if (!tip.raf) tip.raf = requestAnimationFrame(tick);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!tip.held) return;
    const [x, y] = point(e);
    tip.tx = x; tip.ty = y;
    if (reduce) { tip.x = x; tip.y = y; tip.vx = 0; tip.vy = 0; }
  });
  ["pointerup", "pointercancel"].forEach((t) => canvas.addEventListener(t, () => {
    if (!tip.held) return;
    tip.held = false;
    if (!tip.raf) tip.raf = requestAnimationFrame(tick);
  }));
  $("undo").onclick = () => {
    if (tip.held) return;
    settleNow();
    if (photo) return reset();
    strokes.pop();
    redraw();
  };
  const s3 = $("s2");
  function reset() {
    settleNow();
    strokes = []; photo = null; s3.classList.remove("has-photo"); $("photo-note").textContent = ""; redraw();
  }
  $("clear").onclick = () => { if (!tip.held) reset(); };
  $("remove").onclick = reset;
  document.querySelectorAll(".seg button").forEach((b) => (b.onclick = () => {
    if (s3.dataset.mode === b.dataset.mode) return;
    s3.dataset.mode = b.dataset.mode;
    document.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    reset();
  }));

  // Photo to ink (shared photoToInk): paper, shadows and the table become transparent and the
  // result is cropped to the signature. The server still checks it; this only makes a photo usable.
  // Some compilers wrap nested functions in a __name() helper; the embedded copy needs it defined.
  // Embedded as an expression: minified builds print it as an anonymous function.
  const __name = (f) => f;
  const photoToInk = ${photoToInk.toString()};
  $("photo").onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    readPhoto(file);
  };
  const drop = $("drop");
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); readPhoto(e.dataTransfer.files[0]); });
  function readPhoto(file) {
    if (!file) return;
    if (file.size > 15000000) return ($("photo-note").textContent = "That photo is too large. Use one under 15 MB.");
    $("photo-note").textContent = "Reading photo...";
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(img.src);
      const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
      const work = document.createElement("canvas"); work.width = w; work.height = h;
      const wc = work.getContext("2d", { willReadFrequently: true });
      wc.drawImage(img, 0, 0, w, h);
      const px = wc.getImageData(0, 0, w, h);
      const r = photoToInk(px.data, w, h);
      if (!r.ok) return ($("photo-note").textContent = r.error);
      wc.putImageData(px, 0, 0);
      const c = document.createElement("canvas"); c.width = r.w; c.height = r.h;
      c.getContext("2d").drawImage(work, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
      settleNow();
      photo = c; strokes = [[{ x: 0, y: 0, w: 1 }, { x: 1, y: 1, w: 1 }]];
      s3.classList.add("has-photo");
      $("photo-note").textContent = "✓ Signature added. Check the preview: only your signature should show. If it looks wrong, choose another photo.";
      redraw();
    };
    img.onerror = () => { URL.revokeObjectURL(img.src); $("photo-note").textContent = "That file is not a picture we can read. Use a JPG or PNG."; };
    img.src = URL.createObjectURL(file);
  }

  // The signature as it will sit on the agreement: cropped to the ink, above a line with the typed name.
  function preview() {
    const box = $("prev"), w = canvas.width, h = canvas.height;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    if (strokes.some((s) => s.length > 1)) {
      const d = ctx.getImageData(0, 0, w, h).data;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) { box.hidden = true; return; }
    const m = Math.round(6 * ratio);
    x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
    const c = document.createElement("canvas"); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
    c.getContext("2d").drawImage(canvas, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
    $("prev-img").src = c.toDataURL("image/png");
    $("prev-name").textContent = $("name").value.trim();
    box.hidden = false;
  }
  function steps() {
    const done = [
      $("name").value.trim().length >= 2,
      strokes.some((s) => s.length > 1),
      /^\\d{6}$/.test($("code").value),
    ];
    done.forEach((ok, i) => $("s" + (i + 1)).classList.toggle("done", ok));
    $("progress").style.transform = "scaleX(" + done.filter(Boolean).length / done.length + ")";
  }
  // Code boxes, rebuilt from the "OTP code" motion study with its springs (stiffness, damping):
  // digit drop 520/16, digit fade 400/28, active box 300/26, boxes joining 260/24, colour 220/28.
  const otp = $("otp"), inp = $("code"), N = 6;
  const S = (k, c) => ({ x: 0, v: 0, t: 0, k, c: reduce ? 2 * Math.sqrt(k) : c });
  const step = (sp, dt) => { sp.v += (-sp.k * (sp.x - sp.t) - sp.c * sp.v) * dt; sp.x += sp.v * dt; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const bx = [...Array(N)].map(() => {
    const el = document.createElement("div"); el.className = "bx"; el.setAttribute("aria-hidden", "true");
    const d = document.createElement("i"), car = document.createElement("span"); car.className = "car";
    el.append(d, car); otp.insertBefore(el, inp);
    return { el, d, car, y: S(520, 16), o: S(400, 28), a: S(300, 26) };
  });
  const ok = document.createElement("div"); ok.className = "ok"; ok.setAttribute("aria-hidden", "true");
  // Not "Verified": the code is only checked when the client signs.
  ok.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span>Code ready</span>';
  otp.appendChild(ok);
  const M = S(260, 24), G = S(220, 28);
  let val = "", focused = false, clock = 0, joinAt = 0, raf = 0, last = 0;
  function code() {
    const v = inp.value.replace(/\\D/g, "").slice(0, N);
    inp.value = v;
    bx.forEach((b, i) => {
      const c = v[i] || "";
      if (c && b.d.textContent !== c) { b.d.textContent = c; b.y.x = reduce ? 0 : -14; b.y.v = 0; b.o.x = 0; b.o.t = 1; }
      if (!c) { b.d.textContent = ""; b.o.t = 0; }
    });
    val = v;
    // A full code joins into one pill after a short beat; any edit splits it again.
    if (v.length === N) joinAt = joinAt || clock + 0.25; else { joinAt = 0; M.t = 0; G.t = 0; }
    steps(); wake();
  }
  function frame(dt) {
    clock += dt;
    if (joinAt && clock >= joinAt) M.t = 1;
    if (joinAt && clock >= joinAt + 0.3) G.t = 1;
    const full = val.length === N;
    bx.forEach((b, i) => { b.a.t = focused && !full && i === Math.min(val.length, N - 1) ? 1 : 0; step(b.y, dt); step(b.o, dt); step(b.a, dt); });
    step(M, dt); step(G, dt);
  }
  function render() {
    const W = otp.offsetWidth, gap0 = 8;
    const m = clamp(M.x, 0, 1), gap = gap0 * (1 - m), g = clamp(G.x, 0, 1);
    // Boxes widen as the gaps close, so the joined strip keeps the full width of the form.
    const bw = (W - gap * (N - 1)) / N;
    bx.forEach((b, i) => {
      b.el.style.left = (i * (bw + gap)).toFixed(2) + "px";
      b.el.style.width = (bw + (i < N - 1 && m > 0.99 ? 1 : 0)).toFixed(2) + "px";
      // Inner corners square off as the boxes join; outer corners stay round.
      const r = (12 * (1 - m)).toFixed(2);
      b.el.style.borderRadius = i === 0 ? "12px " + r + "px " + r + "px 12px" : i === N - 1 ? r + "px 12px 12px " + r + "px" : r + "px";
      const a = clamp(b.a.x, 0, 1);
      // Original: active box mixes in fill-3 (ink at 12%), a full code mixes in green; here bronze.
      b.el.style.background = g > 0.01 ? "color-mix(in srgb, var(--accent) " + (g * 12).toFixed(1) + "%, var(--field))" : a > 0.01 ? "color-mix(in srgb, var(--ink) " + (a * 12).toFixed(1) + "%, var(--field))" : "";
      // Edge line: once the boxes join, only the outer edge of the strip keeps it, so no seams show.
      const edge = "color-mix(in srgb, var(--accent) " + (g * 70).toFixed(1) + "%, var(--rule))";
      const sh = ["inset 0 1px 0 " + edge, "inset 0 -1px 0 " + edge];
      if (i === 0 || m < 0.5) sh.push("inset 1px 0 0 " + edge);
      if (i === N - 1 || m < 0.5) sh.push("inset -1px 0 0 " + edge);
      b.el.style.boxShadow = sh.join(",");
      b.d.style.opacity = (clamp(b.o.x, 0, 1) * (1 - g)).toFixed(3);
      b.d.style.transform = "translateY(" + b.y.x.toFixed(2) + "px)";
      b.car.style.opacity = a > 0.5 && !val[i] && (clock * 1.8) % 2 < 1.2 ? 1 : 0;
    });
    ok.style.width = W + "px";
    ok.style.opacity = clamp(G.x * 1.6 - 0.5, 0, 1).toFixed(3);
    ok.style.transform = "translateY(" + ((1 - g) * 8).toFixed(2) + "px)";
  }
  // One loop, four substeps a frame like the original. It sleeps when nothing moves and nothing blinks.
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30); last = now;
    for (let k = 0; k < 4; k++) frame(dt / 4);
    render();
    const moving = [M, G].concat(...bx.map((b) => [b.y, b.o, b.a])).some((sp) => Math.abs(sp.x - sp.t) > 0.001 || Math.abs(sp.v) > 0.001);
    raf = moving || focused || (joinAt && G.t !== 1) ? requestAnimationFrame(loop) : 0;
  }
  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }
  inp.addEventListener("focus", () => { focused = true; wake(); });
  inp.addEventListener("blur", () => { focused = false; wake(); });
  addEventListener("resize", render);
  $("code").addEventListener("input", code);
  $("name").addEventListener("input", () => { steps(); if (!$("prev").hidden) $("prev-name").textContent = $("name").value.trim(); });
  code();

  const say = (text) => ($("msg").textContent = text);
  // Missing-step messages sit inside the step they belong to, not at the page foot.
  const clearFlags = () => document.querySelectorAll(".need").forEach((n) => n.remove());
  const flag = (text, host, before) => {
    let n = host.querySelector(":scope > .need");
    if (!n) { n = document.createElement("p"); n.className = "need"; n.setAttribute("role", "alert"); host.insertBefore(n, before || null); }
    n.textContent = text;
  };
  document.addEventListener("input", clearFlags);
  document.addEventListener("change", clearFlags);
  $("padbox").addEventListener("pointerdown", clearFlags);
  async function post(path, body) {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong");
  }
  $("send").onclick = async () => {
    const btn = $("send"), note = $("code-note"), first = inp.disabled;
    btn.disabled = true; btn.textContent = "Sending..."; note.textContent = "";
    try { await post("${base}/code"); }
    catch (err) { note.textContent = err.message; btn.textContent = first ? "Email me a code" : "Resend code"; btn.disabled = false; return; }
    $("s3").classList.add("sent");
    inp.disabled = false;
    $("entry").classList.add("open");
    note.textContent = first ? "Code sent. It can take a minute to arrive." : "New code sent. Use the latest one.";
    // Keep the boxes in sight above the phone keyboard that the focus brings up.
    const show = () => {
      const vv = window.visualViewport, bottom = vv ? vv.offsetTop + vv.height : innerHeight;
      const gap = $("entry").getBoundingClientRect().bottom + 24 - bottom;
      if (gap > 0) scrollBy({ top: gap, behavior: "smooth" });
    };
    if (window.visualViewport) visualViewport.addEventListener("resize", () => setTimeout(show, 50), { once: true });
    inp.focus({ preventScroll: true });
    setTimeout(show, 600); // after the boxes finish opening
    btn.textContent = "Resend code";
    setTimeout(() => (btn.disabled = false), 60000);
  };
  $("sign").onclick = async () => {
    clearFlags(); say("");
    const missing = (text, el, host, before) => { flag(text, host, before); el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }); if (el.focus) el.focus({ preventScroll: true }); return false; };
    if ($("name").value.trim().length < 2 && !missing("Type your full name", $("name"), $("s1"))) return;
    if (!strokes.some((s) => s.length > 1) && !missing("Add your signature", $("padbox"), $("s2"))) return;
    if (inp.disabled && !missing("Tap Email me a code to get your code", $("send"), $("s3"))) return;
    if (!/^\\d{6}$/.test(inp.value) && !missing("Enter the 6 digit code", inp, $("s3"))) return;
    if (!$("agree").checked && !missing("Tick the box to agree", $("agree"), $("sign").parentElement, $("sign"))) return;
    $("sign").disabled = true; $("sign").classList.add("busy"); say("Signing...");
    try {
      await post("${base}/submit", { name: $("name").value, code: $("code").value.trim(), consent: $("agree").checked, signature: canvas.toDataURL("image/png") });
      $("sign").classList.remove("busy"); $("sign").classList.add("ok"); $("sign").textContent = "✓ Signed"; say("Signed. A copy is on its way to your email.");
      setTimeout(() => location.reload(), 1200);
    } catch (err) { say(err.message); $("sign").classList.remove("busy"); $("sign").disabled = false; }
  };
})();
</script>`);
}
