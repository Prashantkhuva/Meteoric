// Ship a new Meteoric Admin mobile release.
//
// Usage: node scripts/upload-app-release.mjs <path-to-apk> <version> <build> [notes] [--min-build N]
//   e.g. node scripts/upload-app-release.mjs mobile/build/app/outputs/flutter-apk/app-release.apk 0.4.1 6 "Bug fixes"
//   e.g. node scripts/upload-app-release.mjs mobile/build/app/outputs/flutter-apk/app-release.apk 0.5.0 10 "" --min-build 8
//
// What it does:
//   1. Uploads the APK as a GitHub Release asset on the public
//      Prashantkhuva/meteoric-app-releases repo (Supabase free tier caps
//      uploads at 50MB, so the APK lives on GitHub).
//   2. Updates latest.json in the public Supabase Storage bucket
//      `app-releases` — this is what the app polls on launch.
import { createClient } from "@supabase/supabase-js";
import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

// Resolve .env relative to this script so it works from any working directory.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

try {
  for (const line of readFileSync(join(ROOT, ".env"), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]])
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}

const args = process.argv.slice(2);
const minBuildIdx = args.indexOf("--min-build");
const minBuild =
  minBuildIdx !== -1 ? Number(args[minBuildIdx + 1]) || undefined : undefined;

const positional = args.filter(
  (_, i) => minBuildIdx === -1 || (i !== minBuildIdx && i !== minBuildIdx + 1),
);

const [apkPath, version, build, notes = ""] = positional;

if (!apkPath || !version || !build) {
  console.error(
    "Usage: node scripts/upload-app-release.mjs <apk> <version> <build> [notes] [--min-build N]",
  );
  process.exit(1);
}

const REPO = "Prashantkhuva/meteoric-app-releases";
const apkUrl = `https://github.com/${REPO}/releases/download/v${version}/app-release.apk`;

// 1. GitHub release with the APK (falls back to re-upload if release exists)
const asset = `${apkPath}#Meteoric Admin ${version}`;
const gh = (args) => execFileSync("gh", args, { stdio: "inherit" });
// Only fall back to upload when the release exists; any other create error must surface.
const exists = (() => {
  try {
    execFileSync("gh", ["release", "view", `v${version}`, "--repo", REPO], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();
if (exists) {
  console.log(`Release v${version} already exists — uploading asset instead`);
  gh(["release", "upload", `v${version}`, asset, "--repo", REPO, "--clobber"]);
  gh(["release", "edit", `v${version}`, "--repo", REPO, "--draft=false"]);
} else {
  gh(["release", "create", `v${version}`, asset, "--repo", REPO, "--title", `v${version}`, "--notes", notes, "--draft=false"]);
}
console.log(`GitHub release v${version} created`);

// 2. Update manifest on Supabase (preserve highest_build to prevent
//    INSTALL_FAILED_VERSION_DOWNGRADE on user devices)
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);
let highestBuild = Number(build);
const { data: prevFile, error: prevErr } = await supabase.storage
  .from("app-releases")
  .download("latest.json");
// A missing manifest (first release) is fine; any other error must not reset highest_build.
if (prevErr && !/not found/i.test(prevErr.message)) throw prevErr;
if (prevFile) {
  const prev = JSON.parse(await prevFile.text());
  highestBuild = Math.max(highestBuild, prev.highest_build || prev.build || 0);
}
const manifest = {
  version,
  build: Number(build),
  highest_build: highestBuild,
  url: apkUrl,
  notes,
};
if (minBuild !== undefined) manifest.min_supported_build = minBuild;
const { error } = await supabase.storage
  .from("app-releases")
  .upload("latest.json", Buffer.from(JSON.stringify(manifest)), {
    contentType: "application/json",
    upsert: true,
  });
if (error) throw error;
console.log(`Manifest updated → build ${build} (highest: ${highestBuild})`);
console.log(
  `Verify: curl ${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/app-releases/latest.json`,
);
