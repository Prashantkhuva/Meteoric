// The signing page. Plain HTML from a route handler on purpose: no root layout, so no analytics or third-party
// script ever sees the link token. Everything is inline except our own font file, which is
// served from this site (the page sends no referrer, so the font request does not carry the token).
import {
  CONSENT_TEXT,
  isSignable,
  maskEmail,
  SIGNATURE_HELP,
} from "@/lib/contracts/core";
import { loadContract, PRIVATE_HEADERS } from "@/lib/contracts/http";
import { photoToInk } from "@/lib/contracts/photo-ink";
import { CREST_BAND, CREST_TOP } from "@/components/sections/logo-paths";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// The public site's look (src/index.css): white, near-black ink, light large headings, one black panel. The panel
// holds a small copy of the agreement that fills in as the client types and signs. Strokes are exported from a
// transparent canvas, so the server's alpha check and the PDF ink do not depend on any colour here.
const CSS = `
@font-face{font-family:Bricolage;src:url(/fonts/bricolage.woff2) format("woff2");font-weight:200 800;font-display:swap}
*{box-sizing:border-box;min-width:0;margin:0;padding:0}
:root{color-scheme:light;--ink:#111111;--soft:#4A4A4A;--line:#D9D9D9;--mist:#ECECEC;--fog:#F3F3F2;--bad:#B3261E;--ease:cubic-bezier(.22,1,.36,1)}
body{background:#FFFFFF;color:var(--ink);font:17px/1.5 Bricolage,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
button,input{font:inherit;color:inherit}
button{cursor:pointer;background:none;border:0}
:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
h1,h2{font-weight:300;line-height:1.02;text-wrap:balance}
h1{font-size:clamp(38px,4.4vw,64px);letter-spacing:-.04em;overflow-wrap:anywhere}
h1:focus{outline:none}
h2{font-size:28px;letter-spacing:-.03em;display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}
.lead{color:var(--soft);margin:14px 0 20px;max-width:46ch}
.pill{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:52px;padding:0 28px;border-radius:99px;font-weight:500;text-decoration:none;color:var(--ink);background:var(--mist);cursor:pointer;transition:background .25s,transform .25s var(--ease),opacity .2s}
.pill:not(:disabled):hover{background:#E0E0DF}
.pill:not(:disabled):active{transform:scale(.97)}
.pill.k{background:var(--ink);color:#FFFFFF}
.pill.k:not(:disabled):hover{background:#2B2B2B}
.pill:disabled{cursor:default;opacity:.6}
.pill.s{min-height:44px;padding:0 18px;font-size:16px;font-weight:400}
.rise{animation:rise .7s var(--ease) both;animation-delay:var(--d,0s)}
@keyframes rise{from{opacity:0;transform:translateY(16px)}}
.sr{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}
/* Two halves: the agreement on black, the steps on white. On phones the black half is a short top. */
.wrap{display:grid;grid-template-columns:minmax(0,47fr) minmax(0,53fr);min-height:100dvh}
.side{background:#0C0C0C;position:sticky;top:0;height:100dvh;display:flex;align-items:center;justify-content:center;padding:32px;border-radius:0 50% 50% 0/0 50% 50% 0}
.paper{background:#FFFFFF;width:min(400px,76%,54vh);aspect-ratio:1/1.36;padding:32px;display:flex;flex-direction:column;border-radius:3px;animation:pin 1s var(--ease)}
@keyframes pin{from{opacity:0;transform:translateY(40px) rotate(-2deg)}}
.paper svg{width:34px;flex:none;fill:var(--ink)}
.paper h3{font-weight:400;font-size:22px;letter-spacing:-.03em;line-height:1.1;margin:18px 0 16px;flex:none;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.ln{flex:1;min-height:0;width:92%;background:repeating-linear-gradient(#E4E4E4 0 2px,transparent 2px 13px)}
.sigs{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:20px;font-size:13px;line-height:1.35;flex:none}
.sl{height:58px;border-bottom:1px solid var(--ink);display:flex;align-items:flex-end;justify-content:center;color:#6B6B6B;padding-bottom:4px}
.sl:not(:has(img)){justify-content:flex-start}
.sl img{max-width:96%;max-height:56px;margin-bottom:-6px;animation:ink .6s var(--ease)}
@keyframes ink{from{opacity:0;transform:scale(1.15)}}
.sigs b{display:block;font-weight:500;padding-top:6px;min-height:24px;overflow-wrap:anywhere}
.sigs small{font-size:13px;color:#666666}
.form{padding:7vh clamp(20px,6vw,88px) 64px;max-width:760px}
section{padding-top:34px;margin-top:34px;border-top:1px solid var(--line)}
/* A finished step gets a tick beside its heading */
h2 b{flex:none;width:28px;height:28px;border-radius:50%;background:var(--ink);display:grid;place-items:center;transform:scale(0);transition:transform .45s var(--ease)}
h2 b svg{width:15px;fill:none;stroke:#FFFFFF;stroke-width:2.4}
.done>h2 b{transform:none}
.field{display:block;border-bottom:1px solid var(--line);padding-top:10px;transition:border-color .2s}
.field:focus-within{border-color:var(--ink)}
.field>span{display:block;font-size:15px;color:var(--soft)}
.field input{display:block;width:100%;border:0;outline:0;background:none;padding:6px 0 12px;font-size:21px;letter-spacing:-.01em}
.need{color:var(--bad);font-size:16px;padding-top:10px}
.note{color:var(--soft);font-size:16px}
.note:not(:empty){padding-top:10px}
/* Signature: photo first, drawing as the other choice. One pad serves both, so the export is the same. */
.seg{display:inline-flex;background:var(--mist);border-radius:99px;padding:4px;margin-bottom:14px}
.seg button{min-height:44px;padding:0 20px;border-radius:99px;transition:background .25s}
.seg [aria-pressed=true]{background:#FFFFFF}
.pad{position:relative;height:220px;border:1px solid var(--line);border-radius:16px;overflow:hidden;transition:border-color .2s}
.pad canvas{width:100%;height:100%;display:block;touch-action:none;cursor:crosshair}
.pad>span{position:absolute;left:28px;right:28px;bottom:24px;border-top:1px solid var(--line);color:#6B6B6B;font-size:15px;padding-top:6px;pointer-events:none;transition:opacity .3s}
.pad.inked>span{opacity:.4}
.drop{position:absolute;inset:0;background:var(--fog);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;padding:16px;cursor:pointer;transition:background .2s}
.drop.over{background:var(--mist)}
.drop>span:first-child{max-width:34ch;font-size:16px;color:var(--soft)}
.tools{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
#s2:has(#photo:focus-visible) .pad{outline:2px solid var(--ink);outline-offset:3px}
#s2[data-mode=photo]:not(.has-photo) .tools,#s2[data-mode=draw] .drop,#s2.has-photo .drop,#s2[data-mode=photo] .pad>span,#s2[data-mode=draw] .only-photo,#s2[data-mode=photo] .only-draw{display:none}
#s2[data-mode=photo] canvas{pointer-events:none}
/* One-time code: six places drawn under one real input, so paste and autofill still work */
.otp{position:relative;display:grid;grid-template-columns:repeat(6,1fr);gap:8px;max-width:440px;margin-top:16px;animation:rise .5s var(--ease)}
.otp[hidden]{display:none}
.otp input{position:absolute;inset:0;width:100%;height:100%;opacity:0;border:0;font-size:16px;cursor:text}
.otp span{height:66px;border-bottom:1.5px solid #8C8C8C;display:grid;place-items:center;font-size:40px;font-weight:300;font-variant-numeric:tabular-nums;transition:border-color .2s}
.otp span:not(:empty){border-color:var(--ink)}
.otp span i{font-style:normal;animation:rise .35s var(--ease)}
.otp:focus-within span.a{border-color:var(--ink);background:linear-gradient(transparent 50%,var(--mist))}
.check{display:flex;gap:14px;align-items:flex-start;cursor:pointer;font-size:16px}
.check input{width:26px;height:26px;flex:none;accent-color:#111111}
.go{width:100%;margin-top:22px;min-height:62px;font-size:19px}
.go.busy::before{content:"";width:17px;height:17px;border:2px solid rgba(255,255,255,.35);border-top-color:#FFFFFF;border-radius:50%;animation:spin .7s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
/* End screens: the crest draws itself, then fills */
.end{min-height:100dvh;display:flex;flex-direction:column;justify-content:center}
.solo{min-height:100dvh;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;padding:28px;max-width:640px;margin:0 auto}
.seal{width:84px;margin-bottom:30px;flex:none;fill:var(--ink);stroke:var(--ink);stroke-width:5;stroke-dasharray:1;animation:draw 1.3s var(--ease),fill 1.5s}
@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes fill{0%,65%{fill:transparent}}
.next{list-style:none;margin:6px 0 30px;max-width:480px}
.next li{display:flex;justify-content:space-between;gap:16px;border-top:1px solid var(--line);padding:13px 0}
.next li span:last-child{color:var(--soft);text-align:right}
@media (max-width:860px){
.wrap{grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr}
.side{position:relative;height:230px;border-radius:0 0 50% 50%/0 0 44px 44px;overflow:hidden;padding:0}
.paper{position:absolute;bottom:34px;width:min(330px,84%);aspect-ratio:auto;height:400px;padding:24px}
.form{padding-top:34px;width:100%;margin:0 auto}
.end{min-height:0;justify-content:flex-start}
section{margin-top:28px;padding-top:28px}
}
#s2{border-top:0;padding-top:0}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation-duration:.01ms!important;animation-delay:0s!important}}
`;

const CREST = [CREST_TOP, CREST_BAND]
  .map((d) => `<path pathLength="1" d="${d}"/>`)
  .join("");
const SEAL = `<svg class="seal" viewBox="18 30 220 188" aria-hidden="true">${CREST}</svg>`;
const TICK = `<b aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3 8.5l3.3 3.3L13 4.8"/></svg></b>`;

/** The black half. It only repeats what the steps hold, so screen readers skip it. */
const paper = (title: string, name: string, client: string, us: string) =>
  `<div class="side" aria-hidden="true"><div class="paper"><svg viewBox="24 46 208 164">${CREST}</svg><h3>${esc(title)}</h3><div class="ln"></div><div class="sigs"><div><div class="sl" id="sl">${client}</div><b id="pn">${esc(name)}</b><small>Client</small></div><div><div class="sl">${us}</div><b></b><small>Meteoric</small></div></div></div></div>`;

// UTC, like the times printed in the signed PDF.
const day = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : "";

function page(body: string, status = 200) {
  const html = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light"><meta name="theme-color" content="#0C0C0C">
<link rel="preload" href="/fonts/bricolage.woff2" as="font" type="font/woff2" crossorigin>
<title>Sign agreement · Meteoric</title>
<style>${CSS}</style></head><body>${body}</body></html>`;
  return new Response(html, {
    status,
    headers: { ...PRIVATE_HEADERS, "Content-Type": "text/html; charset=utf-8" },
  });
}

const notice = (title: string, text: string, status = 200) =>
  page(
    `<main class="solo">${SEAL}<h1 class="rise">${esc(title)}</h1><p class="lead rise" style="--d:.1s">${esc(text)}</p><p class="rise" style="--d:.18s"><a class="pill k" href="mailto:contact@withmeteoric.com">Email contact@withmeteoric.com</a></p></main>`,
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
      "We can't find this link",
      "Check that you opened the whole link from your email, or ask us for a new one.",
      404,
    );
  const { contract } = found;
  const base = `/sign/${token}`;
  const { title } = contract;
  const name = contract.signer_name || "";

  if (contract.status === "signed" || contract.status === "completed") {
    const done = contract.status === "completed";
    const first = name.trim().split(/\s+/)[0];
    const heading = done
      ? "Signed by both of us"
      : first
        ? `Signed.<br>Thank you, ${esc(first)}.`
        : "Signed. Thank you.";
    return page(`<div class="wrap">${paper(title, name, "Signed", done ? "Signed" : "")}<main class="form end">${SEAL}
<h1 class="rise" tabindex="-1">${heading}</h1>
<p class="lead rise" style="--d:.1s">${done ? "The agreement is complete. We emailed you the finished copy." : "We emailed you your signed copy. When Meteoric has signed too, we email you the finished one."}</p>
<ul class="next rise" style="--d:.18s"><li><span>Your signature</span><span>Signed ${day(contract.signed_at)}</span></li><li><span>Meteoric's signature</span><span>${done ? `Signed ${day(contract.countersigned_at)}` : "Waiting"}</span></li></ul>
<p class="rise" style="--d:.24s"><a class="pill k" href="${base}/document" target="_blank" rel="noopener">${done ? "Open the finished copy" : "Open your signed copy"}</a></p></main></div>`);
  }
  if (!isSignable(contract)) {
    return notice(
      "This link has ended",
      "The agreement was replaced, cancelled or ran out of time. Ask us and we send a new link.",
    );
  }

  const email = esc(maskEmail(contract.signer_email));
  return page(`<div class="wrap">${paper(title, name, "Sign here", "")}<main class="form">
<h1 class="rise">${esc(title)}</h1>
<p class="lead rise" style="--d:.07s">Sent to ${email}. Three short steps, about two minutes.</p>
<p class="rise" style="--d:.12s"><a class="pill" href="${base}/document" target="_blank" rel="noopener">Read the agreement (PDF)</a></p>

<section id="s1" class="rise" style="--d:.18s">
<h2>Your full name${TICK}</h2>
<label class="field"><span>As it should appear on the agreement</span><input type="text" id="name" autocomplete="name" value="${esc(name)}"></label>
</section>

<section id="s2" class="rise" style="--d:.24s" data-mode="photo">
<h2 id="pad-label">Your signature${TICK}</h2>
<div class="seg" role="group" aria-label="How to add your signature"><button type="button" data-mode="photo" aria-pressed="true">Upload a photo</button><button type="button" data-mode="draw" aria-pressed="false">Draw it</button></div>
<p class="note only-draw" style="padding:0 0 12px">${esc(SIGNATURE_HELP)}</p>
<input type="file" id="photo" class="sr" accept="image/*" aria-label="Choose a photo of your signature">
<div class="pad" id="padbox"><canvas id="pad" aria-labelledby="pad-label"></canvas><span>Sign above the line</span>
<label class="drop" id="drop" for="photo"><span>Sign on white paper with a dark pen, then take a clear photo in good light.</span><span class="pill k">Choose photo</span></label></div>
<div class="tools"><button class="pill s only-draw" type="button" id="undo">Undo</button><button class="pill s only-draw" type="button" id="clear">Clear</button><label class="pill s only-photo" for="photo">Choose another photo</label><button class="pill s only-photo" type="button" id="remove">Remove</button></div>
<p id="photo-note" class="note" role="status"></p>
</section>

<section id="s3" class="rise" style="--d:.3s">
<h2>Confirm your email${TICK}</h2>
<p class="note" id="code-note" role="status" style="padding:0 0 14px">We email a 6 digit code to ${email}.</p>
<button class="pill" type="button" id="send">Email me a code</button>
<div class="otp" id="otp" hidden>${'<span aria-hidden="true"></span>'.repeat(6)}<input type="text" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="6 digit code" disabled></div>
</section>

<section id="s4" class="rise" style="--d:.36s">
<label class="check"><input type="checkbox" id="agree"><span>${esc(CONSENT_TEXT)}</span></label>
<button class="pill k go" type="button" id="sign">Sign agreement</button>
</section>
</main></div>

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
  // Size of the pad in CSS pixels, read once. If the window changes width later, point() still lands on the ink.
  const CW = canvas.clientWidth, CH = canvas.clientHeight;
  const point = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * CW / r.width, (e.clientY - r.top) * CH / r.height]; };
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
    if (!tip.stroke) land();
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
      steps(); land();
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
    $("photo-note").textContent = "Reading the photo";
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
      $("photo-note").textContent = "Signature added. Only your signature should show. If it looks wrong, choose another photo.";
      redraw();
    };
    img.onerror = () => { URL.revokeObjectURL(img.src); $("photo-note").textContent = "That file is not a picture we can read. Use a JPG or PNG."; };
    img.src = URL.createObjectURL(file);
  }

  // The signature as it will sit on the agreement: cropped to the ink and placed on the paper.
  function land() {
    const box = $("sl"), w = canvas.width, h = canvas.height;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    if (strokes.some((s) => s.length > 1)) {
      const d = ctx.getImageData(0, 0, w, h).data;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) { box.textContent = "Sign here"; return; }
    const m = Math.round(6 * ratio);
    x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
    const c = document.createElement("canvas"); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
    c.getContext("2d").drawImage(canvas, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
    const img = new Image(); img.alt = ""; img.src = c.toDataURL("image/png");
    box.replaceChildren(img);
  }
  function steps() {
    const done = [
      $("name").value.trim().length >= 2,
      strokes.some((s) => s.length > 1),
      /^\\d{6}$/.test($("code").value),
    ];
    done.forEach((ok, i) => $("s" + (i + 1)).classList.toggle("done", ok));
  }
  // Code places: each digit drops in, and the next place to fill is marked.
  const inp = $("code"), places = document.querySelectorAll("#otp span");
  function code() {
    const v = (inp.value = inp.value.replace(/\\D/g, "").slice(0, 6));
    places.forEach((el, i) => {
      const c = v[i] || "";
      if (el.textContent !== c) { const d = document.createElement("i"); d.textContent = c; el.replaceChildren(...(c ? [d] : [])); }
      el.classList.toggle("a", i === v.length);
    });
    steps();
  }
  $("code").addEventListener("input", code);
  $("name").addEventListener("input", () => { steps(); $("pn").textContent = $("name").value.trim(); });
  code();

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
    const btn = $("send"), note = $("code-note"), first = inp.disabled, label = btn.textContent;
    clearFlags(); btn.disabled = true; btn.textContent = "Sending";
    try { await post("${base}/code"); }
    catch (err) { flag(err.message, $("s3")); btn.textContent = label; btn.disabled = false; return; }
    inp.disabled = false;
    $("otp").hidden = false;
    note.textContent = (first ? "Enter the 6 digit code we sent to " : "We sent a new code. Use the latest one, sent to ") + ${JSON.stringify(maskEmail(contract.signer_email)).replace(/</g, "\\u003c")} + ". It can take a minute to arrive.";
    // Keep the places in sight above the phone keyboard that the focus brings up.
    const show = () => {
      const vv = window.visualViewport, bottom = vv ? vv.offsetTop + vv.height : innerHeight;
      const gap = $("otp").getBoundingClientRect().bottom + 24 - bottom;
      if (gap > 0) scrollBy({ top: gap, behavior: reduce ? "auto" : "smooth" });
    };
    if (window.visualViewport) visualViewport.addEventListener("resize", () => setTimeout(show, 50), { once: true });
    inp.focus({ preventScroll: true });
    setTimeout(show, 600); // after the places finish opening
    btn.textContent = "Send a new code";
    setTimeout(() => (btn.disabled = false), 60000);
  };
  $("sign").onclick = async () => {
    clearFlags();
    const missing = (text, el, host, before) => { flag(text, host, before); el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }); if (el.focus) el.focus({ preventScroll: true }); return false; };
    if ($("name").value.trim().length < 2 && !missing("Type your full name", $("name"), $("s1"))) return;
    if (!strokes.some((s) => s.length > 1) && !missing("Add your signature", $("padbox"), $("s2"))) return;
    if (inp.disabled && !missing("Press Email me a code first", $("send"), $("s3"))) return;
    if (!/^\\d{6}$/.test(inp.value) && !missing("Enter the 6 digit code", inp, $("s3"))) return;
    if (!$("agree").checked && !missing("Tick the box to agree", $("agree"), $("s4"), $("sign"))) return;
    $("sign").disabled = true; $("sign").classList.add("busy"); $("sign").textContent = "Signing";
    try {
      await post("${base}/submit", { name: $("name").value, code: $("code").value.trim(), consent: $("agree").checked, signature: canvas.toDataURL("image/png") });
    } catch (err) { flag(err.message, $("s4")); $("sign").classList.remove("busy"); $("sign").textContent = "Sign agreement"; $("sign").disabled = false; return; }
    // Swap in the thank-you screen and keep the agreement, so the client sees their signature on it.
    try {
      const next = new DOMParser().parseFromString(await (await fetch("${base}")).text(), "text/html").querySelector("main.end");
      document.querySelector("main").replaceWith(next);
      scrollTo(0, 0);
      next.querySelector("h1").focus({ preventScroll: true });
    } catch { location.reload(); }
  };
})();
</script>`);
}
