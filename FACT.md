# Fact check: military-expenditure

Claims to check: README lede and "What stands out", the Data section's counts, the three `views` in datapackage.json (titles, descriptions, chart labels), the licence quote against SIPRI's terms page. Source: SIPRI workbook retrieved 2026-12-04, archived in `archive/` with the two SIPRI pages.

Recompute every number from the CSVs (Node 18+, no dependencies):

```sh
node scripts/recompute.mjs
```

and the build from the archived workbook: `node scripts/build.mjs` (must leave `data/` unchanged: `git diff --stat data/`).

Independent cross-check of the workbook itself (not through our reader): the workbook is a zip; the sheet `Constant (2024) US$` row `China`, column `2025` should equal 335,017.6 million and the `Regional totals` row `World` column `2025` should equal 2,771.3 billion (2,886.6 at 2025 prices).
