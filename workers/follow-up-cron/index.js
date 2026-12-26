// Pings the Next.js cron routes. Vercel Hobby limits crons to once/day, so the schedules live here instead.
// Each cron expression in wrangler.toml maps to one route below.
const BASE = "https://withmeteoric.com/api/cron";
const JOBS = {
  "*/5 * * * *": "check-follow-ups", // follow-up reminders
  "30 3 * * *": "check-overdue", // overdue invoice reminders, daily 09:00 IST
};

async function run(env, job) {
  // Fail loudly instead of sending "Bearer undefined" (the endpoint now rejects
  // requests when its own CRON_SECRET is missing, so a missing secret here
  // would otherwise look like a generic 401/503).
  if (!env.CRON_SECRET) {
    throw new Error("CRON_SECRET secret is not set on this worker");
  }
  const res = await fetch(`${BASE}/${job}`, {
    headers: {
      Authorization: `Bearer ${env.CRON_SECRET}`,
    },
  });
  const body = await res.text();
  console.log(`${job} cron -> ${res.status} ${body}`);
  if (!res.ok) {
    throw new Error(`${job} cron failed: ${res.status}`);
  }
}

export default {
  async scheduled(event, env, ctx) {
    const job = JOBS[event.cron];
    if (!job) throw new Error(`No job for cron "${event.cron}"`);
    ctx.waitUntil(run(env, job));
  },

  // Manual trigger: GET /?secret=<CRON_SECRET>[&job=check-overdue] (default check-follow-ups)
  async fetch(request, env) {
    const url = new URL(request.url);
    const secret = url.searchParams.get("secret");
    if (!secret || secret !== env.CRON_SECRET) {
      return new Response("Not found", { status: 404 });
    }
    const job = url.searchParams.get("job") || "check-follow-ups";
    if (!Object.values(JOBS).includes(job)) {
      return new Response("Unknown job", { status: 400 });
    }
    try {
      await run(env, job);
      return new Response("ok");
    } catch (err) {
      return new Response(String(err?.message || err), { status: 500 });
    }
  },
};
