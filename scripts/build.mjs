// Build data/*.csv from the archived SIPRI Military Expenditure Database workbook.
//   node scripts/build.mjs        (no dependencies; Node 18+)
//
// The build stops if any check fails, so a reshaped or truncated workbook can never
// replace the published series.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readSheet, readSheetStyled } from "./xlsx.mjs";
import { toCSV } from "./csv.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const XLSX = join(ROOT, "archive", "sipri-milex-database.xlsx");
const OUT = join(ROOT, "data");
const MIN_LAST_YEAR = 2025;

// SIPRI country name -> ISO 3166-1 alpha-3. Historical states take the retired ISO 3166-1
// alpha-3 codes; the European Union and North Yemen have no code here (blank).
const ISO3 = {
  "Algeria": "DZA", "Libya": "LBY", "Morocco": "MAR", "Tunisia": "TUN", "Angola": "AGO", "Benin": "BEN", "Botswana": "BWA",
  "Burkina Faso": "BFA", "Burundi": "BDI", "Cameroon": "CMR", "Cape Verde": "CPV", "Central African Republic": "CAF",
  "Chad": "TCD", "Congo, DR": "COD", "Congo, Republic": "COG", "Cote d'Ivoire": "CIV", "Djibouti": "DJI",
  "Equatorial Guinea": "GNQ", "Eritrea": "ERI", "Ethiopia": "ETH", "Gabon": "GAB", "Gambia, The": "GMB", "Ghana": "GHA",
  "Guinea": "GIN", "Guinea-Bissau": "GNB", "Kenya": "KEN", "Lesotho": "LSO", "Liberia": "LBR", "Madagascar": "MDG",
  "Malawi": "MWI", "Mali": "MLI", "Mauritania": "MRT", "Mauritius": "MUS", "Mozambique": "MOZ", "Namibia": "NAM",
  "Niger": "NER", "Nigeria": "NGA", "Rwanda": "RWA", "Senegal": "SEN", "Seychelles": "SYC", "Sierra Leone": "SLE",
  "Somalia": "SOM", "South Africa": "ZAF", "South Sudan": "SSD", "Sudan": "SDN", "Eswatini": "SWZ", "Tanzania": "TZA",
  "Togo": "TGO", "Uganda": "UGA", "Zambia": "ZMB", "Zimbabwe": "ZWE", "Belize": "BLZ", "Costa Rica": "CRI", "Cuba": "CUB",
  "Dominican Republic": "DOM", "El Salvador": "SLV", "Guatemala": "GTM", "Haiti": "HTI", "Honduras": "HND",
  "Jamaica": "JAM", "Mexico": "MEX", "Nicaragua": "NIC", "Panama": "PAN", "Trinidad and Tobago": "TTO", "Canada": "CAN",
  "United States of America": "USA", "Argentina": "ARG", "Bolivia": "BOL", "Brazil": "BRA", "Chile": "CHL",
  "Colombia": "COL", "Ecuador": "ECU", "Guyana": "GUY", "Paraguay": "PRY", "Peru": "PER", "Uruguay": "URY",
  "Venezuela": "VEN", "Australia": "AUS", "Fiji": "FJI", "New Zealand": "NZL", "Papua New Guinea": "PNG",
  "Afghanistan": "AFG", "Bangladesh": "BGD", "India": "IND", "Nepal": "NPL", "Pakistan": "PAK", "Sri Lanka": "LKA",
  "China": "CHN", "Japan": "JPN", "Korea, North": "PRK", "Korea, South": "KOR", "Mongolia": "MNG", "Taiwan": "TWN",
  "Brunei": "BRN", "Cambodia": "KHM", "Indonesia": "IDN", "Laos": "LAO", "Malaysia": "MYS", "Myanmar": "MMR",
  "Philippines": "PHL", "Singapore": "SGP", "Thailand": "THA", "Timor Leste": "TLS", "Viet Nam": "VNM",
  "Kazakhstan": "KAZ", "Kyrgyz Republic": "KGZ", "Tajikistan": "TJK", "Turkmenistan": "TKM", "Uzbekistan": "UZB",
  "Albania": "ALB", "Bosnia and Herzegovina": "BIH", "Bulgaria": "BGR", "Croatia": "HRV", "Czechia": "CZE",
  "Czechoslovakia": "CSK", "Estonia": "EST", "German Democratic Republic": "DDR", "Hungary": "HUN", "Kosovo": "XKX",
  "Latvia": "LVA", "Lithuania": "LTU", "North Macedonia": "MKD", "Montenegro": "MNE", "Poland": "POL", "Romania": "ROU",
  "Serbia": "SRB", "Slovakia": "SVK", "Slovenia": "SVN", "Yugoslavia": "YUG", "Armenia": "ARM", "Azerbaijan": "AZE",
  "Belarus": "BLR", "Georgia": "GEO", "Moldova": "MDA", "Russia": "RUS", "Ukraine": "UKR", "USSR": "SUN",
  "Austria": "AUT", "Belgium": "BEL", "Cyprus": "CYP", "Denmark": "DNK", "Finland": "FIN", "France": "FRA",
  "Germany": "DEU", "Greece": "GRC", "Iceland": "ISL", "Ireland": "IRL", "Italy": "ITA", "Luxembourg": "LUX",
  "Malta": "MLT", "Netherlands": "NLD", "Norway": "NOR", "Portugal": "PRT", "Spain": "ESP", "Sweden": "SWE",
  "Switzerland": "CHE", "United Kingdom": "GBR", "European Union": "", "Bahrain": "BHR", "Egypt": "EGY", "Iran": "IRN",
  "Iraq": "IRQ", "Israel": "ISR", "Jordan": "JOR", "Kuwait": "KWT", "Lebanon": "LBN", "Oman": "OMN", "Qatar": "QAT",
  "Saudi Arabia": "SAU", "Syria": "SYR", "Türkiye": "TUR", "United Arab Emirates": "ARE", "Yemen, North": "", "Yemen": "YEM",
};
// Region rows in the country sheets: name -> [region, subregion]
const REGIONS = {
  "Africa": ["Africa", ""], "North Africa": ["Africa", "North Africa"], "sub-Saharan Africa": ["Africa", "sub-Saharan Africa"],
  "Americas": ["Americas", ""], "Central America and the Caribbean": ["Americas", "Central America and the Caribbean"],
  "North America": ["Americas", "North America"], "South America": ["Americas", "South America"],
  "Asia & Oceania": ["Asia & Oceania", ""], "Oceania": ["Asia & Oceania", "Oceania"], "South Asia": ["Asia & Oceania", "South Asia"],
  "East Asia": ["Asia & Oceania", "East Asia"], "South East Asia": ["Asia & Oceania", "South East Asia"],
  "Central Asia": ["Asia & Oceania", "Central Asia"], "Europe": ["Europe", ""], "Central Europe": ["Europe", "Central Europe"],
  "Eastern Europe": ["Europe", "Eastern Europe"], "Western Europe": ["Europe", "Western Europe"], "Middle East": ["Middle East", ""],
};
const SYMBOLS = {
  "†": "Figures do not include military pensions.",
  "‡": "Figures are for current spending only (they exclude capital spending).",
  "§": "Figures are for the adopted budget, rather than actual expenditure.",
  "¶": "Figures do not include spending on paramilitary forces.",
  "‖": "The country changed or redenominated its currency during the period; all current-price local currency figures have been converted to the latest currency.",
};

// [sheet, measure, unit, factor to the published unit, header row marker, name col, notes col]
const MEASURES = [
  { sheet: "Constant (2024) US$", measure: "constant_usd", unit: "million US$ (constant 2024)", k: 1, notes: 2 },
  { sheet: "Current US$", measure: "current_usd", unit: "million US$ (current)", k: 1, notes: 1 },
  { sheet: "Share of GDP", measure: "share_of_gdp", unit: "% of GDP", k: 100, notes: 1 },
  { sheet: "Per capita", measure: "per_capita", unit: "US$ per person (current)", k: 1, notes: 1 },
  { sheet: "Share of Govt. spending", measure: "share_of_govt_spending", unit: "% of government spending", k: 100, notes: 1 },
];
const fail = (m) => { throw new Error(m); };
const num = (x) => (typeof x === "number" ? x : fail(`not a number: ${x}`));
const clean = (x) => +(x).toPrecision(12); // drop float noise from the *100 conversion
const MISSING = new Set(["...", "…", ". ."]);

// ---- footnotes ---------------------------------------------------------------------
const fnRows = readSheet(XLSX, "Footnotes");
const footnotes = new Map();
for (const r of fnRows) {
  if (/^\d+$/.test(String(r[0])) && r[2]) footnotes.set(String(r[0]), String(r[2]).replace(/\s+/g, " ").trim());
}
if (footnotes.size < 100) fail(`only ${footnotes.size} footnotes`);

// ---- country sheets -> long table --------------------------------------------------
const countries = new Map(); // name -> {region, subregion, notes}
const long = [];
let lastYear = 0;
const blanks = {}; // truly empty cells in country rows, treated like SIPRI's "..."
for (const M of MEASURES) {
  const { rows, colour } = readSheetStyled(XLSX, M.sheet);
  const h = rows.findIndex((r) => r[0] === "Country");
  if (h < 0) fail(`${M.sheet}: no header row`);
  const years = [];
  rows[h].forEach((v, i) => { if (typeof v === "number") years.push([i, v]); });
  if (years.length < 35 || years.some(([, y], i) => i && y !== years[i - 1][1] + 1)) fail(`${M.sheet}: year columns are not consecutive`);
  lastYear = Math.max(lastYear, years.at(-1)[1]);
  let region = "", subregion = "";
  const seen = new Set();
  for (let r = h + 1; r < rows.length; r++) {
    const row = rows[r];
    const name = String(row[0] ?? "").trim();
    if (!name) continue;
    if (REGIONS[name] && years.every(([i]) => row[i] === "" || row[i] === undefined || MISSING.has(row[i])) /* some region rows are filled with "..." */) { [region, subregion] = REGIONS[name]; continue; }
    if (!(name in ISO3)) fail(`${M.sheet}: unknown country row "${name}"`);
    if (seen.has(name)) fail(`${M.sheet}: duplicate ${name}`);
    seen.add(name);
    let note = String(row[M.notes] ?? "").trim();
    if (MISSING.has(note)) note = ""; // the Constant sheet has "..." in Brazil's Notes cell (a typo in the workbook; Brazil has no note)
    const m = note.match(/^([†‡§¶‖]*)(\d*)$/);
    if (!m) fail(`${M.sheet}: unparsed note "${note}" for ${name}`);
    const prev = countries.get(name);
    if (prev && prev.note !== note) fail(`${name}: notes differ between sheets (${prev.note} vs ${note})`);
    if (prev && (prev.region !== region || prev.subregion !== subregion)) fail(`${name}: region differs between sheets`);
    if (!prev) countries.set(name, { region, subregion, note, symbols: [...m[1]], footnote: m[2] });
    for (const [i, year] of years) {
      const v = row[i];
      if (v === "xxx") continue; // country did not exist or was not independent: no row
      let value = "", flag = "";
      if (typeof v === "number") {
        value = M.k === 1 ? v : clean(v * M.k);
        flag = { blue: "estimate", red: "uncertain" }[colour[r]?.[i]] || "";
        if (v < 0) fail(`${M.sheet} ${name} ${year}: negative`);
      } else if (MISSING.has(v)) flag = "unavailable";
      else if (v === "") { flag = "unavailable"; (blanks[`${M.sheet}: ${name}`] ??= []).push(year); } // empty cell in the workbook
      else fail(`${M.sheet} ${name} ${year}: unexpected cell "${v}"`);
      long.push({ country: name, iso3: ISO3[name], year, measure: M.measure, value, unit: M.unit, flag });
    }
  }
  if (seen.size < 160) fail(`${M.sheet}: only ${seen.size} countries`);
}
if (lastYear < MIN_LAST_YEAR) fail(`latest year ${lastYear} < ${MIN_LAST_YEAR}`);
for (const [n, c] of countries) if (c.footnote && !footnotes.has(c.footnote)) fail(`${n}: footnote ${c.footnote} missing`);

if (Object.values(blanks).flat().length > 60) fail("too many empty cells: " + JSON.stringify(blanks));
console.log("empty cells treated as unavailable:", Object.entries(blanks).map(([k, v]) => `${k} ${v[0]}-${v.at(-1)}`).join("; "));

// ---- countries.csv (notes) ----------------------------------------------------------
const countryRows = [...countries].map(([country, c]) => ({
  country, iso3: ISO3[country], region: c.region, subregion: c.subregion,
  coverage_notes: c.symbols.map((s) => SYMBOLS[s]).join(" "),
  footnote_ref: c.footnote, footnote: c.footnote ? footnotes.get(c.footnote) : "",
}));

// ---- regional totals ----------------------------------------------------------------
const reg = readSheetStyled(XLSX, "Regional totals");
const rh = reg.rows.findIndex((r) => r[0] === "Region");
if (rh < 0) fail("Regional totals: no header");
const hdr = reg.rows[rh];
const ycols = [];
hdr.forEach((v, i) => { if (typeof v === "number") ycols.push([i, v]); });
const curIdx = hdr.findIndex((v) => String(v).startsWith("2025 (current"));
const omIdx = hdr.findIndex((v) => v === "Omitted countries");
if (curIdx < 0 || omIdx < 0 || ycols.at(-1)[1] !== lastYear) fail("Regional totals: unexpected columns");
const REGIONAL = ["World", "Africa", "North Africa", "sub-Saharan Africa", "Americas", "Central America and the Caribbean", "North America", "South America",
  "Asia & Oceania", "Central Asia", "East Asia", "South Asia", "South East Asia", "Oceania", "Europe", "Eastern Europe", "Central and Western Europe", "Middle East"];
const regionalRows = [], regionRows = [];
const seenR = new Set();
for (let r = rh + 1; r < reg.rows.length; r++) {
  const row = reg.rows[r]; const name = String(row[0] ?? "").trim();
  if (!name) continue;
  if (!REGIONAL.includes(name)) fail(`Regional totals: unknown row "${name}"`);
  seenR.add(name);
  regionRows.push({ region: name, omitted_countries: String(row[omIdx] ?? "").trim() });
  const push = (i, year, measure, unit) => {
    const v = row[i];
    if (v === "xxx") return;
    let value = "", flag = "";
    if (typeof v === "number") { value = v; if (reg.colour[r]?.[i] === "red") flag = "over_10pct_estimated"; }
    else if (MISSING.has(v)) flag = "unavailable";
    else fail(`Regional totals ${name} ${year}: unexpected cell "${v}"`);
    regionalRows.push({ region: name, year, measure, value, unit, flag });
  };
  for (const [i, y] of ycols) push(i, y, "constant_usd_bn", "billion US$ (constant 2024)");
  push(curIdx, lastYear, "current_usd_bn", "billion US$ (2025 prices)");
}
if (seenR.size !== REGIONAL.length) fail(`Regional totals: missing rows (${REGIONAL.filter((x) => !seenR.has(x))})`);
const regionalOnly = regionalRows.filter((r) => r.measure);
// ---- checks -------------------------------------------------------------------------
const key = new Set();
for (const r of long) { const k = `${r.country}|${r.year}|${r.measure}`; if (key.has(k)) fail(`duplicate ${k}`); key.add(k); }
const get = (c, y, m) => long.find((r) => r.country === c && r.year === y && r.measure === m);
const world = (y) => regionalOnly.find((r) => r.region === "World" && r.year === y && r.measure === "constant_usd_bn");
// the sum of countries should be close to SIPRI's world total (which also adds estimates for omitted countries)
for (const y of [1990, 2000, 2010, 2025]) {
  const sum = long.filter((r) => r.year === y && r.measure === "constant_usd" && r.value !== "" && r.country !== "European Union").reduce((a, r) => a + r.value, 0) / 1000;
  const w = world(y).value;
  if (Math.abs(sum - w) / w > 0.05) fail(`${y}: country sum ${sum.toFixed(0)} vs world ${w.toFixed(0)} bn differ by more than 5%`);
}
if (!(get("United States of America", lastYear, "constant_usd").value > 800000)) fail("US 2025 constant spending implausible");
if (!(world(lastYear).value > 2500)) fail("world total implausible");

// ---- write --------------------------------------------------------------------------
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "spending-by-country.csv"), toCSV(["country", "iso3", "year", "measure", "value", "unit", "flag"], long));
writeFileSync(join(OUT, "countries.csv"), toCSV(["country", "iso3", "region", "subregion", "coverage_notes", "footnote_ref", "footnote"], countryRows));
writeFileSync(join(OUT, "regional-totals.csv"), toCSV(["region", "year", "measure", "value", "unit", "flag"], regionalOnly));
writeFileSync(join(OUT, "regions.csv"), toCSV(["region", "omitted_countries"], regionRows));
const byMeasure = Object.fromEntries(MEASURES.map((M) => [M.measure, long.filter((r) => r.measure === M.measure && r.value !== "").length]));
console.log(`long: ${long.length} rows (values: ${JSON.stringify(byMeasure)}); countries: ${countryRows.length}; regional: ${regionalOnly.length}; years to ${lastYear}`);
