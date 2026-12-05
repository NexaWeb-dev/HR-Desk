import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import * as XLSX from 'xlsx-js-style';
import { buildAttendanceSheet, buildPayrollSheet, buildSummarySheet, workbookBytes } from './excelExport.js';
import { buildPayrollLines } from '../services/reportService.js';
import { datesInMonth } from './dateHelpers.js';

const settings = { company_name: 'Acme Traders', payroll_divisor: 30 };
const emp = (id, code, name, salary, extra = {}) => ({ id, employee_code: code, full_name: name, department: 'Operations', designation: 'Staff', monthly_salary: salary, joining_date: '2020-01-01', employment_end_date: null, ...extra });
const employees = [emp('e1', 'EMP001', 'Rohit Sharma', '10000.00'), emp('e2', 'EMP002', 'Sahil Verma', '15000.00'), emp('e3', 'EMP003', 'Priya Nair', '12000.00')];
const dates = datesInMonth(2026, 11);
const plan = { e1: (i) => (i < 28 ? 'present' : 'absent'), e2: (i) => (i < 29 ? 'present' : 'half_day'), e3: (i) => (i < 28 ? 'present' : 'leave') };
const attendance = employees.flatMap((e) => dates.map((d, i) => {
  const status = plan[e.id](i);
  return { id: `${e.id}-${d}`, employee_id: e.id, attendance_date: d, status, leave_pay_status: status === 'leave' ? 'pending' : null };
}));

function build(payrollRows = []) {
  const data = { year: 2026, month: 11, employees, attendance, payrollRows };
  const lines = buildPayrollLines(data, 30);
  const att = buildAttendanceSheet(data, settings, '2026-12-05');
  const pay = buildPayrollSheet({ year: 2026, month: 11, lines }, settings);
  const sum = buildSummarySheet({ year: 2026, month: 11 }, settings, att, pay);
  return { lines, att, pay, sum, bytes: workbookBytes([sum, att, pay]) };
}

describe('excel reports', () => {
  it('writes a valid workbook with three sheets and frozen headers', () => {
    const { bytes } = build();
    if (process.env.XLSX_OUT) writeFileSync(process.env.XLSX_OUT, bytes);
    const wb = XLSX.read(bytes, { type: 'array' });
    expect(wb.SheetNames).toEqual(['Summary', 'Attendance', 'Payroll']);

    const cfb = XLSX.CFB.read(bytes, { type: 'array' });
    const xml = (n) => new TextDecoder().decode(cfb.FileIndex[cfb.FullPaths.findIndex((p) => p.endsWith(`sheet${n}.xml`))].content);
    expect(xml(1)).not.toContain('<pane');
    expect(xml(2)).toContain('<pane xSplit="2" ySplit="4" topLeftCell="C5" activePane="bottomRight" state="frozen"/>');
    expect(xml(3)).toContain('state="frozen"');
  });

  it('attendance sheet has every date, codes and totals', () => {
    const { att } = build();
    const rows = XLSX.utils.sheet_to_json(att.ws, { header: 1, defval: '' });
    const header = rows[3];
    expect(header[0]).toBe('Employee ID');
    expect(header.length).toBe(4 + 30 + 8);
    const rohit = rows.find((r) => r[0] === 'EMP001');
    expect(rohit[4]).toBe('P');
    expect(rohit[4 + 28]).toBe('A');
    expect(rohit[34]).toBe(28); // present
    expect(rohit[35]).toBe(2); // absent
    expect(att.summary.employees).toBe(3);
  });

  it('payroll sheet is labelled PREVIEW until everyone is finalized, with correct salaries', () => {
    const { pay, lines } = build();
    expect(pay.allFinal).toBe(false);
    const rows = XLSX.utils.sheet_to_json(pay.ws, { header: 1, defval: '' });
    expect(rows[1][0]).toMatch(/^PREVIEW, NOT FINAL/);
    const net = (code) => rows.find((r) => r[0] === code)[20];
    const tillDate = (code) => rows.find((r) => r[0] === code)[19];
    expect(net('EMP001')).toBe(9333.33);
    expect(net('EMP002')).toBe(14750);
    expect(net('EMP003')).toBe(12000);
    expect(rows[3][19]).toBe('Salary Till Date');
    expect(tillDate('EMP001')).toBe(9333.33); // fully marked month: equals earned salary
    expect(tillDate('EMP003')).toBe(11200); // 2 leave days awaiting a decision are not counted yet
    expect(rows.find((r) => r[0] === 'EMP003')[21]).toBe('Preview: Leave policy pending');
    expect(rows.find((r) => r[0] === 'EMP003')[22]).toMatch(/awaiting pay decision/);
    const cellZ = pay.ws[XLSX.utils.encode_cell({ r: 4, c: 20 })].z;
    expect(cellZ).toContain('₹');
    expect(lines.length).toBe(3);
  });

  it('payroll sheet is labelled FINAL when every salary is finalized', () => {
    const finalized = (id, net, extra = {}) => ({
      employee_id: id, status: 'finalized', base_salary: '10000', daily_salary: '333.333333', period_start: '2026-11-01', period_end: '2026-11-30', eligible_days: 30,
      payable_base: '10000', present_days: 28, absent_days: 2, leave_days: 0, paid_leave_days: 0, unpaid_leave_days: 0, half_days: 0, weekly_offs: 0, holidays: 0,
      unpaid_deduction: '666.67', half_day_deduction: '0', deductions: '666.67', allowances: '0', other_deductions: '0', net_salary: net, attendance_snapshot: [], ...extra
    });
    const { pay } = build([finalized('e1', '9333.33'), finalized('e2', '14750.00'), finalized('e3', '12000.00')]);
    expect(pay.allFinal).toBe(true);
    const rows = XLSX.utils.sheet_to_json(pay.ws, { header: 1, defval: '' });
    expect(rows[1][0]).toMatch(/^FINAL/);
    expect(pay.totals.netFinal).toBeCloseTo(36083.33, 2);
  });
});
