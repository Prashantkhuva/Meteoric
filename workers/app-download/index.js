// The crest, same paths as src/components/sections/logo-paths.ts.
const CREST =
  '<path d="M24 150A104 104 0 0 1 232 150A150 150 0 0 0 24 150Z"/><path d="M24 210V170A146 146 0 0 1 232 170V210A146 146 0 0 0 24 210Z"/>';

const CSS = `
@font-face{font-family:Bricolage;src:url(https://withmeteoric.com/fonts/bricolage.woff2) format("woff2");font-weight:200 800;font-display:swap}
*{box-sizing:border-box;min-width:0;margin:0;padding:0}
:root{color-scheme:light;--ink:#111111;--soft:#4A4A4A;--line:#D9D9D9;--ease:cubic-bezier(.22,1,.36,1)}
body{background:#FFFFFF;color:var(--ink);font:17px/1.5 Bricolage,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}
:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.wrap{display:grid;grid-template-columns:minmax(0,47fr) minmax(0,53fr);min-height:100dvh}
.side{background:#0C0C0C;position:sticky;top:0;height:100dvh;display:grid;place-items:center;overflow:hidden;border-radius:0 50% 50% 0/0 50% 50% 0}
main{display:flex;flex-direction:column;justify-content:center;padding:56px clamp(24px,6vw,88px);max-width:720px}
.logo{width:56px;fill:var(--ink);margin-bottom:28px}
h1{font-size:clamp(42px,4.8vw,72px);font-weight:300;letter-spacing:-.045em;line-height:1;text-wrap:balance}
.lead{color:var(--soft);font-size:19px;margin:18px 0 28px;max-width:34ch}
.get{align-self:flex-start;display:inline-flex;align-items:center;justify-content:center;gap:12px;min-height:62px;padding:0 34px;border-radius:99px;background:var(--ink);color:#FFFFFF;font-size:19px;font-weight:500;text-decoration:none;transition:background .25s,transform .25s var(--ease)}
.get:hover{background:#2B2B2B}
.get:active{transform:scale(.97)}
.get svg{width:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.get svg g{transition:transform .35s var(--ease)}
.get:hover svg g{transform:translateY(2px)}
.ver{color:var(--soft);font-size:16px;margin-top:14px}
.desk{color:var(--soft);font-size:16px}
ol{list-style:none;margin-top:38px;max-width:520px;counter-reset:n}
li{display:grid;grid-template-columns:34px 1fr;border-top:1px solid var(--line);padding:13px 0;counter-increment:n}
li::before{content:counter(n);font-size:22px;font-weight:300;line-height:1.15}
.new{border-top:1px solid var(--line);padding-top:13px;max-width:520px;color:var(--soft);overflow-wrap:anywhere}
.new b{display:block;color:var(--ink);font-weight:500}
.rise{animation:rise .7s var(--ease) both;animation-delay:var(--d,0s)}
@keyframes rise{from{opacity:0;transform:translateY(16px)}}
/* The app's home screen, drawn in units of --u so the whole phone scales as one. */
.ph{--u:min(1.24vh,.98vw,11px);width:calc(var(--u)*32);height:calc(var(--u)*66);font-size:calc(var(--u)*1.35);line-height:1.3;background:#0C0C0C;color:#FFFFFF;border:1px solid #4A4A4A;border-radius:calc(var(--u)*4);padding:calc(var(--u)*2.2) calc(var(--u)*1.8);position:relative;overflow:hidden;animation:up 1.1s var(--ease) both}
@keyframes up{from{opacity:0;transform:translateY(60px)}}
.ph small{font-size:1em;color:#A3A3A3;display:block}
.top{display:flex;align-items:center;gap:.8em}
.top i{width:2.9em;height:2.9em;border-radius:50%;background:#FFFFFF;display:grid;place-items:center;flex:none}
.top svg{width:1.7em;fill:#0C0C0C}
.arc{position:relative;margin-top:1.3em}
.arc svg{display:block;width:100%;fill:none;stroke-width:13}
.arc .on{stroke-dasharray:1;animation:draw 1.5s .35s var(--ease) both}
@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:.32}}
.arc div{position:absolute;inset:auto 0 0;text-align:center}
.arc strong{display:block;font-size:2.9em;font-weight:300;letter-spacing:-.03em;line-height:1.1}
.seg{display:grid;grid-template-columns:1fr 1fr;background:#1A1A1A;border-radius:9em;padding:.3em;margin:1.4em 0;text-align:center}
.seg span{padding:.55em 0;border-radius:9em;color:#A3A3A3}
.seg span:last-child{background:#FFFFFF;color:#0C0C0C}
.due{display:grid;grid-template-columns:1fr 1fr;margin-bottom:1.4em}
.due b{font-weight:400;font-size:1.25em}
.row{display:flex;align-items:center;gap:.9em;border-top:1px solid #242424;padding:.85em 0}
.row i{width:2.6em;height:2.6em;border-radius:.8em;display:grid;place-items:center;font-style:normal;color:#0C0C0C;flex:none}
.bar{position:absolute;inset:auto calc(var(--u)*1.2) calc(var(--u)*1.4);height:4.6em;border-radius:9em;background:#1F1F1F;display:grid;grid-template-columns:repeat(5,1fr);place-items:center;color:#A3A3A3;font-size:.94em}
.bar span:first-child{color:#FFFFFF}
.bar i{width:3.1em;height:3.1em;border-radius:50%;background:#FFFFFF;position:relative}
.bar i::before,.bar i::after{content:"";position:absolute;inset:calc(50% - .5px) 33%;height:1.5px;background:#0C0C0C}
.bar i::after{transform:rotate(90deg)}
@media (max-width:860px){
.wrap{grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr}
.side{position:relative;height:270px;border-radius:0 0 50% 50%/0 0 44px 44px;place-items:start center;padding-top:30px}
.ph{--u:min(2.5vw,10.5px)}
main{padding:32px 24px 48px;justify-content:flex-start;width:100%;margin:0 auto}
.logo,.desk{display:none}
.lead{font-size:18px;margin:14px 0 22px}
.get{align-self:stretch}
ol{margin-top:30px}
}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation-duration:.01ms!important;animation-delay:0s!important}}
`;

// A picture of the app with made-up names, so screen readers skip it.
const PHONE = `<div class="side" aria-hidden="true"><div class="ph">
<div class="top"><i><svg viewBox="0 20 256 200">${CREST}</svg></i><div><small>Friday</small>Good morning</div></div>
<div class="arc"><svg viewBox="0 0 300 156"><path d="M10 150A140 140 0 0 1 290 150" stroke="#242424"/><path class="on" pathLength="1" d="M10 150A140 140 0 0 1 290 150" stroke="#FFFFFF"/></svg><div><strong>₹4,80,000</strong><small>collected this year</small></div></div>
<div class="seg"><span>Month</span><span>Year</span></div>
<div class="due"><div><small>Due</small><b>₹65,000</b></div><div><small>Late</small><b>₹0</b></div></div>
Today
<div class="row" style="margin-top:.8em"><i style="background:#E07B3C">K</i><div>Call Kiran Valves<small>New lead</small></div></div>
<div class="row"><i style="background:#F1E7D9">R</i><div>Riverside Hotel signed<small>Agreement</small></div></div>
<div class="row"><i style="background:#B9D5EE">A</i><div>Asha Tools paid ₹40,000<small>Invoice</small></div></div>
<div class="bar"><span>Home</span><span>Leads</span><i></i><span>Clients</span><span>Money</span></div>
</div></div>`;

const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

function page(body, status = 200) {
  return new Response(
    `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#0C0C0C">
<title>Meteoric app for Android</title>
<link rel="icon" type="image/svg+xml" href="https://withmeteoric.com/favicon.svg">
<link rel="preload" as="font" type="font/woff2" href="https://withmeteoric.com/fonts/bricolage.woff2" crossorigin>
<style>${CSS}</style>
</head>
<body><div class="wrap">${PHONE}<main>
<svg class="logo" viewBox="18 30 220 188" role="img" aria-label="Meteoric">${CREST}</svg>
${body}
</main></div></body>
</html>`,
    { status, headers: { "Content-Type": "text/html;charset=UTF-8" } },
  );
}

const unavailable = (status) =>
  page(
    `<h1 class="rise">The app is not available right now</h1>
<p class="lead rise" style="--d:.08s">Wait a minute, then try again.</p>
<a class="get rise" style="--d:.16s" href="/">Try again</a>`,
    status,
  );

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const manifestUrl = `${env.SUPABASE_URL}/storage/v1/object/public/app-releases/latest.json`;

    let manifest;
    try {
      const res = await fetch(manifestUrl);
      if (!res.ok) return unavailable(502);
      manifest = await res.json();
    } catch {
      return unavailable(502);
    }

    const { url: apkUrl, version, notes } = manifest;
    if (!apkUrl) return unavailable(404);

    // /download — proxy the APK with proper headers
    if (url.pathname === "/download") {
      const apkRes = await fetch(apkUrl);
      if (!apkRes.ok) return unavailable(502);
      return new Response(apkRes.body, {
        headers: {
          "Content-Type": "application/vnd.android.package-archive",
          "Content-Disposition": `attachment; filename="Meteoric Admin ${version}.apk"`,
          "Content-Length": apkRes.headers.get("Content-Length") || "",
        },
      });
    }

    return page(`<h1 class="rise">Meteoric on your phone</h1>
<p class="lead rise" style="--d:.08s">Leads, clients and invoices in one app, for the Meteoric team.</p>
<a class="get rise" style="--d:.16s" href="/download"><svg viewBox="0 0 24 24" aria-hidden="true"><g><path d="M12 4v11M7 10.5l5 5 5-5"/></g><path d="M5 20h14"/></svg>Download for Android</a>
<p class="ver rise" style="--d:.2s">${version ? `Version ${esc(version)}. ` : ""}Android only.</p>
<p class="desk rise" style="--d:.2s">On a computer? Open app.withmeteoric.com on your phone.</p>
<ol class="rise" style="--d:.26s">
<li>Tap Download. If your phone shows a warning, choose Download anyway.</li>
<li>Open the file. If asked, allow your browser to install apps.</li>
<li>Tap Install, then sign in with your team email.</li>
</ol>
${notes ? `<p class="new rise" style="--d:.32s"><b>New in this version</b>${esc(notes)}</p>` : ""}`);
  },
};
