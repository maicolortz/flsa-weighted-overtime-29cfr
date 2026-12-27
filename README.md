# flsa-weighted-overtime-29cfr

![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![Node.js >=18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)
![Dependencies: 0](https://img.shields.io/badge/dependencies-0-informational.svg)
![Network: Offline](https://img.shields.io/badge/network-offline%20local-black.svg)

Zero-dependency Node.js CLI and pure-JavaScript payroll auditing engine implementing US FLSA weighted-average regular-rate overtime (`29 CFR 778.115`), nondiscretionary bonus overtime true-ups (`29 CFR 778.209`), discretionary bonus exclusions (`29 CFR 778.211`), and state daily/7th-day overtime presets (`federal_flsa`, `california`, `colorado`, `nevada`, `alaska`). Quantifies naive flat-rate payroll underpayment exposure and DOL `2x` liquidated damages risk offline.

- **Interactive Browser Auditor (`$0.00 USD`):** [FLSA Weighted-Average Overtime & Bonus Audit Calculator](https://tools.universomaoai.com/tools/flsa-overtime-audit/)

## Quickstart

```bash
git clone https://github.com/maicolortz/flsa-weighted-overtime-29cfr.git
cd flsa-weighted-overtime-29cfr
node --test

# Run bundled 6-employee dual-rate + bonus demo under Federal FLSA
node bin/cli.js --demo

# Audit the same payroll under California daily OT (>8h) and double-time (>12h)
node bin/cli.js --demo --rule california --json

# Export formula-safe payroll register CSV or plain-text audit memo
node bin/cli.js --demo --csv > flsa-register.csv
node bin/cli.js --demo --memo

# Audit your own shift/bonus CSV file offline
node bin/cli.js ./payroll-shifts.csv --rule federal_flsa --json
```

## Worked Output (`node bin/cli.js --demo` — Federal FLSA `29 CFR 778`)

| Employee | Total Hours | OT `1.5x` Hours | Regular Rate / Hr | Compliant Gross Pay | Exposure (`1x` USD) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **Marcus Vance** *(dual-rate + `$200.00 USD` ND bonus)* | `50.0` | `10.0` | `$28.32 USD` | `$1,557.60 USD` | `$31.60 USD` |
| **Elena Morales** *(dual-rate + monthly ND bonus alloc.)* | `49.5` | `9.5` | `$29.34 USD` | `$1,591.88 USD` | `$25.38 USD` |
| **Devon Brooks** *(dual-rate + shift diff + ND bonus)* | `46.0` | `6.0` | `$25.15 USD` | `$1,232.46 USD` | `$19.96 USD` |
| **Priya Nair** *(discretionary `$250.00 USD` excluded)* | `45.0` | `5.0` | `$23.60 USD` | `$1,371.00 USD` | `$6.50 USD` |
| **Carlos Mendez** *(40.0h straight, no OT)* | `40.0` | `0.0` | `$27.50 USD` | `$1,100.00 USD` | `$0.00 USD` |
| **Hannah Abbott** *(dual-rate + `$180.00 USD` ND bonus)* | `52.0` | `12.0` | `$29.23 USD` | `$1,695.38 USD` | `$37.38 USD` |
| **Workweek Totals (`6` Employees)** | **`282.5`** | **`42.5`** | — | **`$8,548.32 USD`** | **`$120.82 USD`** |

- Naive Flat-Rate Gross Payroll: `$8,427.50 USD` vs. Compliant Gross Payroll: `$8,548.32 USD`
- Underpayment Exposure (`1x`): `$120.82 USD` | DOL `2x` Liquidated Damages Reference: `$241.64 USD`

## Programmatic Node.js API

```javascript
const flsa = require("./src/index.js");

const parsed = flsa.parseShiftsCsv(flsa.DEMO_CSV.join("\n"));
const audit = flsa.calculatePayroll(parsed.shifts, parsed.bonuses, flsa.DEFAULT_RULES.federal_flsa);
console.log(audit.totals.exposure_usd.toFixed(2)); // 120.82
```

## Browser Tool & Offline Pack (Explicit USD)

| Edition | Pricing (One-Time USD) | Included Capabilities |
| :--- | :--- | :--- |
| **MIT Open-Source CLI (`this repo`)** | `$0.00 USD` | RFC-4180 CSV parser, 5 jurisdiction presets, bonus true-up math, audit memo & CSV export |
| **Local Browser Auditor** | `$0.00 USD` | Interactive shift/bonus editor, local rule-preset switching, offline browser calculations (`connect-src 'none'`) |
| **Payroll Audit Workbook Pack** | `$49.00 USD` | Multi-week Excel reconciliation workbook, custom state rule JSONs, and compliance documentation |

- Launch the browser auditor or inspect the Workbook Pack: [https://tools.universomaoai.com/tools/flsa-overtime-audit/](https://tools.universomaoai.com/tools/flsa-overtime-audit/)

## License

MIT License. See [LICENSE](./LICENSE).
