// Pin (or check) the Quantum Companion version across every DataLeasers page.
//
// The embed is SRI-pinned, so a version and its digest have to move together: a stale integrity
// attribute silently blocks the script exactly like a 404 would, and the page looks fine. Rolling
// forward is therefore one command that rewrites all pages, never a hand edit of 33 files.
//
// The digest is never taken from a person's memory. It comes from the artifact itself — from the
// widget host by default, or from a local release build with --file before publication.
//
//   node scripts/pin-companion.mjs --check                        # what is pinned now, and is it valid
//   node scripts/pin-companion.mjs --version 1.0.0-rc.11 --file ../release/widget/v1.0.0-rc.11/q-widget.js --dry-run
//   node scripts/pin-companion.mjs --version 1.0.0-rc.11 --file … --write
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// _site is build output and is not committed: the pin lives in the Eleventy layout that produces it.
const site = join(root, "_site");
const template = join(root, "src/_includes/layouts/base.njk");
const HOST = "https://q.quantumbusinesspartners.com";

const args = process.argv.slice(2);
const flag = (name) => args.includes("--" + name);
const value = (name) => {
  const index = args.indexOf("--" + name);
  return index === -1 ? null : args[index + 1];
};

const pages = readdirSync(site)
  .filter((name) => name.endsWith(".html"))
  .map((name) => join(site, name));
// One template carries the tag; every page inherits it.
const sources = existsSync(template) ? [template] : [];
const PIN = /widget\/v(\d+\.\d+\.\d+-rc\.\d+|v?\d+\.\d+\.\d+)\/q-widget\.js/g;
const SRI = /integrity="(sha384-[^"]+)"/g;

const pinned = new Map();
const digests = new Set();
for (const page of pages) {
  const html = readFileSync(page, "utf8");
  for (const match of html.matchAll(PIN)) pinned.set(match[1], (pinned.get(match[1]) ?? 0) + 1);
  for (const match of html.matchAll(SRI)) digests.add(match[1]);
}

const request = async (version, file) => {
  if (file) {
    const bytes = readFileSync(file);
    return {
      sha256: createHash("sha256").update(bytes).digest("hex"),
      sri: "sha384-" + createHash("sha384").update(bytes).digest("base64"),
      source: "local build " + relative(root, file) + " (not verified as published)",
    };
  }
  const url = HOST + "/widget/v" + version + "/q-widget.js";
  const response = await fetch(url, { headers: { "cache-control": "no-cache" } });
  if (!response.ok) throw new Error(url + " → HTTP " + response.status + " (is this version published?)");
  const bytes = Buffer.from(await response.arrayBuffer());
  return {
    sha256: createHash("sha256").update(bytes).digest("hex"),
    sri: "sha384-" + createHash("sha384").update(bytes).digest("base64"),
    source: "published " + url,
  };
};

const version = value("version");
const file = value("file");
const outfit = value("outfit");

if (flag("check") || !version) {
  const doubled = pages.filter((page) => /\.com\/\/widget\//.test(readFileSync(page, "utf8")));
  if (doubled.length) {
    console.error("FAIL " + doubled.length + " built page(s) request //widget/… — the host serves no CORS headers on that path, so the script is blocked and the page still looks fine");
    process.exit(1);
  }
  console.log("pinned versions across " + pages.length + " pages: " + [...pinned].map(([v, n]) => v + " × " + n).join(", "));
  const outfits = new Set(pages.flatMap((page) => [...readFileSync(page, "utf8").matchAll(/data-q-outfit="([^"]*)"/g)].map((m) => m[1])));
  console.log("wardrobe outfit: " + ([...outfits].join(", ") || "none set (default Q)"));
  console.log("distinct integrity values: " + digests.size);
  if (digests.size !== 1) {
    console.error("FAIL every page must pin one version with one digest");
    process.exit(1);
  }
  const current = [...pinned.keys()];
  const [expected] = [...digests];
  const live = await request(current[0], null).catch((error) => ({ error: error.message }));
  if (live.error) {
    console.error("FAIL " + live.error);
    process.exit(1);
  }
  const ok = live.sri === expected;
  console.log((ok ? "  ok   " : "  FAIL ") + "the pinned digest matches the bytes served for " + current[0] + " (" + live.sha256.slice(0, 16) + "…)");
  if (!ok) console.error("         pinned " + expected + "\n         served " + live.sri);
  process.exit(ok ? 0 : 1);
}

const { sri, sha256, source } = await request(version, file);
console.log("target: " + version);
console.log("source: " + source);
console.log("sha256: " + sha256);
console.log("sri:    " + sri);

// PIN matches from `widget/` onwards, so the replacement must not start with a slash: with one, the
// host's trailing slash and the path's leading slash met and produced `…com//widget/…`, which the
// widget host answers without CORS headers, so the script was blocked and the page looked fine.
const wanted = "widget/v" + version + "/q-widget.js";
let changed = 0;
for (const page of sources) {
  const html = readFileSync(page, "utf8");
  let next = html
    .replace(PIN, wanted)
    .replace(SRI, 'integrity="' + sri + '"');
  // The outfit ships with the version that supports it, so it is part of the same edit.
  if (outfit && !/data-q-outfit=/.test(next)) {
    next = next.replace(/(<script src="https:\/\/q\.quantumbusinesspartners\.com\/widget\/[^"]+\/q-widget\.js"[^>]*?)defer/, '$1defer data-q-outfit="' + outfit + '"');
  }
  if (next !== html) {
    changed++;
    if (flag("write")) writeFileSync(page, next);
  }
}
console.log((flag("write") ? "repinned " : "would repin ") + changed + " of " + sources.length + " template(s), which generate " + pages.length + " pages");
if (!flag("write")) console.log("re-run with --write to apply");
