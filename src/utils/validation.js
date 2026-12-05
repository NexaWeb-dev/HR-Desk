import { isValidISODate } from './dateHelpers.js';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^[0-9+()\s-]{7,20}$/;
const MONEY = /^\d{1,10}(\.\d{1,2})?$/;

/** Validate the employee form. Returns { valid, errors, value } with a clean payload. */
export function validateEmployee(form) {
  const errors = {};
  const v = {
    full_name: (form.full_name || '').trim().replace(/\s+/g, ' '),
    email: (form.email || '').trim().toLowerCase() || null,
    phone: (form.phone || '').trim() || null,
    department: (form.department || '').trim(),
    designation: (form.designation || '').trim(),
    monthly_salary: String(form.monthly_salary ?? '').replace(/,/g, '').trim(),
    joining_date: form.joining_date || '',
    employment_end_date: form.employment_end_date || null,
    is_active: form.is_active !== false,
    notes: (form.notes || '').trim() || null
  };

  if (v.full_name.length < 2) errors.full_name = 'Enter the full name (at least 2 characters).';
  else if (v.full_name.length > 120) errors.full_name = 'Name is too long.';
  if (v.email && !EMAIL.test(v.email)) errors.email = 'Enter a valid email address.';
  if (v.phone && !PHONE.test(v.phone)) errors.phone = 'Enter a valid phone number (digits, spaces, + or -).';
  if (!v.department) errors.department = 'Department is required.';
  if (!v.designation) errors.designation = 'Designation is required.';
  if (!MONEY.test(v.monthly_salary)) errors.monthly_salary = 'Enter a salary like 25000 or 25000.50.';
  if (!isValidISODate(v.joining_date)) errors.joining_date = 'Joining date is required.';
  if (v.employment_end_date && !isValidISODate(v.employment_end_date)) errors.employment_end_date = 'Enter a valid date.';
  if (v.employment_end_date && v.joining_date && v.employment_end_date < v.joining_date) {
    errors.employment_end_date = 'End date cannot be before the joining date.';
  }
  if (!v.is_active && !v.employment_end_date) errors.employment_end_date = 'Inactive employees need a last working day.';
  if (v.notes && v.notes.length > 2000) errors.notes = 'Notes are limited to 2,000 characters.';

  return { valid: Object.keys(errors).length === 0, errors, value: v };
}

export function validateAdjustment({ allowances, other_deductions, reason }) {
  const errors = {};
  const a = String(allowances ?? '0').replace(/,/g, '').trim() || '0';
  const d = String(other_deductions ?? '0').replace(/,/g, '').trim() || '0';
  if (!MONEY.test(a)) errors.allowances = 'Enter an amount like 500 or 500.50.';
  if (!MONEY.test(d)) errors.other_deductions = 'Enter an amount like 500 or 500.50.';
  if ((Number(a) > 0 || Number(d) > 0) && (reason || '').trim().length < 3) errors.reason = 'Give a short reason for the adjustment.';
  return { valid: Object.keys(errors).length === 0, errors, value: { allowances: a, other_deductions: d, reason: (reason || '').trim() } };
}
