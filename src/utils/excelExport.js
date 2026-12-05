/**
 * Excel reports (SheetJS API via xlsx-js-style, which adds cell styling).
 *
 *  - Monthly attendance report
 *  - Monthly payroll report (clearly labelled FINAL or PREVIEW)
 *  - Complete monthly report (summary + attendance + payroll)
 *
 * The SheetJS community build ignores frozen panes, so after writing the
 * workbook we add <pane> elements to each sheet with the bundled zip tool.
 */
import * as XLSX from 'xlsx-js-style';
import { format } from 'date-fns';
import { datesInMonth, monthLabel, parseDate } from './dateHelpers.js';
import { attendancePercent } from './salaryCalculator.js';
import { PAYROLL_STATE_META, STATUS_BY_VALUE } from '../lib/constants.js';

// ---- styles ---------------------------------------------------------------
const BORDER = { style: 'thin', color: { rgb: 'E2E8F0' } };
const BORDERS = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER };
const S = {
  title: { font: { bold: true, sz: 14, color: { rgb: '0F172A' } } },
  subtitle: { font: { sz: 10, color: { rgb: '64748B' } } },
  badgeFinal: { font: { bold: true, sz: 11, color: { rgb: '047857' } } },
  badgePreview: { font: { bold: true, sz: 11, color: { rgb: 'B45309' } } },
  header: { font: { bold: true, color: { rgb: '1E293B' } }, fill: { fgColor: { rgb: 'DBEAFE' } }, border: BORDERS, alignment: { vertical: 'center', horizontal: 'center', wrapText: true } },
  headerLeft: { font: { bold: true, color: { rgb: '1E293B' } }, fill: { fgColor: { rgb: 'DBEAFE' } }, border: BORDERS, alignment: { vertical: 'center', horizontal: 'left', wrapText: true } },
  cell: { border: BORDERS, alignment: { vertical: 'center' } },
  center: { border: BORDERS, alignment: { horizontal: 'center', vertical: 'center' } },
  total: { font: { bold: true }, fill: { fgColor: { rgb: 'F1F5F9' } }, border: BORDERS },
  label: { font: { bold: true, color: { rgb: '334155' } } },
  warn: { border: BORDERS, font: { color: { rgb: 'B45309' } } }
};
const STATUS_FILL = {
  present: 'D1FAE5', absent: 'FFE4E6', leave: 'DBEAFE', half_day: 'FFEDD5', weekly_off: 'E2E8F0', holiday: 'EDE9FE'
};
// Indian digit grouping (₹1,23,45,678.90)
export const INR_FORMAT = '[>=10000000]"₹"##\\,##\\,##\\,##0.00;[>=100000]"₹"##\\,##\\,##0.00;"₹"##,##0.00';
const DAYS_FORMAT = '0.##';
const PCT_FORMAT = '0.0"%"';

const cell = (v, s, z) => {
  if (v === null || v === undefined || v === '') return { v: '', t: 's', s };
  if (typeof v === 'number') return { v, t: 'n', s, z };
  return { v: String(v), t: 's', s };
};

function sheetFromRows(rows, cols, merges = []) {
  const ws = {};
  let maxC = 0;
  rows.forEach((row, r) => {
    row.forEach((c, ci) => {
      if (c === undefined) return;
      ws[XLSX.utils.encode_cell({ r, c: ci })] = c;
      maxC = Math.max(maxC, ci);
    });
  });
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(rows.length - 1, 0), c: maxC } });
  ws['!cols'] = cols.map((w) => ({ wch: w }));
  ws['!merges'] = merges;
  return ws;
}

/** Summary line below a table: label across columns A–B (merged), value in C. */
function summaryRow(rows, label, value) {
  rows.push([label, cell('', S.cell), value]);
  (rows.summaryRows ||= []).push(rows.length - 1);
}
const summaryMerges = (rows) => (rows.summaryRows || []).map((r) => ({ s: { r, c: 0 }, e: { r, c: 1 } }));

const generatedLine = (settings) => `${settings.company_name} · Generated ${format(new Date(), 'dd MMM yyyy, h:mm a')}`;

// ---- attendance -----------------------------------------------------------
/**
 * @param {object} data  { year, month, employees, attendance } from loadMonth()
 * @param {object} settings company settings
 * @param {string} today  'YYYY-MM-DD' (days after today are left blank)
 */
export function buildAttendanceSheet(data, settings, today) {
  const { year, month, employees, attendance } = data;
  const dates = datesInMonth(year, month);
  const byKey = new Map(attendance.map((r) => [`${r.employee_id}|${r.attendance_date}`, r]));
  const fixed = ['Employee ID', 'Employee Name', 'Department', 'Designation'];
  const totals = ['Present', 'Absent', 'Leave', 'Half Days', 'Weekly Offs', 'Holidays', 'Not Marked', 'Attendance %'];
  const header = [...fixed, ...dates.map((d) => format(parseDate(d), 'd MMM')), ...totals];
  const width = header.length;

  const rows = [
    [cell(`Monthly Attendance Report: ${monthLabel(year, month)}`, S.title)],
    [cell(generatedLine(settings), S.subtitle)],
    [cell('Codes: P Present · A Absent · L Leave · H Half day · W Weekly off · O Holiday · ? Not marked · – Not employed. Attendance % = (present + ½ × half days) ÷ (present + absent + leave + half days).', S.subtitle)],
    header.map((h, i) => cell(h, i < 2 ? S.headerLeft : S.header))
  ];

  const sum = { present: 0, absent: 0, leave: 0, half_day: 0, weekly_off: 0, holiday: 0, missing: 0 };
  for (const e of employees) {
    const c = { present: 0, absent: 0, leave: 0, half_day: 0, weekly_off: 0, holiday: 0, missing: 0 };
    const dayCells = dates.map((d) => {
      const employed = d >= e.joining_date && (!e.employment_end_date || d <= e.employment_end_date);
      if (!employed) return cell('–', { ...S.center, font: { color: { rgb: 'CBD5E1' } } });
      if (d > today) return cell('', S.center);
      const r = byKey.get(`${e.id}|${d}`);
      if (!r) { c.missing += 1; return cell('?', { ...S.center, font: { bold: true, color: { rgb: 'B45309' } }, fill: { fgColor: { rgb: 'FEF3C7' } } }); }
      c[r.status] += 1;
      const label = STATUS_BY_VALUE[r.status].short + (r.status === 'leave' && r.leave_pay_status !== 'pending' ? (r.leave_pay_status === 'paid' ? '·P' : '·U') : '');
      return cell(label, { ...S.center, fill: { fgColor: { rgb: STATUS_FILL[r.status] } } });
    });
    Object.keys(sum).forEach((k) => { sum[k] += c[k]; });
    const pct = attendancePercent({ present: c.present, half: c.half_day, absent: c.absent, leave: c.leave });
    rows.push([
      cell(e.employee_code, S.cell), cell(e.full_name, S.cell), cell(e.department, S.cell), cell(e.designation, S.cell),
      ...dayCells,
      cell(c.present, S.center), cell(c.absent, S.center), cell(c.leave, S.center), cell(c.half_day, S.center),
      cell(c.weekly_off, S.center), cell(c.holiday, S.center), cell(c.missing, c.missing ? { ...S.center, font: { bold: true, color: { rgb: 'B45309' } } } : S.center),
      cell(pct ?? '', S.center, PCT_FORMAT)
    ]);
  }

  const totalPct = attendancePercent({ present: sum.present, half: sum.half_day, absent: sum.absent, leave: sum.leave });
  rows.push([
    cell('Total', S.total), cell(`${employees.length} employees`, S.total), cell('', S.total), cell('', S.total),
    ...dates.map(() => cell('', S.total)),
    cell(sum.present, S.total), cell(sum.absent, S.total), cell(sum.leave, S.total), cell(sum.half_day, S.total),
    cell(sum.weekly_off, S.total), cell(sum.holiday, S.total), cell(sum.missing, S.total), cell(totalPct ?? '', S.total, PCT_FORMAT)
  ]);
  rows.push([]);
  rows.push([cell('Summary', S.label)]);
  summaryRow(rows, cell('Total employees', S.cell), cell(employees.length, S.cell));
  summaryRow(rows, cell('Days in month', S.cell), cell(dates.length, S.cell));
  summaryRow(rows, cell('Overall attendance %', S.cell), cell(totalPct ?? '', S.cell, PCT_FORMAT));
  summaryRow(rows, cell('Days not yet marked', S.cell), cell(sum.missing, sum.missing ? S.warn : S.cell));

  const cols = [12, 24, 16, 18, ...dates.map(() => 7), 9, 9, 8, 10, 11, 9, 11, 13];
  const merges = [...[0, 1, 2].map((r) => ({ s: { r, c: 0 }, e: { r, c: Math.min(width - 1, 20) } })), ...summaryMerges(rows)];
  const ws = sheetFromRows(rows, cols, merges);
  ws['!rows'] = [{ hpt: 22 }, {}, {}, { hpt: 30 }];
  return { name: 'Attendance', ws, freeze: { rows: 4, cols: 2 }, summary: { ...sum, employees: employees.length, pct: totalPct } };
}

// ---- payroll --------------------------------------------------------------
/**
 * @param {object[]} lines from buildPayrollLines()
 */
export function buildPayrollSheet({ year, month, lines }, settings) {
  const finalCount = lines.filter((l) => l.state === 'finalized').length;
  const allFinal = lines.length > 0 && finalCount === lines.length;
  const header = [
    'Employee ID', 'Employee Name', 'Department', 'Monthly Base Salary', 'Daily Salary', 'Days Employed', 'Payable Base',
    'Present Days', 'Absent Days', 'Leave Days', 'Unpaid Leave Days', 'Leave Pay Pending', 'Half Days', 'Weekly Offs', 'Holidays',
    'Unpaid Deductions', 'Half-Day Deductions', 'Other Deductions', 'Additional Allowances', 'Salary Till Date', 'Final Net Salary', 'Payroll Status', 'Notes'
  ];
  const money = new Set([3, 4, 6, 15, 16, 17, 18, 19, 20]);
  const rows = [
    [cell(`Monthly Payroll Report: ${monthLabel(year, month)}`, S.title)],
    [cell(allFinal ? 'FINAL: every salary on this sheet is finalized' : `PREVIEW, NOT FINAL: ${finalCount} of ${lines.length} salaries finalized. Rows marked “Preview” may still change.`, allFinal ? S.badgeFinal : S.badgePreview)],
    [cell(`${generatedLine(settings)} · Fixed 30-day method: daily salary = monthly salary ÷ ${settings.payroll_divisor || 30}; full month = full salary; partial month = daily salary × days employed (max 30). Salary till date = daily salary × days marked present, weekly off, holiday or paid leave (½ for half days), before allowances and other deductions.`, S.subtitle)],
    header.map((h, i) => cell(h, i < 3 ? S.headerLeft : S.header))
  ];

  const tot = { base: 0, payable: 0, unpaid: 0, half: 0, other: 0, allow: 0, earned: 0, net: 0, netFinal: 0 };
  for (const l of lines) {
    const c = l.calc;
    const status = l.state === 'finalized' ? 'Finalized' : `Preview: ${PAYROLL_STATE_META[l.state]?.label ?? l.state}`;
    const notes = [
      l.record?.adjustment_reason,
      l.state === 'incomplete' ? `${c.missing_days} day(s) without attendance` : null,
      l.state === 'leave_pending' ? `${c.pending_leave_days} leave day(s) awaiting pay decision (not deducted)` : null,
      l.state === 'finalized' && l.drifted ? 'Attendance changed after finalization' : null
    ].filter(Boolean).join('; ');
    const rowStyle = l.state === 'finalized' ? S.cell : { ...S.cell, fill: { fgColor: { rgb: 'FFFBEB' } } };
    const vals = [
      l.employee.employee_code, l.employee.full_name, l.employee.department, c.base_salary, c.daily_salary, c.eligible_days, c.payable_base,
      c.present_days, c.absent_days, c.leave_days, c.unpaid_leave_days, c.pending_leave_days, c.half_days, c.weekly_offs, c.holidays,
      c.unpaid_deduction, c.half_day_deduction, c.other_deductions, c.allowances, c.earned_to_date, c.net_salary, status, notes
    ];
    rows.push(vals.map((v, i) => cell(v, i === 20 ? { ...rowStyle, font: { bold: true } } : rowStyle, money.has(i) ? INR_FORMAT : (i >= 5 && i <= 14 ? DAYS_FORMAT : undefined))));
    tot.base += c.base_salary; tot.payable += c.payable_base; tot.unpaid += c.unpaid_deduction; tot.half += c.half_day_deduction;
    tot.other += c.other_deductions; tot.allow += c.allowances; tot.earned += c.earned_to_date; tot.net += c.net_salary;
    if (l.state === 'finalized') tot.netFinal += c.net_salary;
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  const totalRow = Array.from({ length: header.length }, () => cell('', S.total));
  totalRow[0] = cell('Total', S.total);
  totalRow[1] = cell(`${lines.length} employees`, S.total);
  [[3, tot.base], [6, tot.payable], [15, tot.unpaid], [16, tot.half], [17, tot.other], [18, tot.allow], [19, tot.earned], [20, tot.net]]
    .forEach(([i, v]) => { totalRow[i] = cell(r2(v), S.total, INR_FORMAT); });
  rows.push(totalRow);
  rows.push([]);
  rows.push([cell('Summary', S.label)]);
  summaryRow(rows, cell('Total employees', S.cell), cell(lines.length, S.cell));
  summaryRow(rows, cell('Finalized salaries', S.cell), cell(finalCount, S.cell));
  summaryRow(rows, cell('Not finalized (preview)', S.cell), cell(lines.length - finalCount, lines.length - finalCount ? S.warn : S.cell));
  summaryRow(rows, cell('Total payroll (finalized only)', S.cell), cell(r2(tot.netFinal), S.cell, INR_FORMAT));
  summaryRow(rows, cell(allFinal ? 'Total payroll amount' : 'Total payroll incl. preview rows', S.cell), cell(r2(tot.net), allFinal ? S.cell : S.warn, INR_FORMAT));

  const cols = [12, 24, 16, 15, 12, 9, 14, 9, 9, 9, 10, 10, 9, 9, 9, 14, 14, 14, 14, 15, 16, 28, 40];
  const merges = [...[0, 1, 2].map((r) => ({ s: { r, c: 0 }, e: { r, c: 14 } })), ...summaryMerges(rows)];
  const ws = sheetFromRows(rows, cols, merges);
  ws['!rows'] = [{ hpt: 22 }, {}, {}, { hpt: 32 }];
  return { name: 'Payroll', ws, freeze: { rows: 4, cols: 2 }, allFinal, totals: { ...tot, finalCount, employees: lines.length } };
}

// ---- summary --------------------------------------------------------------
export function buildSummarySheet({ year, month }, settings, att, pay) {
  const rows = [
    [cell(`${settings.company_name}: Monthly Report`, S.title)],
    [cell(monthLabel(year, month), { font: { bold: true, sz: 12 } })],
    [cell(pay.allFinal ? 'FINAL: payroll for every employee is finalized' : 'PREVIEW, NOT FINAL: some salaries are not finalized yet', pay.allFinal ? S.badgeFinal : S.badgePreview)],
    [cell(generatedLine(settings), S.subtitle)],
    [],
    [cell('Payroll', S.headerLeft), cell('', S.header)],
    [cell('Employees on payroll', S.cell), cell(pay.totals.employees, S.cell)],
    [cell('Finalized', S.cell), cell(pay.totals.finalCount, S.cell)],
    [cell('Not finalized', S.cell), cell(pay.totals.employees - pay.totals.finalCount, S.cell)],
    [cell('Gross payable base', S.cell), cell(Math.round(pay.totals.payable * 100) / 100, S.cell, INR_FORMAT)],
    [cell('Attendance deductions', S.cell), cell(Math.round((pay.totals.unpaid + pay.totals.half) * 100) / 100, S.cell, INR_FORMAT)],
    [cell('Other deductions', S.cell), cell(Math.round(pay.totals.other * 100) / 100, S.cell, INR_FORMAT)],
    [cell('Additional allowances', S.cell), cell(Math.round(pay.totals.allow * 100) / 100, S.cell, INR_FORMAT)],
    [cell(pay.allFinal ? 'Total payroll amount' : 'Total payroll (incl. preview)', S.total), cell(Math.round(pay.totals.net * 100) / 100, S.total, INR_FORMAT)],
    [cell('Total payroll (finalized only)', S.cell), cell(Math.round(pay.totals.netFinal * 100) / 100, S.cell, INR_FORMAT)],
    [],
    [cell('Attendance', S.headerLeft), cell('', S.header)],
    [cell('Employees', S.cell), cell(att.summary.employees, S.cell)],
    [cell('Present days', S.cell), cell(att.summary.present, S.cell)],
    [cell('Absent days', S.cell), cell(att.summary.absent, S.cell)],
    [cell('Leave days', S.cell), cell(att.summary.leave, S.cell)],
    [cell('Half days', S.cell), cell(att.summary.half_day, S.cell)],
    [cell('Weekly offs', S.cell), cell(att.summary.weekly_off, S.cell)],
    [cell('Holidays', S.cell), cell(att.summary.holiday, S.cell)],
    [cell('Days not marked', S.cell), cell(att.summary.missing, att.summary.missing ? S.warn : S.cell)],
    [cell('Overall attendance %', S.cell), cell(att.summary.pct ?? '', S.cell, PCT_FORMAT)]
  ];
  const ws = sheetFromRows(rows, [34, 20], [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }]);
  return { name: 'Summary', ws, freeze: null };
}

// ---- writing --------------------------------------------------------------
/** Build the .xlsx bytes, including frozen panes. */
export function workbookBytes(sheets) {
  const wb = XLSX.utils.book_new();
  sheets.forEach((s) => XLSX.utils.book_append_sheet(wb, s.ws, s.name));
  const data = XLSX.write(wb, { bookType: 'xlsx', type: 'array', compression: true });
  if (!sheets.some((s) => s.freeze)) return new Uint8Array(data);

  const cfb = XLSX.CFB.read(new Uint8Array(data), { type: 'array' });
  sheets.forEach((s, i) => {
    if (!s.freeze) return;
    const idx = cfb.FullPaths.findIndex((p) => p.endsWith(`xl/worksheets/sheet${i + 1}.xml`));
    if (idx < 0) return;
    const entry = cfb.FileIndex[idx];
    const xml = new TextDecoder().decode(entry.content);
    const { rows, cols } = s.freeze;
    const topLeft = XLSX.utils.encode_cell({ r: rows, c: cols });
    const pane = cols && rows ? 'bottomRight' : rows ? 'bottomLeft' : 'topRight';
    const paneXml = `<pane${cols ? ` xSplit="${cols}"` : ''}${rows ? ` ySplit="${rows}"` : ''} topLeftCell="${topLeft}" activePane="${pane}" state="frozen"/><selection pane="${pane}" activeCell="${topLeft}" sqref="${topLeft}"/>`;
    const patched = xml.replace(/<sheetView([^>]*?)\/>/, `<sheetView$1>${paneXml}</sheetView>`);
    entry.content = new TextEncoder().encode(patched);
    entry.size = entry.content.length;
  });
  return new Uint8Array(XLSX.CFB.write(cfb, { fileType: 'zip', type: 'array' }));
}

export function downloadWorkbook(sheets, filename) {
  const bytes = workbookBytes(sheets);
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const slug = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
export const filenames = {
  attendance: (y, m) => `HR-Desk_Attendance_${slug(y, m)}.xlsx`,
  payroll: (y, m, final) => `HR-Desk_Payroll_${slug(y, m)}_${final ? 'FINAL' : 'PREVIEW'}.xlsx`,
  complete: (y, m, final) => `HR-Desk_Monthly-Report_${slug(y, m)}_${final ? 'FINAL' : 'PREVIEW'}.xlsx`
};
