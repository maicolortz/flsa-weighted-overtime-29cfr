#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const engine = require("../src/index.js");

function printHelp() {
  console.log([
    "flsa-weighted-overtime-29cfr — Offline 29 CFR 778 Weighted-Average Overtime & Bonus Audit CLI",
    "",
    "Usage:",
    "  flsa-weighted-overtime-29cfr --demo [--rule federal_flsa|california|colorado|nevada|alaska] [--csv] [--memo] [--json]",
    "  flsa-weighted-overtime-29cfr <shifts.csv> [--rule <preset>] [--csv] [--memo] [--json]",
    "",
    "Options:",
    "  --demo                Run bundled 6-employee dual-rate + bonus payroll demo",
    "  --rule <preset>       Jurisdiction preset (default: federal_flsa)",
    "  --csv                 Output formula-safe payroll register CSV",
    "  --memo                Output plain-text 29 CFR 778 audit memo",
    "  --json                Emit machine-readable JSON to stdout",
    "  -h, --help            Show this help message",
    "",
    "Browser UI ($0.00 USD) & Payroll Audit Workbook Pack ($49.00 USD):",
    "  https://tools.universomaoai.com/tools/flsa-overtime-audit/"
  ].join("\n"));
}

function parseArgs(argv) {
  const opts = { demo: false, json: false, csv: false, memo: false, help: false, rule: "federal_flsa", file: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--demo") opts.demo = true;
    else if (a === "--json") opts.json = true;
    else if (a === "--csv") opts.csv = true;
    else if (a === "--memo") opts.memo = true;
    else if (a === "-h" || a === "--help") opts.help = true;
    else if (a === "--rule" && argv[i + 1]) opts.rule = String(argv[++i]).toLowerCase();
    else if (!a.startsWith("-") && !opts.file) opts.file = a;
    else throw new Error("Unknown argument: " + a);
  }
  return opts;
}

function formatTable(res) {
  const t = res.totals;
  const lines = [
    "flsa-weighted-overtime-29cfr — FLSA Overtime & Bonus Audit",
    "======================================================================================",
    "Rule Preset: " + res.rule.name + " | Employees Audited: " + t.employee_count,
    "",
    "Employee         | Hours | OT 1.5x | Reg Rate/hr    | True Gross Pay | Exposure (USD)",
    "-----------------+-------+---------+----------------+----------------+---------------"
  ];
  for (const e of res.employees) {
    lines.push(
      String(e.employee_name).slice(0, 16).padEnd(16) + " | " +
      e.total_hours.toFixed(1).padStart(5) + " | " +
      e.ot_15_hours.toFixed(1).padStart(7) + " | " +
      engine.formatUsd(e.regular_rate_total).padStart(14) + " | " +
      engine.formatUsd(e.total_gross_pay).padStart(14) + " | " +
      engine.formatUsd(e.exposure_usd).padStart(14)
    );
  }
  lines.push(
    "-----------------+-------+---------+----------------+----------------+---------------",
    "Total Straight Earnings:        " + engine.formatUsd(t.straight_earnings),
    "Nondiscretionary Bonus Pool:    " + engine.formatUsd(t.nd_bonus_allocated),
    "Discretionary Bonus (Excluded): " + engine.formatUsd(t.disc_bonus_allocated),
    "Compliant Gross Payroll:        " + engine.formatUsd(t.total_gross_pay),
    "Naive Flat-Rate Gross Payroll:  " + engine.formatUsd(t.wrong_gross_pay),
    "Underpayment Exposure (1x):     " + engine.formatUsd(t.exposure_usd),
    "DOL 2x Liquidated Damages Note: " + engine.formatUsd(t.dol_2x_liquidated_risk_usd),
    "",
    "Browser UI ($0.00 USD) & Payroll Audit Workbook Pack ($49.00 USD):",
    "  https://tools.universomaoai.com/tools/flsa-overtime-audit/"
  );
  return lines.join("\n");
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || (!opts.demo && !opts.file)) {
    printHelp();
    process.exit(opts.help ? 0 : 1);
  }

  const rule = engine.DEFAULT_RULES[opts.rule];
  if (!rule) {
    throw new Error("Unknown rule preset '" + opts.rule + "'. Available: " + Object.keys(engine.DEFAULT_RULES).join(", "));
  }

  const csvText = opts.demo
    ? (Array.isArray(engine.DEMO_CSV) ? engine.DEMO_CSV.join("\n") : String(engine.DEMO_CSV))
    : fs.readFileSync(path.resolve(opts.file), "utf8");

  const parsed = engine.parseShiftsCsv(csvText);
  if (!parsed.shifts.length) {
    throw new Error("No valid shift rows parsed: " + (parsed.warnings || []).join("; "));
  }

  const result = engine.calculatePayroll(parsed.shifts, parsed.bonuses, rule);

  if (opts.csv) {
    process.stdout.write(engine.exportRegisterCsv(result));
  } else if (opts.memo) {
    console.log(engine.buildAuditMemo(result));
  } else if (opts.json) {
    console.log(JSON.stringify({ mode: opts.demo ? "demo" : "file", warnings: parsed.warnings, result }, null, 2));
  } else {
    console.log(formatTable(result));
  }
}

try {
  main();
} catch (err) {
  console.error("Error:", err && err.message ? err.message : String(err));
  process.exit(1);
}
