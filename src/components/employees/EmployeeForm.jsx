import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { employeeService } from '../../services/employeeService.js';
import { validateEmployee } from '../../utils/validation.js';
import { todayISO } from '../../utils/dateHelpers.js';
import { Button } from '../common/ui.jsx';
import { Field, Input, Textarea } from '../common/form.jsx';
import { Modal } from '../common/Modal.jsx';

const EMPTY = { full_name: '', email: '', phone: '', department: '', designation: '', monthly_salary: '', joining_date: '', employment_end_date: '', is_active: true, notes: '' };

/** Add or edit an employee. `employee` null = add. */
export function EmployeeForm({ open, onClose, employee, departments = [], designations = [], onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(employee ? {
      ...EMPTY, ...employee,
      email: employee.email || '', phone: employee.phone || '', notes: employee.notes || '',
      employment_end_date: employee.employment_end_date || '', monthly_salary: String(employee.monthly_salary)
    } : { ...EMPTY, joining_date: todayISO() });
  }, [open, employee]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = async (e) => {
    e?.preventDefault();
    const { valid, errors: errs, value } = validateEmployee(form);
    setErrors(errs);
    if (!valid) return;
    setSaving(true);
    try {
      const saved = employee ? await employeeService.update(employee.id, value) : await employeeService.create(value);
      toast.success(employee ? 'Employee updated' : `Employee added as ${saved.employee_code}`);
      onSaved?.(saved);
      onClose();
    } catch (err) {
      toast.error('Could not save employee', { description: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={saving ? undefined : onClose} size="lg"
      title={employee ? `Edit ${employee.full_name}` : 'Add employee'}
      description={employee ? `Employee ID ${employee.employee_code}` : 'The employee ID (EMP001, EMP002 …) is created automatically.'}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button onClick={submit} loading={saving}>{employee ? 'Save changes' : 'Add employee'}</Button>
      </>}>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={errors.full_name} className="sm:col-span-2">
          {({ id, invalid }) => <Input id={id} invalid={invalid} value={form.full_name} onChange={set('full_name')} autoComplete="off" data-autofocus />}
        </Field>
        <Field label="Email" error={errors.email}>
          {({ id, invalid }) => <Input id={id} type="email" invalid={invalid} value={form.email} onChange={set('email')} />}
        </Field>
        <Field label="Phone" error={errors.phone}>
          {({ id, invalid }) => <Input id={id} type="tel" invalid={invalid} value={form.phone} onChange={set('phone')} placeholder="+91 98765 43210" />}
        </Field>
        <Field label="Department" required error={errors.department}>
          {({ id, invalid }) => <>
            <Input id={id} invalid={invalid} value={form.department} onChange={set('department')} list="dept-options" />
            <datalist id="dept-options">{departments.map((d) => <option key={d} value={d} />)}</datalist>
          </>}
        </Field>
        <Field label="Designation" required error={errors.designation}>
          {({ id, invalid }) => <>
            <Input id={id} invalid={invalid} value={form.designation} onChange={set('designation')} list="desig-options" />
            <datalist id="desig-options">{designations.map((d) => <option key={d} value={d} />)}</datalist>
          </>}
        </Field>
        <Field label="Monthly salary (₹)" required error={errors.monthly_salary} hint="Gross monthly salary used for the 30-day calculation.">
          {({ id, invalid }) => <Input id={id} inputMode="decimal" invalid={invalid} value={form.monthly_salary} onChange={set('monthly_salary')} placeholder="25000" />}
        </Field>
        <Field label="Joining date" required error={errors.joining_date}>
          {({ id, invalid }) => <Input id={id} type="date" invalid={invalid} value={form.joining_date} onChange={set('joining_date')} />}
        </Field>
        {employee && (
          <>
            <Field label="Status">
              {({ id }) => (
                <label htmlFor={id} className="flex h-9 items-center gap-2 text-sm text-slate-700">
                  <input id={id} type="checkbox" className="size-4 rounded border-slate-300 text-brand-600" checked={form.is_active} onChange={set('is_active')} />
                  Active employee
                </label>
              )}
            </Field>
            <Field label="Last working day" error={errors.employment_end_date} hint="Required when the employee is inactive.">
              {({ id, invalid }) => <Input id={id} type="date" invalid={invalid} value={form.employment_end_date} onChange={set('employment_end_date')} min={form.joining_date} />}
            </Field>
          </>
        )}
        <Field label="Notes" error={errors.notes} className="sm:col-span-2">
          {({ id, invalid }) => <Textarea id={id} rows={3} invalid={invalid} value={form.notes} onChange={set('notes')} maxLength={2000} />}
        </Field>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
