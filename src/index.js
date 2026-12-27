/* L2S-13: US FLSA Weighted-Average Overtime & Nondiscretionary Bonus Engine
 * Pure client-side calculation module (zero network, zero external deps).
 * Implements DOL 29 CFR 778.115 (weighted-average regular rate),
 * 29 CFR 778.209 (nondiscretionary bonus allocation & OT true-up),
 * 29 CFR 778.211 (discretionary bonus exclusion), and editable state rules.
 */
(function (root) {
  "use strict";

  var DEFAULT_RULES = {
    federal_flsa: {
      id: "federal_flsa",
      name: "Federal FLSA (29 CFR 778)",
      weekly_ot_threshold: 40,
      weekly_ot_multiplier: 1.5,
      daily_ot_threshold: null,
      daily_ot_multiplier: 1.5,
      daily_dt_threshold: null,
      daily_dt_multiplier: 2.0,
      seventh_day_ot_threshold: null,
      seventh_day_ot_multiplier: 1.5,
      seventh_day_dt_threshold: null,
      seventh_day_dt_multiplier: 2.0,
      pyramid_daily_into_weekly: false,
      notes: "Standard Federal FLSA: hours over 40 in a workweek at 1.5x regular rate."
    },
    california: {
      id: "california",
      name: "California (Labor Code Sec. 510)",
      weekly_ot_threshold: 40,
      weekly_ot_multiplier: 1.5,
      daily_ot_threshold: 8,
      daily_ot_multiplier: 1.5,
      daily_dt_threshold: 12,
      daily_dt_multiplier: 2.0,
      seventh_day_ot_threshold: 0,
      seventh_day_ot_multiplier: 1.5,
      seventh_day_dt_threshold: 8,
      seventh_day_dt_multiplier: 2.0,
      pyramid_daily_into_weekly: false,
      notes: "CA non-exempt default: >8h/day at 1.5x, >12h/day at 2.0x, >40 regular hrs/wk at 1.5x, 7th consecutive day first 8h at 1.5x and >8h at 2.0x (anti-pyramiding applied)."
    },
    colorado: {
      id: "colorado",
      name: "Colorado (COMPS Order)",
      weekly_ot_threshold: 40,
      weekly_ot_multiplier: 1.5,
      daily_ot_threshold: 12,
      daily_ot_multiplier: 1.5,
      daily_dt_threshold: null,
      daily_dt_multiplier: 2.0,
      seventh_day_ot_threshold: null,
      seventh_day_ot_multiplier: 1.5,
      seventh_day_dt_threshold: null,
      seventh_day_dt_multiplier: 2.0,
      pyramid_daily_into_weekly: false,
      notes: "Colorado: hours over 12 per workday or over 40 per workweek paid at 1.5x (whichever yields greater OT, no pyramiding)."
    },
    nevada: {
      id: "nevada",
      name: "Nevada (NRS 608.018)",
      weekly_ot_threshold: 40,
      weekly_ot_multiplier: 1.5,
      daily_ot_threshold: 8,
      daily_ot_multiplier: 1.5,
      daily_dt_threshold: null,
      daily_dt_multiplier: 2.0,
      seventh_day_ot_threshold: null,
      seventh_day_ot_multiplier: 1.5,
      seventh_day_dt_threshold: null,
      seventh_day_dt_multiplier: 2.0,
      pyramid_daily_into_weekly: false,
      notes: "Nevada: >8h/day at 1.5x applies when employee earns under 1.5x state minimum wage; otherwise >40h/wk at 1.5x. Edit threshold in JSON if exempt from daily rule."
    },
    alaska: {
      id: "alaska",
      name: "Alaska (AS 23.10.060)",
      weekly_ot_threshold: 40,
      weekly_ot_multiplier: 1.5,
      daily_ot_threshold: 8,
      daily_ot_multiplier: 1.5,
      daily_dt_threshold: null,
      daily_dt_multiplier: 2.0,
      seventh_day_ot_threshold: null,
      seventh_day_ot_multiplier: 1.5,
      seventh_day_dt_threshold: null,
      seventh_day_dt_multiplier: 2.0,
      pyramid_daily_into_weekly: false,
      notes: "Alaska: >8h/day or >40h/wk paid at 1.5x (standard statutory rule; review small-employer exemptions)."
    }
  };

  var DEMO_CSV = [
    "employee_id,employee_name,workweek,date,role,hours,rate,shift_diff,bonus,bonus_type,bonus_period,bonus_weeks",
    "EMP-101,Marcus Vance,2026-12-07,2026-12-07,Warehouse Lead,8.0,$22.00 USD,$0.00 USD,,,,",
    "EMP-101,Marcus Vance,2026-12-07,2026-12-08,Warehouse Lead,8.0,$22.00 USD,$0.00 USD,$200.00 USD,nondiscretionary,weekly,1",
    "EMP-101,Marcus Vance,2026-12-07,2026-12-09,Warehouse Lead,8.0,$22.00 USD,$0.00 USD,,,,",
    "EMP-101,Marcus Vance,2026-12-07,2026-12-10,Forklift Operator,10.0,$26.00 USD,$0.00 USD,,,,",
    "EMP-101,Marcus Vance,2026-12-07,2026-12-11,Forklift Operator,10.0,$26.00 USD,$0.00 USD,,,,",
    "EMP-101,Marcus Vance,2026-12-07,2026-12-12,Forklift Operator,6.0,$26.00 USD,$2.00 USD,,,,",
    "EMP-102,Elena Morales,2026-12-07,2026-12-07,Clinic Intake,8.0,$24.00 USD,$0.00 USD,$400.00 USD,nondiscretionary,monthly,4",
    "EMP-102,Elena Morales,2026-12-07,2026-12-08,Charge Nurse Support,13.5,$31.00 USD,$0.00 USD,,,,",
    "EMP-102,Elena Morales,2026-12-07,2026-12-09,Clinic Intake,10.0,$24.00 USD,$0.00 USD,,,,",
    "EMP-102,Elena Morales,2026-12-07,2026-12-10,Charge Nurse Support,10.0,$31.00 USD,$0.00 USD,,,,",
    "EMP-102,Elena Morales,2026-12-07,2026-12-11,Clinic Intake,8.0,$24.00 USD,$0.00 USD,,,,",
    "EMP-103,Devon Brooks,2026-12-07,2026-12-07,Banquet Server,6.0,$18.50 USD,$0.00 USD,$150.00 USD,nondiscretionary,weekly,1",
    "EMP-103,Devon Brooks,2026-12-07,2026-12-08,Banquet Server,6.0,$18.50 USD,$0.00 USD,,,,",
    "EMP-103,Devon Brooks,2026-12-07,2026-12-09,Shift Lead,6.0,$24.50 USD,$1.50 USD,,,,",
    "EMP-103,Devon Brooks,2026-12-07,2026-12-10,Shift Lead,6.0,$24.50 USD,$1.50 USD,,,,",
    "EMP-103,Devon Brooks,2026-12-07,2026-12-11,Banquet Server,6.0,$18.50 USD,$0.00 USD,,,,",
    "EMP-103,Devon Brooks,2026-12-07,2026-12-12,Shift Lead,7.0,$24.50 USD,$1.50 USD,,,,",
    "EMP-103,Devon Brooks,2026-12-07,2026-12-13,Banquet Server,9.0,$18.50 USD,$1.50 USD,,,,",
    "EMP-104,Priya Nair,2026-12-07,2026-12-07,Cold-Chain Receiver,9.0,$21.00 USD,$0.00 USD,$250.00 USD,discretionary,weekly,1",
    "EMP-104,Priya Nair,2026-12-07,2026-12-08,Cold-Chain Receiver,9.0,$21.00 USD,$0.00 USD,,,,",
    "EMP-104,Priya Nair,2026-12-07,2026-12-09,Reefer Tech,9.0,$27.50 USD,$0.00 USD,,,,",
    "EMP-104,Priya Nair,2026-12-07,2026-12-10,Reefer Tech,9.0,$27.50 USD,$0.00 USD,,,,",
    "EMP-104,Priya Nair,2026-12-07,2026-12-11,Cold-Chain Receiver,9.0,$21.00 USD,$0.00 USD,,,,",
    "EMP-105,Carlos Mendez,2026-12-07,2026-12-07,Dispatch Coordinator,10.0,$25.00 USD,$2.50 USD,,,,",
    "EMP-105,Carlos Mendez,2026-12-07,2026-12-08,Dispatch Coordinator,10.0,$25.00 USD,$2.50 USD,,,,",
    "EMP-105,Carlos Mendez,2026-12-07,2026-12-09,Dispatch Coordinator,10.0,$25.00 USD,$2.50 USD,,,,",
    "EMP-105,Carlos Mendez,2026-12-07,2026-12-10,Dispatch Coordinator,10.0,$25.00 USD,$2.50 USD,,,,",
    "EMP-106,Hannah Abbott,2026-12-07,2026-12-07,Inventory Auditor,10.0,$23.00 USD,$0.00 USD,$180.00 USD,nondiscretionary,weekly,1",
    "EMP-106,Hannah Abbott,2026-12-07,2026-12-08,Safety Inspector,14.0,$29.00 USD,$0.00 USD,,,,",
    "EMP-106,Hannah Abbott,2026-12-07,2026-12-09,Inventory Auditor,9.0,$23.00 USD,$0.00 USD,,,,",
    "EMP-106,Hannah Abbott,2026-12-07,2026-12-10,Safety Inspector,10.0,$29.00 USD,$0.00 USD,,,,",
    "EMP-106,Hannah Abbott,2026-12-07,2026-12-11,Inventory Auditor,9.0,$23.00 USD,$0.00 USD,,,,"
  ];

  function cloneRules(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function round2(n) {
    return Math.round((Number(n) + (n >= 0 ? 1e-12 : -1e-12)) * 100) / 100;
  }

  function round4(n) {
    return Math.round((Number(n) + (n >= 0 ? 1e-12 : -1e-12)) * 10000) / 10000;
  }

  function parseNumber(val, fallback) {
    if (typeof val === "number") return isFinite(val) ? val : (fallback || 0);
    var s = String(val === undefined || val === null ? "" : val).trim();
    if (!s) return fallback || 0;
    s = s.replace(/[$,\s]/g, "").replace(/USD$/i, "").trim();
    var n = Number(s);
    return isFinite(n) ? n : (fallback || 0);
  }

  function parseCsvRfc4180(rawText) {
    var src = String(rawText || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    var rows = [], row = [], cur = "", inQ = false, i, ch;
    for (i = 0; i < src.length; i++) {
      ch = src[i];
      if (inQ) {
        if (ch === '"' && src[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQ = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQ = true;
      } else if (ch === ",") {
        row.push(cur);
        cur = "";
      } else if (ch === "\n") {
        row.push(cur);
        rows.push(row);
        row = [];
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.length || row.length) {
      row.push(cur);
      rows.push(row);
    }
    return rows.filter(function (r) {
      return r.some(function (c) { return String(c).trim() !== ""; });
    });
  }

  function normalizeHeader(h) {
    return String(h || "").replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  }

  function findCol(header, aliases) {
    for (var i = 0; i < aliases.length; i++) {
      var idx = header.indexOf(aliases[i]);
      if (idx >= 0) return idx;
    }
    return -1;
  }

  function parseShiftsCsv(csvText) {
    var rows = parseCsvRfc4180(csvText);
    if (!rows.length) return { shifts: [], bonuses: [], warnings: ["No CSV rows found."] };

    var header = rows[0].map(normalizeHeader);
    var cId = findCol(header, ["employee_id", "emp_id", "id"]);
    var cName = findCol(header, ["employee_name", "emp_name", "name", "employee"]);
    var cWeek = findCol(header, ["workweek", "week_start", "week", "pay_week"]);
    var cDate = findCol(header, ["date", "work_date", "shift_date"]);
    var cRole = findCol(header, ["role", "job", "job_title", "position", "classification"]);
    var cHours = findCol(header, ["hours", "hrs", "hours_worked", "total_hours"]);
    var cRate = findCol(header, ["rate", "base_rate", "hourly_rate", "pay_rate"]);
    var cDiff = findCol(header, ["shift_diff", "differential", "diff", "premium_rate"]);
    var cBonus = findCol(header, ["bonus", "bonus_amount", "nondiscretionary_bonus", "bonus_usd"]);
    var cBType = findCol(header, ["bonus_type", "type"]);
    var cBPeriod = findCol(header, ["bonus_period", "period"]);
    var cBWeeks = findCol(header, ["bonus_weeks", "alloc_weeks", "weeks"]);

    if (cHours < 0 || cRate < 0 || (cName < 0 && cId < 0)) {
      return {
        shifts: [],
        bonuses: [],
        warnings: ["Header must include employee_name (or employee_id), hours, and rate."]
      };
    }

    var shifts = [];
    var bonuses = [];
    var warnings = [];

    for (var r = 1; r < rows.length; r++) {
      var cols = rows[r];
      var name = cName >= 0 ? String(cols[cName] || "").trim() : "";
      var empId = cId >= 0 ? String(cols[cId] || "").trim() : "";
      if (!empId && name) empId = "EMP-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 16);
      if (!name && empId) name = empId;
      if (!empId && !name) {
        warnings.push("Row " + (r + 1) + " skipped: missing employee identifier.");
        continue;
      }

      var hours = parseNumber(cols[cHours], NaN);
      var rate = parseNumber(cols[cRate], NaN);
      if (!isFinite(hours) || hours <= 0) {
        warnings.push("Row " + (r + 1) + " skipped: invalid hours value.");
        continue;
      }
      if (!isFinite(rate) || rate < 0) {
        warnings.push("Row " + (r + 1) + " skipped: invalid rate value.");
        continue;
      }

      var diff = cDiff >= 0 ? parseNumber(cols[cDiff], 0) : 0;
      var workDate = cDate >= 0 ? String(cols[cDate] || "").trim() : "";
      var workweek = cWeek >= 0 ? String(cols[cWeek] || "").trim() : "";
      if (!workweek && workDate && /^\d{4}-\d{2}-\d{2}$/.test(workDate)) {
        workweek = weekStartMonday(workDate);
      }
      if (!workweek) workweek = "2026-12-07";
      if (!workDate) workDate = workweek;

      shifts.push({
        uid: "S-" + r + "-" + empId,
        employee_id: empId,
        employee_name: name,
        workweek: workweek,
        date: workDate,
        role: cRole >= 0 && String(cols[cRole] || "").trim() ? String(cols[cRole]).trim() : "General",
        hours: hours,
        rate: rate,
        shift_diff: diff >= 0 ? diff : 0
      });

      if (cBonus >= 0) {
        var bonusAmt = parseNumber(cols[cBonus], 0);
        if (bonusAmt > 0) {
          var bTypeRaw = cBType >= 0 ? String(cols[cBType] || "").trim().toLowerCase() : "nondiscretionary";
          var bType = bTypeRaw.indexOf("disc") === 0 ? "discretionary" : "nondiscretionary";
          var bPeriodRaw = cBPeriod >= 0 ? String(cols[cBPeriod] || "").trim().toLowerCase() : "weekly";
          var bPeriod = (bPeriodRaw === "monthly" || bPeriodRaw === "quarterly" || bPeriodRaw === "biweekly") ? bPeriodRaw : "weekly";
          var defaultWeeks = bPeriod === "monthly" ? 4 : (bPeriod === "quarterly" ? 13 : (bPeriod === "biweekly" ? 2 : 1));
          var bWeeks = cBWeeks >= 0 ? Math.max(1, parseNumber(cols[cBWeeks], defaultWeeks)) : defaultWeeks;
          bonuses.push({
            uid: "B-" + r + "-" + empId,
            employee_id: empId,
            employee_name: name,
            workweek: workweek,
            amount: bonusAmt,
            type: bType,
            period: bPeriod,
            weeks: bWeeks
          });
        }
      }
    }

    return { shifts: shifts, bonuses: bonuses, warnings: warnings };
  }

  function weekStartMonday(isoDate) {
    var ms = Date.parse(isoDate + "T00:00:00Z");
    if (isNaN(ms)) return isoDate;
    var d = new Date(ms);
    var day = d.getUTCDay(); // 0=Sun..6=Sat
    var offset = (day + 6) % 7;
    return new Date(ms - offset * 86400000).toISOString().slice(0, 10);
  }

  function isConsecutiveDayStreak(sortedDates) {
    if (sortedDates.length < 7) return {};
    var seventhDays = {};
    var streak = 1;
    var prevMs = Date.parse(sortedDates[0] + "T00:00:00Z");
    for (var i = 1; i < sortedDates.length; i++) {
      var curMs = Date.parse(sortedDates[i] + "T00:00:00Z");
      if (!isNaN(prevMs) && !isNaN(curMs) && Math.round((curMs - prevMs) / 86400000) === 1) {
        streak++;
      } else {
        streak = 1;
      }
      if (streak >= 7) {
        seventhDays[sortedDates[i]] = true;
      }
      prevMs = curMs;
    }
    return seventhDays;
  }

  function calculateGroup(groupShifts, groupBonuses, rule) {
    var r = rule || DEFAULT_RULES.federal_flsa;
    var weeklyThresh = r.weekly_ot_threshold !== null && r.weekly_ot_threshold !== undefined ? Number(r.weekly_ot_threshold) : 40;
    var weeklyMult = Number(r.weekly_ot_multiplier || 1.5);
    var dailyThresh = r.daily_ot_threshold !== null && r.daily_ot_threshold !== undefined ? Number(r.daily_ot_threshold) : null;
    var dailyMult = Number(r.daily_ot_multiplier || 1.5);
    var dailyDtThresh = r.daily_dt_threshold !== null && r.daily_dt_threshold !== undefined ? Number(r.daily_dt_threshold) : null;
    var dailyDtMult = Number(r.daily_dt_multiplier || 2.0);
    var seventhOtThresh = r.seventh_day_ot_threshold !== null && r.seventh_day_ot_threshold !== undefined ? Number(r.seventh_day_ot_threshold) : null;
    var seventhOtMult = Number(r.seventh_day_ot_multiplier || 1.5);
    var seventhDtThresh = r.seventh_day_dt_threshold !== null && r.seventh_day_dt_threshold !== undefined ? Number(r.seventh_day_dt_threshold) : null;
    var seventhDtMult = Number(r.seventh_day_dt_multiplier || 2.0);
    var pyramid = Boolean(r.pyramid_daily_into_weekly);

    var totalHours = 0;
    var straightEarnings = 0;
    var minBaseRate = Infinity;
    var maxEffRate = 0;
    var dayTotals = {};
    var shiftDetails = [];

    for (var i = 0; i < groupShifts.length; i++) {
      var s = groupShifts[i];
      var h = Number(s.hours || 0);
      var base = Number(s.rate || 0);
      var diff = Number(s.shift_diff || 0);
      var eff = base + diff;
      var lineEarn = h * eff;
      totalHours += h;
      straightEarnings += lineEarn;
      if (base < minBaseRate) minBaseRate = base;
      if (eff > maxEffRate) maxEffRate = eff;
      var dKey = s.date || "unknown";
      dayTotals[dKey] = (dayTotals[dKey] || 0) + h;
      shiftDetails.push({
        uid: s.uid,
        date: dKey,
        role: s.role || "General",
        hours: h,
        base_rate: base,
        shift_diff: diff,
        effective_rate: eff,
        straight_earnings: lineEarn
      });
    }
    if (!isFinite(minBaseRate)) minBaseRate = 0;

    var sortedDates = Object.keys(dayTotals).filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); }).sort();
    var seventhDayMap = isConsecutiveDayStreak(sortedDates);

    var dailyReg = 0;
    var dailyOt = 0;
    var dailyDt = 0;
    var seventhOt = 0;
    var seventhDt = 0;
    var dayBreakdown = [];

    Object.keys(dayTotals).sort().forEach(function (dKey) {
      var dh = dayTotals[dKey];
      var reg = dh, ot = 0, dt = 0;
      var isSeventh = Boolean(seventhDayMap[dKey]) && (seventhOtThresh !== null || seventhDtThresh !== null);

      if (isSeventh) {
        var sDtCap = seventhDtThresh !== null ? seventhDtThresh : Infinity;
        var sOtStart = seventhOtThresh !== null ? seventhOtThresh : 0;
        var dDt = Math.max(0, dh - sDtCap);
        var dOt = Math.max(0, Math.min(dh, sDtCap) - sOtStart);
        var dReg = Math.max(0, dh - dDt - dOt);
        reg = dReg;
        seventhOt += dOt;
        seventhDt += dDt;
        ot = dOt;
        dt = dDt;
      } else {
        var dtCap = dailyDtThresh !== null ? dailyDtThresh : Infinity;
        var otStart = dailyThresh !== null ? dailyThresh : Infinity;
        if (dh > dtCap) {
          dt = dh - dtCap;
        }
        if (dailyThresh !== null && dh > otStart) {
          ot = Math.max(0, Math.min(dh, dtCap) - otStart);
        } else if (dailyThresh === null && dailyDtThresh !== null && dh > dailyDtThresh) {
          ot = 0;
        }
        reg = Math.max(0, dh - ot - dt);
        dailyOt += ot;
        dailyDt += dt;
      }
      dailyReg += reg;
      dayBreakdown.push({
        date: dKey,
        hours: dh,
        is_seventh_day: isSeventh,
        regular_hours: reg,
        ot_hours: ot,
        dt_hours: dt
      });
    });

    var weeklyOnlyOt = 0;
    if (pyramid) {
      weeklyOnlyOt = Math.max(0, totalHours - weeklyThresh);
    } else {
      weeklyOnlyOt = Math.max(0, dailyReg - weeklyThresh);
    }

    var ot15Hours = dailyOt + seventhOt + weeklyOnlyOt;
    var dt20Hours = dailyDt + seventhDt;
    var straightHours = Math.max(0, totalHours - ot15Hours - dt20Hours);
    if (pyramid) {
      // keep display breakdown consistent if user toggles pyramiding manually
      straightHours = Math.max(0, dailyReg - weeklyOnlyOt);
    }

    var ndBonusAllocated = 0;
    var ndBonusRaw = 0;
    var discBonusAllocated = 0;
    var discBonusRaw = 0;
    var bonusDetails = [];

    for (var b = 0; b < groupBonuses.length; b++) {
      var bon = groupBonuses[b];
      var amt = Number(bon.amount || 0);
      var wks = Math.max(1, Number(bon.weeks || 1));
      var alloc = amt / wks;
      if (bon.type === "discretionary") {
        discBonusRaw += amt;
        discBonusAllocated += alloc;
      } else {
        ndBonusRaw += amt;
        ndBonusAllocated += alloc;
      }
      bonusDetails.push({
        uid: bon.uid,
        amount: amt,
        type: bon.type,
        period: bon.period || "weekly",
        weeks: wks,
        allocated_amount: alloc
      });
    }

    var regularRateBase = totalHours > 0 ? straightEarnings / totalHours : 0;
    var bonusRateAdd = totalHours > 0 ? ndBonusAllocated / totalHours : 0;
    var regularRateTotal = regularRateBase + bonusRateAdd;

    var ot15ExtraFactor = Math.max(0, weeklyMult - 1);
    var dt20ExtraFactor = Math.max(0, (dailyDtThresh !== null || seventhDtThresh !== null ? dailyDtMult : 2.0) - 1);
    // Use rule multipliers precisely per bucket
    var baseDailyOtPrem = dailyOt * regularRateBase * Math.max(0, dailyMult - 1);
    var baseSeventhOtPrem = seventhOt * regularRateBase * Math.max(0, seventhOtMult - 1);
    var baseWeeklyOtPrem = weeklyOnlyOt * regularRateBase * ot15ExtraFactor;
    var baseOt15Premium = baseDailyOtPrem + baseSeventhOtPrem + baseWeeklyOtPrem;

    var baseDailyDtPrem = dailyDt * regularRateBase * Math.max(0, dailyDtMult - 1);
    var baseSeventhDtPrem = seventhDt * regularRateBase * Math.max(0, seventhDtMult - 1);
    var baseDt20Premium = baseDailyDtPrem + baseSeventhDtPrem;

    var bonusOt15TrueUp = (dailyOt * Math.max(0, dailyMult - 1) + seventhOt * Math.max(0, seventhOtMult - 1) + weeklyOnlyOt * ot15ExtraFactor) * bonusRateAdd;
    var bonusDt20TrueUp = (dailyDt * Math.max(0, dailyDtMult - 1) + seventhDt * Math.max(0, seventhDtMult - 1)) * bonusRateAdd;

    var baseOtPremiumTotal = baseOt15Premium + baseDt20Premium;
    var bonusTrueUpTotal = bonusOt15TrueUp + bonusDt20TrueUp;
    var totalGrossPay = straightEarnings + ndBonusAllocated + discBonusAllocated + baseOtPremiumTotal + bonusTrueUpTotal;

    // Common software error baseline: lowest base rate, no shift diff weighting, no bonus regular-rate inclusion
    var wrongOt15Premium = (dailyOt * Math.max(0, dailyMult - 1) + seventhOt * Math.max(0, seventhOtMult - 1) + weeklyOnlyOt * ot15ExtraFactor) * minBaseRate;
    var wrongDt20Premium = (dailyDt * Math.max(0, dailyDtMult - 1) + seventhDt * Math.max(0, seventhDtMult - 1)) * minBaseRate;
    var wrongGrossPay = straightEarnings + ndBonusAllocated + discBonusAllocated + wrongOt15Premium + wrongDt20Premium;

    var weightedRateGapUsd = Math.max(0, baseOtPremiumTotal - (wrongOt15Premium + wrongDt20Premium));
    var bonusGapUsd = Math.max(0, bonusTrueUpTotal);
    var exposureUsd = Math.max(0, totalGrossPay - wrongGrossPay);

    var first = groupShifts[0];
    return {
      key: first.employee_id + "::" + first.workweek,
      employee_id: first.employee_id,
      employee_name: first.employee_name,
      workweek: first.workweek,
      shifts: shiftDetails,
      days: dayBreakdown,
      bonuses: bonusDetails,
      total_hours: totalHours,
      straight_hours: straightHours,
      daily_ot_hours: dailyOt,
      seventh_day_ot_hours: seventhOt,
      weekly_only_ot_hours: weeklyOnlyOt,
      daily_dt_hours: dailyDt,
      seventh_day_dt_hours: seventhDt,
      ot_15_hours: ot15Hours,
      dt_20_hours: dt20Hours,
      min_base_rate: minBaseRate,
      max_effective_rate: maxEffRate,
      straight_earnings: straightEarnings,
      nd_bonus_raw: ndBonusRaw,
      nd_bonus_allocated: ndBonusAllocated,
      disc_bonus_raw: discBonusRaw,
      disc_bonus_allocated: discBonusAllocated,
      regular_rate_base: regularRateBase,
      bonus_rate_add: bonusRateAdd,
      regular_rate_total: regularRateTotal,
      base_ot_15_premium: baseOt15Premium,
      base_dt_20_premium: baseDt20Premium,
      base_ot_premium_total: baseOtPremiumTotal,
      bonus_ot_15_trueup: bonusOt15TrueUp,
      bonus_dt_20_trueup: bonusDt20TrueUp,
      bonus_trueup_total: bonusTrueUpTotal,
      total_gross_pay: totalGrossPay,
      wrong_ot_premium_total: wrongOt15Premium + wrongDt20Premium,
      wrong_gross_pay: wrongGrossPay,
      weighted_rate_gap_usd: weightedRateGapUsd,
      bonus_gap_usd: bonusGapUsd,
      exposure_usd: exposureUsd,
      dol_2x_liquidated_risk_usd: exposureUsd * 2
    };
  }

  function calculatePayroll(shifts, bonuses, rule) {
    var groups = {};
    var order = [];
    (shifts || []).forEach(function (s) {
      var key = s.employee_id + "::" + s.workweek;
      if (!groups[key]) {
        groups[key] = { shifts: [], bonuses: [] };
        order.push(key);
      }
      groups[key].shifts.push(s);
    });
    (bonuses || []).forEach(function (b) {
      var key = b.employee_id + "::" + b.workweek;
      if (groups[key]) {
        groups[key].bonuses.push(b);
      }
    });

    var employees = order.map(function (k) {
      return calculateGroup(groups[k].shifts, groups[k].bonuses, rule);
    });

    var totals = {
      employee_count: employees.length,
      total_hours: 0,
      ot_15_hours: 0,
      dt_20_hours: 0,
      straight_earnings: 0,
      nd_bonus_allocated: 0,
      disc_bonus_allocated: 0,
      base_ot_premium_total: 0,
      bonus_trueup_total: 0,
      total_gross_pay: 0,
      wrong_gross_pay: 0,
      weighted_rate_gap_usd: 0,
      bonus_gap_usd: 0,
      exposure_usd: 0,
      dol_2x_liquidated_risk_usd: 0
    };

    employees.forEach(function (e) {
      totals.total_hours += e.total_hours;
      totals.ot_15_hours += e.ot_15_hours;
      totals.dt_20_hours += e.dt_20_hours;
      totals.straight_earnings += e.straight_earnings;
      totals.nd_bonus_allocated += e.nd_bonus_allocated;
      totals.disc_bonus_allocated += e.disc_bonus_allocated;
      totals.base_ot_premium_total += e.base_ot_premium_total;
      totals.bonus_trueup_total += e.bonus_trueup_total;
      totals.total_gross_pay += e.total_gross_pay;
      totals.wrong_gross_pay += e.wrong_gross_pay;
      totals.weighted_rate_gap_usd += e.weighted_rate_gap_usd;
      totals.bonus_gap_usd += e.bonus_gap_usd;
      totals.exposure_usd += e.exposure_usd;
      totals.dol_2x_liquidated_risk_usd += e.dol_2x_liquidated_risk_usd;
    });

    return { rule: cloneRules(rule || DEFAULT_RULES.federal_flsa), employees: employees, totals: totals };
  }

  function sanitizeCsvCell(val) {
    var s = String(val === undefined || val === null ? "" : val);
    // OWASP CSV Injection defense: neutralize leading formula triggers
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    if (/[",\n\r]/.test(s)) {
      s = '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function exportRegisterCsv(result) {
    var headers = [
      "employee_id", "employee_name", "workweek", "rule_profile",
      "total_hours", "straight_hours", "ot_1_5x_hours", "dt_2_0x_hours",
      "straight_earnings_usd", "nd_bonus_allocated_usd", "disc_bonus_excluded_usd",
      "regular_rate_pre_bonus_usd", "bonus_rate_addon_usd", "regular_rate_total_usd",
      "base_ot_premium_usd", "bonus_ot_trueup_usd", "total_gross_pay_usd",
      "flat_rate_wrong_gross_usd", "back_wage_exposure_usd", "dol_2x_risk_note_usd"
    ];
    var lines = [headers.join(",")];
    (result.employees || []).forEach(function (e) {
      var row = [
        e.employee_id, e.employee_name, e.workweek, result.rule.name,
        e.total_hours.toFixed(2), e.straight_hours.toFixed(2), e.ot_15_hours.toFixed(2), e.dt_20_hours.toFixed(2),
        round2(e.straight_earnings).toFixed(2), round2(e.nd_bonus_allocated).toFixed(2), round2(e.disc_bonus_allocated).toFixed(2),
        e.regular_rate_base.toFixed(4), e.bonus_rate_add.toFixed(4), e.regular_rate_total.toFixed(4),
        round2(e.base_ot_premium_total).toFixed(2), round2(e.bonus_trueup_total).toFixed(2), round2(e.total_gross_pay).toFixed(2),
        round2(e.wrong_gross_pay).toFixed(2), round2(e.exposure_usd).toFixed(2), round2(e.dol_2x_liquidated_risk_usd).toFixed(2)
      ];
      lines.push(row.map(sanitizeCsvCell).join(","));
    });
    return lines.join("\r\n");
  }

  function validateRuleJson(obj) {
    if (!obj || typeof obj !== "object") return { ok: false, error: "Rule JSON must be an object." };
    if (!obj.name || typeof obj.name !== "string") return { ok: false, error: "Missing string field: name." };
    var wt = Number(obj.weekly_ot_threshold);
    if (!isFinite(wt) || wt < 0) return { ok: false, error: "weekly_ot_threshold must be a non-negative number." };
    var wm = Number(obj.weekly_ot_multiplier);
    if (!isFinite(wm) || wm < 1) return { ok: false, error: "weekly_ot_multiplier must be >= 1.0." };
    var checkOpt = function (k) {
      if (obj[k] !== null && obj[k] !== undefined && obj[k] !== "") {
        var v = Number(obj[k]);
        if (!isFinite(v) || v < 0) return k + " must be null or a non-negative number.";
      }
      return null;
    };
    var err = checkOpt("daily_ot_threshold") || checkOpt("daily_dt_threshold") ||
      checkOpt("seventh_day_ot_threshold") || checkOpt("seventh_day_dt_threshold");
    if (err) return { ok: false, error: err };
    return { ok: true, rule: obj };
  }

  function formatUsd(val) {
    var n = Number(val);
    if (!isFinite(n)) n = 0;
    var parts = Math.abs(n).toFixed(2).split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (n < 0 ? "-" : "") + "$" + parts[0] + "." + parts[1] + " USD";
  }

  function buildAuditMemo(result, meta) {
    var m = meta || {};
    var company = m.company || "Payroll Department";
    var period = m.period || "Pay Period Under Review";
    var t = result.totals;
    var lines = [
      "MEMORANDUM: FLSA OVERTIME & NONDISCRETIONARY BONUS AUDIT SUMMARY",
      "Organization: " + company,
      "Period: " + period,
      "Rule Profile: " + result.rule.name,
      "Regulatory Basis: 29 CFR 778.115 (weighted-average regular rate), 29 CFR 778.209 (nondiscretionary bonus allocation), 29 CFR 778.211 (discretionary bonus exclusion)",
      "",
      "SUMMARY TOTALS",
      "- Employees Reviewed: " + t.employee_count,
      "- Total Hours Worked: " + t.total_hours.toFixed(2) + " hrs (1.5x OT: " + t.ot_15_hours.toFixed(2) + " hrs | 2.0x DT: " + t.dt_20_hours.toFixed(2) + " hrs)",
      "- Straight-Time Earnings: " + formatUsd(t.straight_earnings),
      "- Nondiscretionary Bonuses Allocated: " + formatUsd(t.nd_bonus_allocated),
      "- Discretionary Bonuses Excluded: " + formatUsd(t.disc_bonus_allocated),
      "- Base OT/DT Premium (weighted rate): " + formatUsd(t.base_ot_premium_total),
      "- Nondiscretionary Bonus OT/DT True-Up: " + formatUsd(t.bonus_trueup_total),
      "- Compliant Total Gross Pay: " + formatUsd(t.total_gross_pay),
      "- Flat-Rate / Bonus-Omitted Underpayment Exposure: " + formatUsd(t.exposure_usd),
      "- Note (29 USC Sec. 216(b) reference): Unpaid FLSA back wages may carry matching liquidated damages (up to " + formatUsd(t.dol_2x_liquidated_risk_usd) + ").",
      "",
      "EMPLOYEE DERIVATION SUMMARY"
    ];
    result.employees.forEach(function (e) {
      lines.push(
        "* " + e.employee_name + " (" + e.employee_id + ", week " + e.workweek + "): " +
        e.total_hours.toFixed(2) + "h | R_base=" + formatUsd(e.regular_rate_base) + "/h + BonusAdd=" + formatUsd(e.bonus_rate_add) + "/h => R_total=" + formatUsd(e.regular_rate_total) + "/h | " +
        "OT 1.5x=" + e.ot_15_hours.toFixed(2) + "h, DT 2.0x=" + e.dt_20_hours.toFixed(2) + "h | " +
        "True-Up=" + formatUsd(e.bonus_trueup_total) + " | Gross=" + formatUsd(e.total_gross_pay) + " | Exposure=" + formatUsd(e.exposure_usd)
      );
    });
    lines.push("");
    lines.push("Disclaimer: Informational calculation worksheet prepared locally in browser. Not legal, tax, or CPA advice. Verify state/local rules, collective bargaining agreements, and employee exemptions with qualified counsel before issuing payroll adjustments.");
    return lines.join("\n");
  }

  var api = {
    DEFAULT_RULES: DEFAULT_RULES,
    DEMO_CSV: DEMO_CSV,
    cloneRules: cloneRules,
    round2: round2,
    round4: round4,
    parseNumber: parseNumber,
    parseCsvRfc4180: parseCsvRfc4180,
    parseShiftsCsv: parseShiftsCsv,
    weekStartMonday: weekStartMonday,
    calculateGroup: calculateGroup,
    calculatePayroll: calculatePayroll,
    sanitizeCsvCell: sanitizeCsvCell,
    exportRegisterCsv: exportRegisterCsv,
    validateRuleJson: validateRuleJson,
    buildAuditMemo: buildAuditMemo,
    formatUsd: formatUsd
  };

  root.FLSAEngine = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
