"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const engine = require("../src/index.js");
const CLI_PATH = path.resolve(__dirname, "..", "bin", "cli.js");

test("29 CFR 778 weighted-average regular rate + nondiscretionary bonus true-up matches exact math", () => {
  const parsed = engine.parseShiftsCsv(engine.DEMO_CSV.join("\n"));
  assert.equal(parsed.warnings.length, 0);
  const res = engine.calculatePayroll(parsed.shifts, parsed.bonuses, engine.DEFAULT_RULES.federal_flsa);

  assert.equal(res.totals.employee_count, 6);
  assert.equal(res.totals.total_hours, 282.5);
  assert.equal(res.totals.ot_15_hours, 42.5);
  assert.equal(Number(res.totals.exposure_usd.toFixed(2)), 120.82);
  assert.equal(Number(res.totals.dol_2x_liquidated_risk_usd.toFixed(2)), 241.64);

  // EMP-101 Marcus Vance: 24h@$22.00 USD + 20h@$26.00 USD + 6h@$28.00 USD = $1,216.00 USD straight + $200.00 USD ND bonus -> $28.32 USD regular rate
  const emp101 = res.employees.find((e) => e.employee_id === "EMP-101");
  assert.equal(emp101.straight_earnings, 1216);
  assert.equal(emp101.regular_rate_base, 24.32);
  assert.equal(emp101.regular_rate_total, 28.32);
  assert.equal(Number(emp101.bonus_trueup_total.toFixed(2)), 20.0);
  assert.equal(Number(emp101.exposure_usd.toFixed(2)), 31.6);
});

test("Discretionary bonuses are excluded from regular rate under 29 CFR 778.211", () => {
  const parsed = engine.parseShiftsCsv(engine.DEMO_CSV.join("\n"));
  const res = engine.calculatePayroll(parsed.shifts, parsed.bonuses, engine.DEFAULT_RULES.federal_flsa);
  const priya = res.employees.find((e) => e.employee_id === "EMP-104");
  assert.equal(priya.disc_bonus_allocated, 250);
  assert.equal(priya.nd_bonus_allocated, 0);
  assert.equal(priya.bonus_rate_add, 0);
  assert.equal(priya.bonus_trueup_total, 0);
});

test("California preset detects daily overtime (>8h) and daily double-time (>12h)", () => {
  const parsed = engine.parseShiftsCsv(engine.DEMO_CSV.join("\n"));
  const caRes = engine.calculatePayroll(parsed.shifts, parsed.bonuses, engine.DEFAULT_RULES.california);
  assert.ok(caRes.totals.dt_20_hours > 0, "California rule must accrue 2.0x double-time on >12h shifts");
  assert.ok(caRes.totals.total_gross_pay > 8548.32, "California gross payroll exceeds federal FLSA");
});

test("CLI --demo, --demo --json, and CSV file input execute cleanly", () => {
  const out = execFileSync(process.execPath, [CLI_PATH, "--demo"], { encoding: "utf8" });
  assert.match(out, /Marcus Vance/);
  assert.match(out, /\$120\.82 USD/);

  const demoJson = JSON.parse(
    execFileSync(process.execPath, [CLI_PATH, "--demo", "--rule", "california", "--json"], { encoding: "utf8" })
  );
  assert.equal(demoJson.result.rule.id, "california");
  assert.ok(demoJson.result.totals.dt_20_hours > 0);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "flsa-cli-test-"));
  const csvPath = path.join(tmpDir, "shifts.csv");
  try {
    fs.writeFileSync(csvPath, engine.DEMO_CSV.join("\n"), "utf8");
    const fileJson = JSON.parse(
      execFileSync(process.execPath, [CLI_PATH, csvPath, "--json"], { encoding: "utf8" })
    );
    assert.equal(fileJson.mode, "file");
    assert.equal(fileJson.result.totals.employee_count, 6);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
