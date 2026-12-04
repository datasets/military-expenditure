// Download the SIPRI Military Expenditure Database workbook into archive/ and record
// each file in archive/sources.json.
//   node scripts/fetch.mjs        (no dependencies; Node 18+)
//
// The workbook's file name changes every year (SIPRI-Milex-data-1949-2025_v1.2.xlsx), so
// the link is read from SIPRI's database page. The workbook is required; the three web
// pages (database page, terms and conditions, copyright page) are archived for provenance
// (terms of use) and may fail, e.g. on a GitHub runner, in which case the archived copy is
// kept. Archived pages have their <script> blocks emptied (Drupal config hashes, analytics).
import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ARCHIVE = join(ROOT, "archive");
const UA = "datahub-commons-refresh/1.0 (+https://github.com/datasets; hello@datahub.io)";
const BASE = "https://www.sipri.org";
const PAGES = [
  ["/databases/milex", "sipri-milex-page.html"],
  ["/databases/terms", "sipri-terms-and-conditions.html"],
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const retrieved = new Date().toISOString().slice(0, 10);
mkdirSync(ARCHIVE, { recursive: true });
const srcPath = join(ARCHIVE, "sources.json");
const previous = existsSync(srcPath) ? JSON.parse(readFileSync(srcPath, "utf8")) : [];
const get = async (url) => {
  const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return { res, body: Buffer.from(await res.arrayBuffer()) };
};

const out = [];
const pending = [];

// 1. database page -> workbook link (page is needed for the link; if it is blocked, fail loudly)
const page = await get(BASE + PAGES[0][0]);
const html = page.body.toString("utf8");
const link = [...html.matchAll(/href="([^"]*SIPRI-Milex-data-[^"]*\.xlsx)"/g)].map((m) => m[1])[0];
if (!link) throw new Error("No SIPRI-Milex-data-*.xlsx link on the database page");
const xlsxUrl = new URL(link, BASE).href;

// 2. workbook (required)
const { body: xlsx } = await get(xlsxUrl);
if (xlsx.subarray(0, 4).toString("hex") !== "504b0304") throw new Error("Workbook is not a zip/xlsx file");
if (xlsx.length < 300000) throw new Error(`Workbook only ${xlsx.length} bytes`);
const xname = "sipri-milex-database.xlsx";
{
  const old = previous.find((p) => p.file === xname);
  const same = old && old.sha256 === sha(xlsx);
  pending.push([join(ARCHIVE, xname), xlsx]);
  out.push({ url: xlsxUrl, file: xname, retrieved: same ? old.retrieved : retrieved, bytes: xlsx.length, sha256: sha(xlsx) });
  console.log(`${xname}: ${xlsx.length} bytes${same ? " (unchanged)" : ""} <- ${xlsxUrl}`);
}

// 3. pages (provenance only)
for (const [path, name] of PAGES) {
  try {
    const { body } = path === PAGES[0][0] ? { body: page.body } : await get(BASE + path);
    const text = body.toString("utf8").replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, "$1$2");
    if (text.length < 5000) throw new Error(`only ${text.length} characters`);
    const buf = Buffer.from(text, "utf8");
    const old = previous.find((p) => p.file === name);
    const same = old && old.sha256 === sha(buf);
    pending.push([join(ARCHIVE, name), buf]);
    out.push({ url: BASE + path, file: name, retrieved: same ? old.retrieved : retrieved, bytes: buf.length, sha256: sha(buf), note: "script blocks emptied" });
    console.log(`${name}: ${buf.length} bytes${same ? " (unchanged)" : ""}`);
  } catch (e) {
    console.warn(`${name}: not refreshed (${e.message}); keeping the archived copy`);
    const old = previous.find((p) => p.file === name);
    if (old) out.push(old);
  }
}

for (const [p, b] of pending) writeFileSync(p, b);
writeFileSync(srcPath, JSON.stringify(out, null, 2) + "\n");
