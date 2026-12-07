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

<h2>1. Read the agreement</h2>
<a class="doc" id="open" href="${base}/document" target="_blank" rel="noopener">Open agreement (PDF)</a>

<h2>2. Your full name</h2>
<input type="text" id="name" autocomplete="name" aria-label="Your full name" value="${esc(contract.signer_name || "")}">

<h2 id="pad-label">3. Draw your signature</h2>
<p style="margin-bottom:8px;font-size:14px">${esc(SIGNATURE_HELP)}</p>
<canvas id="pad" aria-labelledby="pad-label"></canvas>
<div class="row"><button class="small" type="button" id="clear">Clear</button></div>

<h2>4. Confirm your email</h2>
<div class="row"><button class="small" type="button" id="send">Email me a code</button></div>
<div class="row"><input type="text" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="6 digit code" placeholder="6 digit code"></div>

<label class="check"><input type="checkbox" id="agree"><span>${esc(CONSENT_TEXT)}</span></label>
<button class="primary" type="button" id="sign">Sign agreement</button>
<p id="msg" role="status"></p>

<script>
(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $("pad"), ctx = canvas.getContext("2d");
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.clientWidth * ratio; canvas.height = canvas.clientHeight * ratio;
  ctx.scale(ratio, ratio); ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#0f0f0f";
  let drawing = false, drawn = false;
  const point = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener("pointerdown", (e) => { drawing = true; canvas.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...point(e)); });
  canvas.addEventListener("pointermove", (e) => { if (!drawing) return; ctx.lineTo(...point(e)); ctx.stroke(); drawn = true; });
  ["pointerup", "pointercancel"].forEach((t) => canvas.addEventListener(t, () => (drawing = false)));
  $("clear").onclick = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; };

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
    if (!drawn) return say("Draw your signature");
    $("sign").disabled = true; say("Signing...");
    try {
      await post("${base}/submit", { name: $("name").value, code: $("code").value.trim(), consent: $("agree").checked, signature: canvas.toDataURL("image/png") });
      location.reload();
    } catch (err) { say(err.message); $("sign").disabled = false; }
  };
})();
</script>`);
}
