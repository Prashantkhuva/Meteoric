// Preloaded into the Next.js server (NODE_OPTIONS=--require) so third-party calls hit the local mock.
const PORT = process.env.RIG_PORT || "54399";
const MAP = {
  "https://api.resend.com": `http://127.0.0.1:${PORT}/resend`,
  "https://generativelanguage.googleapis.com": `http://127.0.0.1:${PORT}/gemini`,
  "https://challenges.cloudflare.com/turnstile": `http://127.0.0.1:${PORT}/turnstile/turnstile`,
};
const orig = globalThis.fetch;
globalThis.fetch = function (input, init) {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  for (const [from, to] of Object.entries(MAP)) {
    if (url.startsWith(from)) {
      const next = to + url.slice(from.length);
      return orig(typeof input === "string" || input instanceof URL ? next : new Request(next, input), init);
    }
  }
  return orig(input, init);
};

// Razorpay's SDK uses axios (node https), not fetch: reroute api.razorpay.com to the mock over plain http.
const https = require("node:https");
const http = require("node:http");
const origRequest = https.request;
https.request = function (opts, ...rest) {
  const o = typeof opts === "string" || opts instanceof URL ? new URL(opts) : opts;
  const host = o.hostname || o.host;
  if (host === "api.razorpay.com") {
    const next = { ...(o instanceof URL ? { path: o.pathname + o.search, method: "GET" } : o), protocol: "http:", hostname: "127.0.0.1", host: "127.0.0.1", port: Number(PORT), agent: undefined };
    next.path = "/razorpay" + (next.path || "/");
    return http.request(next, ...rest);
  }
  return origRequest.call(this, opts, ...rest);
};
