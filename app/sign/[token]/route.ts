// The signing page. Plain HTML from a route handler on purpose: no root layout, so no analytics or third-party
// script ever sees the link token.
import {
  CONSENT_TEXT,
  isSignable,
  maskEmail,
  SIGNATURE_HELP,
} from "@/lib/contracts/core";
import { loadContract, PRIVATE_HEADERS } from "@/lib/contracts/http";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(body: string, status = 200) {
  const html = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex, nofollow">
<title>Sign agreement · Meteoric</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{background:#f3f3f1;color:#0f0f0f;font:15px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:24px 14px}
main{max-width:560px;margin:0 auto;background:#e3e0d9;padding:28px 22px;box-shadow:0 20px 44px rgba(0,0,0,.12)}
h1{font-size:22px;line-height:1.3}
h2{font-size:12px;text-transform:uppercase;margin:28px 0 8px}
a.doc,button{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 20px;border:1px solid #0f0f0f;border-radius:6px;font:600 14px system-ui,sans-serif;cursor:pointer;text-decoration:none;color:#0f0f0f;background:transparent}
button.primary{background:#0f0f0f;color:#fff;width:100%;margin-top:22px}
button.small{min-height:38px;font-size:13px}
button:disabled{opacity:.45;cursor:default}
input[type=text]{width:100%;min-height:46px;padding:0 12px;border:1px solid #999793;border-radius:6px;background:#fff;font-size:16px}
canvas{width:100%;height:180px;background:#fff;border:1px solid #999793;border-radius:6px;touch-action:none;display:block}
label.check{display:flex;gap:10px;align-items:flex-start;margin-top:22px;font-size:14px}
label.check input{width:20px;height:20px;margin-top:2px;flex:none}
.row{display:flex;gap:10px;align-items:center;margin-top:8px}
#msg{margin-top:14px;font-weight:600;min-height:24px}
:focus-visible{outline:3px solid #2b59ff;outline-offset:2px}
/* Step progress */
.bar{position:sticky;top:0;z-index:2;height:4px;margin-top:16px;background:#c9c6bf}
.bar i{display:block;height:100%;background:#0f0f0f;transform-origin:left;transform:scaleX(0);transition:transform .45s cubic-bezier(.34,1.56,.64,1)}
h2{display:flex;align-items:center;gap:8px}
h2 b{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;border:1px solid #0f0f0f;font-size:11px;transition:background .25s,color .25s,transform .35s cubic-bezier(.34,1.56,.64,1)}
section.done h2 b{background:#0f0f0f;color:#fff;transform:scale(1.12)}
/* Signature pad */
.pad{position:relative}
.pad span{position:absolute;left:18px;right:18px;bottom:44px;border-bottom:1px dashed #999793;padding-bottom:4px;color:#77746e;font-size:13px;pointer-events:none;transition:opacity .25s}
.pad.inked span{opacity:0}
/* One-time code: six boxes drawn over one real input, so paste and autofill still work */
.otp{position:relative;display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-top:10px;max-width:340px;transition:gap .42s cubic-bezier(.34,1.56,.64,1)}
.otp input{position:absolute;inset:0;width:100%;opacity:0;font-size:16px}
.otp i{display:grid;place-items:center;height:52px;border:1px solid #999793;border-radius:6px;background:#fff;font:700 22px system-ui;font-style:normal;transition:border-color .15s,background-color .4s,border-radius .42s cubic-bezier(.34,1.56,.64,1),transform .2s cubic-bezier(.34,1.56,.64,1)}
.otp i.filled{border-color:#0f0f0f;transform:translateY(-2px)}
.otp i.next{border-color:#2b59ff;box-shadow:0 0 0 3px rgba(43,89,255,.18)}
.otp i.next:empty::after{content:"";width:2px;height:22px;background:#0f0f0f;animation:caret 1.1s steps(1) infinite}
@keyframes caret{50%{opacity:0}}
/* All six in: the gaps close and the boxes run together into one green bar */
.otp.full{gap:0}
.otp.full i{background:#146c2e;border-color:#146c2e;color:#fff;border-radius:0}
.otp.full i:first-child{border-radius:6px 0 0 6px}
.otp.full i:last-child{border-radius:0 6px 6px 0}
/* Button: loading, then a tick */
button.primary{gap:10px;transition:transform .15s,background .25s}
button.primary:active{transform:scale(.98)}
button.primary.busy::before{content:"";width:16px;height:16px;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:spin .7s linear infinite}
button.primary.ok{background:#146c2e;border-color:#146c2e;opacity:1}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){*,*::before{transition:none!important;animation-duration:2s!important}}
</style></head><body><main>${body}</main></body></html>`;
  return new Response(html, {
    status,
    headers: { ...PRIVATE_HEADERS, "Content-Type": "text/html; charset=utf-8" },
  });
}

const notice = (title: string, text: string, extra = "", status = 200) =>
  page(
    `<h1>${esc(title)}</h1><p style="margin-top:12px">${esc(text)}</p>${extra}`,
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
    return notice(
      "Already signed",
      "This agreement is signed. A copy was emailed to you.",
      `<p style="margin-top:20px"><a class="doc" href="${base}/document" target="_blank" rel="noopener">Open signed copy</a></p>`,
    );
  }
  if (!isSignable(contract)) {
    return notice(
      "Link no longer active",
      "This version was replaced, cancelled or expired. Ask Meteoric for a new link.",
    );
  }

  return page(`<h1>${esc(contract.title)}</h1>
<p style="margin-top:8px">Sent to ${esc(maskEmail(contract.signer_email))}</p>

<div class="bar" aria-hidden="true"><i id="progress"></i></div>

<section id="s1">
<h2><b>1</b>Read the agreement</h2>
<a class="doc" id="open" href="${base}/document" target="_blank" rel="noopener">Open agreement (PDF)</a>
</section>

<section id="s2">
<h2><b>2</b>Your full name</h2>
<input type="text" id="name" autocomplete="name" aria-label="Your full name" value="${esc(contract.signer_name || "")}">
</section>

<section id="s3">
<h2 id="pad-label"><b>3</b>Draw your signature</h2>
<p style="margin-bottom:8px;font-size:14px">${esc(SIGNATURE_HELP)}</p>
<div class="pad" id="padbox"><canvas id="pad" aria-labelledby="pad-label"></canvas><span>Sign here</span></div>
<div class="row"><button class="small" type="button" id="undo">Undo</button><button class="small" type="button" id="clear">Clear</button></div>
<p style="margin-top:12px;font-size:14px">Or photograph your signature on white paper:</p>
<div class="row"><label class="doc small" style="cursor:pointer;min-height:38px;font-size:13px"><input type="file" id="photo" accept="image/*" style="display:none">Choose photo</label></div>
<p id="photo-note" style="font-size:13px;margin-top:6px"></p>
</section>

<section id="s4">
<h2><b>4</b>Confirm your email</h2>
<div class="row"><button class="small" type="button" id="send">Email me a code</button></div>
<div class="otp" id="otp"><input type="text" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="6 digit code"><i></i><i></i><i></i><i></i><i></i><i></i></div>
</section>

<label class="check"><input type="checkbox" id="agree"><span>${esc(CONSENT_TEXT)}</span></label>
<button class="primary" type="button" id="sign">Sign agreement</button>
<p id="msg" role="status"></p>

<script>
(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $("pad"), ctx = canvas.getContext("2d");
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.clientWidth * ratio; canvas.height = canvas.clientHeight * ratio;
  ctx.scale(ratio, ratio); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#0f0f0f"; ctx.fillStyle = "#0f0f0f";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Each point is { x, y, w }: w is the ink width there. Strokes are kept so Undo can redraw them.
  // The pen tip is a spring that trails the pointer, so a shaky hand draws smooth lines, and the
  // width thins with speed like a nib. Start of a stroke tapers in.
  const MAX_W = 3.2, MIN_W = 1.1, SPEED_MIN = 1800, TIP_K = 2600, TIP_D = 78, STEP = 1 / 240, MIN_GAP = 0.6, TAPER = 7;
  let strokes = [], photo = null;
  const tip = { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, w: MAX_W, held: false, stroke: null, drawn: 0, raf: 0, last: 0, carry: 0 };
  const opened = { value: ${contract.status === "viewed" ? "true" : "false"} };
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
    if (photo) ctx.drawImage(photo, 0, 0, canvas.clientWidth, canvas.clientHeight);
    strokes.forEach(drawStroke);
    $("padbox").classList.toggle("inked", strokes.length > 0);
    steps();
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
      steps();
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
    if (photo) { photo = null; $("photo-note").textContent = ""; } else strokes.pop();
    redraw();
  };
  $("clear").onclick = () => {
    if (tip.held) return;
    settleNow();
    strokes = []; photo = null; $("photo-note").textContent = ""; redraw();
  };

  // Photo to ink: a pixel is ink when it is dark. Paper, shadows and the table become transparent.
  // The server still checks the result, so this step only makes the photo readable, it does not decide.
  $("photo").onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 8_000_000) return ($("photo-note").textContent = "That photo is too large. Use one under 8 MB.");
    const img = new Image();
    img.onload = () => {
      const w = Math.min(img.naturalWidth, 900), h = Math.round(img.naturalHeight * (w / img.naturalWidth));
      const work = document.createElement("canvas"); work.width = w; work.height = h;
      const wc = work.getContext("2d", { willReadFrequently: true });
      wc.drawImage(img, 0, 0, w, h);
      const px = wc.getImageData(0, 0, w, h), d = px.data;
      let ink = 0;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const isInk = lum < 115;
        d[i] = 15; d[i + 1] = 15; d[i + 2] = 15; d[i + 3] = isInk ? 255 : 0;
        if (isInk) ink++;
      }
      const share = ink / (w * h);
      if (share < 0.0005 || share > 0.35) {
        $("photo-note").textContent = share > 0.35 ? "The photo is too dark or busy. Try better light on plain white paper." : "No clear ink found. Sign with a dark pen on white paper.";
        return;
      }
      wc.putImageData(px, 0, 0);
      const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(work, 0, 0);
      photo = c; strokes = [[{ x: 0, y: 0, w: 1 }, { x: 1, y: 1, w: 1 }]];
      $("photo-note").textContent = "Photo read. Check the preview above, then sign.";
      redraw();
    };
    img.onerror = () => ($("photo-note").textContent = "That file is not a picture we can read.");
    img.src = URL.createObjectURL(file);
  };

  function steps() {
    const done = [
      opened.value,
      $("name").value.trim().length >= 2,
      strokes.some((s) => s.length > 1),
      /^\\d{6}$/.test($("code").value),
    ];
    done.forEach((ok, i) => $("s" + (i + 1)).classList.toggle("done", ok));
    $("progress").style.transform = "scaleX(" + done.filter(Boolean).length / done.length + ")";
  }
  const boxes = [...document.querySelectorAll(".otp i")], otp = $("otp");
  // A new digit drops in and overshoots a little, then settles.
  function pop(box) {
    if (!reduce && box.animate) box.animate([{ transform: "translateY(-12px) scale(1.15)", opacity: 0.3 }, { transform: "translateY(0) scale(1)", opacity: 1 }], { duration: 460, easing: "cubic-bezier(.34,1.56,.64,1)" });
  }
  function code() {
    $("code").value = $("code").value.replace(/\\D/g, "").slice(0, 6);
    const v = $("code").value;
    boxes.forEach((box, i) => {
      const before = box.textContent;
      box.textContent = v[i] || "";
      box.classList.toggle("filled", !!v[i]);
      box.classList.toggle("next", i === Math.min(v.length, 5));
      if (v[i] && before !== v[i]) pop(box);
    });
    otp.classList.toggle("full", v.length === 6);
    steps();
  }
  $("code").addEventListener("input", code);
  $("name").addEventListener("input", steps);
  $("open").addEventListener("click", () => { opened.value = true; steps(); });
  code();

  const say = (text) => ($("msg").textContent = text);
  async function post(path, body) {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong");
  }
  $("send").onclick = async () => {
    $("send").disabled = true; say("Sending code...");
    try { await post("${base}/code"); say("Code sent. Check your email."); }
    catch (err) { say(err.message); }
    setTimeout(() => ($("send").disabled = false), 60000);
  };
  $("sign").onclick = async () => {
    if (!strokes.length) return say("Draw your signature");
    $("sign").disabled = true; $("sign").classList.add("busy"); say("Signing...");
    try {
      await post("${base}/submit", { name: $("name").value, code: $("code").value.trim(), consent: $("agree").checked, signature: canvas.toDataURL("image/png") });
      $("sign").classList.replace("busy", "ok"); $("sign").textContent = "\u2713 Signed"; say("Signed. A copy is on its way to your email.");
      setTimeout(() => location.reload(), 1200);
    } catch (err) { say(err.message); $("sign").classList.remove("busy"); $("sign").disabled = false; }
  };
})();
</script>`);
}
