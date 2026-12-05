import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { payrollService } from '../../services/payrollService.js';
import { monthLabel } from '../../utils/dateHelpers.js';
import { formatINR } from '../../utils/format.js';
import { Alert, Button } from '../common/ui.jsx';
import { Field, Input, Textarea } from '../common/form.jsx';
import { Modal } from '../common/Modal.jsx';

/** Reopening finalized payroll needs a written reason and the HR password. */
export function ReopenDialog({ line, onClose, onDone }) {
  const { reauthenticate } = useAuth();
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { setReason(''); setPassword(''); setErrors({}); }, [line]);
  if (!line) return null;
  const { record, employee } = line;

  const submit = async () => {
    const errs = {};
    if (reason.trim().length < 10) errs.reason = 'Explain the reason in at least 10 characters.';
    if (!password) errs.password = 'Enter your password to confirm.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await reauthenticate(password);
      await payrollService.reopen(record.id, reason.trim());
      toast.success(`Payroll reopened for ${employee.full_name}`, { description: 'The reason has been recorded in the audit log.' });
      onDone?.();
      onClose();
    } catch (e) {
      if (/password/i.test(e.message)) setErrors({ password: e.message });
      else toast.error('Could not reopen payroll', { description: e.message });
    } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={busy ? undefined : onClose} size="sm" title="Reopen finalized payroll"
      description={`${employee.full_name} · ${monthLabel(record.year, record.month)} · ${formatINR(record.net_salary)}`}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="danger" onClick={submit} loading={busy}>Reopen payroll</Button></>}>
      <Alert tone="warning" icon={ShieldAlert} className="mb-4">
        The current snapshot is kept in the audit log. After reopening, the salary is recalculated from today's attendance and must be finalized again.
      </Alert>
      <div className="space-y-4">
        <Field label="Reason for reopening" required error={errors.reason}>
          {({ id, invalid }) => <Textarea id={id} rows={3} invalid={invalid} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Attendance for 12 Nov corrected after manager review" data-autofocus />}
        </Field>
        <Field label="Your password" required error={errors.password} hint="Confirms that you authorised this change.">
          {({ id, invalid }) => <Input id={id} type="password" autoComplete="current-password" invalid={invalid} value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
      </div>
    </Modal>
  );
}
