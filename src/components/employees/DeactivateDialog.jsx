import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { employeeService } from '../../services/employeeService.js';
import { todayISO } from '../../utils/dateHelpers.js';
import { Button } from '../common/ui.jsx';
import { Field, Input } from '../common/form.jsx';
import { Modal } from '../common/Modal.jsx';

export function DeactivateDialog({ employee, onClose, onDone }) {
  const [date, setDate] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (employee) { setDate(todayISO()); setError(''); } }, [employee]);
  if (!employee) return null;

  const submit = async () => {
    if (!date) { setError('Choose the last working day.'); return; }
    if (date < employee.joining_date) { setError('The last working day cannot be before the joining date.'); return; }
    setBusy(true);
    try {
      const saved = await employeeService.deactivate(employee.id, date);
      toast.success(`${employee.full_name} marked inactive`, { description: 'Attendance and payroll history are kept.' });
      onDone?.(saved);
      onClose();
    } catch (e) {
      toast.error('Could not deactivate', { description: e.message });
    } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={busy ? undefined : onClose} size="sm" title={`Deactivate ${employee.full_name}?`}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="danger" onClick={submit} loading={busy}>Deactivate</Button></>}>
      <p className="mb-4 text-sm text-slate-600">They will no longer appear for attendance after their last working day. All existing attendance and payroll records are preserved.</p>
      <Field label="Last working day" error={error}>
        {({ id, invalid }) => <Input id={id} type="date" invalid={invalid} value={date} min={employee.joining_date} onChange={(e) => setDate(e.target.value)} data-autofocus />}
      </Field>
    </Modal>
  );
}
