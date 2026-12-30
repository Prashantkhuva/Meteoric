// Tells Bing (and ChatGPT, which uses its index) about new or changed pages.
// Some pages: node scripts/submit-indexnow.mjs /work /services
// Every page in the live sitemap: node scripts/submit-indexnow.mjs --all

const SITE = "https://withmeteoric.com";
const KEY = "meteoric-indexnow-key";

const args = process.argv.slice(2);
if (!args.length) {
  console.error("Give page paths, or --all");
  process.exit(1);
}

let urlList = args.map((path) => new URL(path, SITE).href);
if (args[0] === "--all") {
  const sitemap = await (await fetch(`${SITE}/sitemap.xml`)).text();
  urlList = [...sitemap.matchAll(/<loc>([^<]+)/g)].map((match) => match[1]);
}

const res = await fetch("https://www.bing.com/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({
    host: "withmeteoric.com",
    key: KEY,
    keyLocation: `${SITE}/${KEY}.txt`,
    urlList,
  }),
});

if (!res.ok) {
  console.error("IndexNow failed:", res.status, await res.text());
  process.exit(1);
}
console.log(`IndexNow: submitted ${urlList.length} URLs (${res.status})`);
