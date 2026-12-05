import { supabase } from '../lib/supabase.js';
import { fetchAll, unwrap } from '../lib/api.js';

export const payrollService = {
  async forMonth(year, month) {
    return fetchAll(() => supabase.from('payroll').select('*').eq('year', year).eq('month', month));
  },

  async forEmployee(employeeId) {
    return fetchAll(() => supabase.from('payroll').select('*').eq('employee_id', employeeId)
      .order('year', { ascending: false }).order('month', { ascending: false }));
  },

  /** Every finalised payroll, newest first (for the history view). */
  async finalizedHistory() {
    return fetchAll(() => supabase.from('payroll').select('id, employee_id, year, month, net_salary, status, finalized_at')
      .in('status', ['finalized', 'reopened']).order('year', { ascending: false }).order('month', { ascending: false }));
  },

  /** Server-side (authoritative) calculation for one employee. */
  async calculate(employeeId, year, month) {
    return unwrap(await supabase.rpc('calculate_payroll', { p_employee_id: employeeId, p_year: year, p_month: month }));
  },

  async saveAdjustment(employeeId, year, month, { allowances, other_deductions, reason }) {
    return unwrap(await supabase.rpc('save_payroll_adjustment', {
      p_employee_id: employeeId, p_year: year, p_month: month,
      p_allowances: allowances, p_other_deductions: other_deductions, p_reason: reason || null
    }));
  },

  async finalize(year, month, employeeIds) {
    return unwrap(await supabase.rpc('finalize_payroll', { p_year: year, p_month: month, p_employee_ids: employeeIds }));
  },

  async reopen(payrollId, reason) {
    return unwrap(await supabase.rpc('reopen_payroll', { p_payroll_id: payrollId, p_reason: reason }));
  }
};
