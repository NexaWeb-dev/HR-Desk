import { supabase } from '../lib/supabase.js';
import { fetchAll, unwrap } from '../lib/api.js';

const COLUMNS = 'id, employee_code, full_name, email, phone, department, designation, monthly_salary, joining_date, employment_end_date, is_active, notes, created_at, updated_at';

export const employeeService = {
  async list() {
    return fetchAll(() => supabase.from('employees').select(COLUMNS).order('employee_code'));
  },

  async get(id) {
    return unwrap(await supabase.from('employees').select(COLUMNS).eq('id', id).single());
  },

  /** Employees who were employed on a given date (active or not). */
  async employedOn(dateISO) {
    return fetchAll(() =>
      supabase.from('employees').select(COLUMNS)
        .lte('joining_date', dateISO)
        .or(`employment_end_date.is.null,employment_end_date.gte.${dateISO}`)
        .order('employee_code'));
  },

  /** Employees employed at any point between two dates. */
  async employedBetween(startISO, endISO) {
    return fetchAll(() =>
      supabase.from('employees').select(COLUMNS)
        .lte('joining_date', endISO)
        .or(`employment_end_date.is.null,employment_end_date.gte.${startISO}`)
        .order('employee_code'));
  },

  async create(payload) {
    return unwrap(await supabase.from('employees').insert(payload).select(COLUMNS).single());
  },

  async update(id, payload) {
    return unwrap(await supabase.from('employees').update(payload).eq('id', id).select(COLUMNS).single());
  },

  async deactivate(id, lastWorkingDay) {
    return this.update(id, { is_active: false, employment_end_date: lastWorkingDay });
  },

  async reactivate(id) {
    return this.update(id, { is_active: true, employment_end_date: null });
  },

  /** Count of attendance + payroll rows; used to decide between delete and deactivate. */
  async recordCount(id) {
    const [a, p] = await Promise.all([
      supabase.from('attendance').select('id', { count: 'exact', head: true }).eq('employee_id', id),
      supabase.from('payroll').select('id', { count: 'exact', head: true }).eq('employee_id', id)
    ]);
    unwrap(a); unwrap(p);
    return (a.count || 0) + (p.count || 0);
  },

  /** Only possible for employees without attendance or payroll (enforced by the database too). */
  async remove(id) {
    unwrap(await supabase.from('employees').delete().eq('id', id));
  }
};
