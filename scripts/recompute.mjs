// Recomputes every figure quoted in README.md "What stands out", the lede and the view
// descriptions from data/*.csv. Run:  node scripts/recompute.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCSV } from "./csv.mjs";
const D = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const L = parseCSV(readFileSync(join(D, "spending-by-country.csv"), "utf8")).records;
const R = parseCSV(readFileSync(join(D, "regional-totals.csv"), "utf8")).records;
const g = (c, y, m) => +L.find((r) => r.country === c && +r.year === y && r.measure === m).value;
const reg = (n, y, m = "constant_usd_bn") => +R.find((r) => r.region === n && +r.year === y && r.measure === m).value;
const W = R.filter((r) => r.region === "World" && r.measure === "constant_usd_bn" && r.value !== "");
const low = W.reduce((a, r) => (+r.value < +a.value ? r : a));
let streak = 0; for (let i = W.length - 1; i > 0 && +W[i].value > +W[i - 1].value; i--) streak++;
const c25 = L.filter((r) => r.country !== "European Union" && r.year === "2025" && r.measure === "constant_usd" && r.value !== "").map((r) => [r.country, +r.value]).sort((a, b) => b[1] - a[1]);
const attributed = c25.reduce((a, x) => a + x[1], 0);
const USA = "United States of America";
const nato = "Albania,Belgium,Bulgaria,Canada,Croatia,Czechia,Denmark,Estonia,Finland,France,Germany,Greece,Hungary,Iceland,Italy,Latvia,Lithuania,Luxembourg,Montenegro,Netherlands,North Macedonia,Norway,Poland,Portugal,Romania,Slovakia,Slovenia,Spain,Sweden,Türkiye,United Kingdom,United States of America".split(",");
const natoGdp = (y) => nato.map((n) => [n, g(n, y, "share_of_gdp")]);
const pc = L.filter((r) => r.year === "2025" && r.measure === "per_capita" && r.value !== "").map((r) => [r.country, +r.value]).sort((a, b) => b[1] - a[1]);
const o = {
  rows: L.length,
  flags: Object.fromEntries(["", "estimate", "uncertain", "unavailable"].map((f) => [f || "reported", L.filter((r) => r.flag === f).length])),
  countries: new Set(L.map((r) => r.country)).size,
  world_1988: W[0], world_low: low, world_2024: reg("World", 2024), world_2025: reg("World", 2025), world_2025_at_2025_prices: reg("World", 2025, "current_usd_bn"),
  world_growth_2025_pct: +(100 * (reg("World", 2025) / reg("World", 2024) - 1)).toFixed(1), world_2025_over_low: +(reg("World", 2025) / +low.value).toFixed(2),
  consecutive_rises_to_2025: streak, last_fall_year: W.at(-streak - 1).year,
  top10_2025: c25.slice(0, 10).map(([c, v]) => [c, Math.round(v)]), attributed_total: Math.round(attributed),
  top3_share_pct: +(100 * (c25[0][1] + c25[1][1] + c25[2][1]) / attributed).toFixed(1),
  us_vs_china_plus_russia: [Math.round(g(USA, 2025, "constant_usd")), Math.round(g("China", 2025, "constant_usd") + g("Russia", 2025, "constant_usd"))],
  europe_2021_2025: [reg("Europe", 2021), reg("Europe", 2025), +(reg("Europe", 2025) / reg("Europe", 2021)).toFixed(2)],
  germany_2021_2025: [g("Germany", 2021, "constant_usd"), g("Germany", 2025, "constant_usd"), +(g("Germany", 2025, "constant_usd") / g("Germany", 2021, "constant_usd")).toFixed(2)],
  russia_2021_2025: [g("Russia", 2021, "constant_usd"), g("Russia", 2025, "constant_usd"), +(g("Russia", 2025, "constant_usd") / g("Russia", 2021, "constant_usd")).toFixed(2)],
  china_2000_2025: [g("China", 2000, "constant_usd"), g("China", 2025, "constant_usd"), +(g("China", 2025, "constant_usd") / g("China", 2000, "constant_usd")).toFixed(2)],
  nato_gdp_2025_top5: natoGdp(2025).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c, v]) => [c, +v.toFixed(2)]),
  nato_n: nato.length, nato_at_least_3_5_2025: natoGdp(2025).filter(([, v]) => v >= 3.5).map(([c]) => c),
  nato_at_least_2pct: { 2014: natoGdp(2014).filter(([, v]) => v >= 2).length, 2024: natoGdp(2024).filter(([, v]) => v >= 2).length, 2025: natoGdp(2025).filter(([, v]) => v >= 2).length },
  germany_uk_us_gdp_2025: [g("Germany", 2025, "share_of_gdp"), g("United Kingdom", 2025, "share_of_gdp"), g(USA, 2025, "share_of_gdp")].map((v) => +v.toFixed(2)),
  ukraine_2025: { gdp: g("Ukraine", 2025, "share_of_gdp"), govt: g("Ukraine", 2025, "share_of_govt_spending") },
  russia_2025: { gdp: g("Russia", 2025, "share_of_gdp"), govt: g("Russia", 2025, "share_of_govt_spending") },
  per_capita_2025_top4: pc.slice(0, 4).map(([c, v]) => [c, Math.round(v)]),
  chart_labels: { us_2025: g(USA, 2025, "constant_usd"), china_2025: g("China", 2025, "constant_usd"), russia_2025: g("Russia", 2025, "constant_usd"), poland_gdp_2025: g("Poland", 2025, "share_of_gdp") },
};
console.log(JSON.stringify(o, null, 1));
