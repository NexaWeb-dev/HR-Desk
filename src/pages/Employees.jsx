import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { MoreHorizontal, Pencil, Trash2, UserCheck, UserMinus, UserPlus, Users } from 'lucide-react';
import { employeeService } from '../services/employeeService.js';
import { useAsync } from '../hooks/useAsync.js';
import { formatINR } from '../utils/format.js';
import { formatDate } from '../utils/dateHelpers.js';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, LoadingBlock, PageHeader } from '../components/common/ui.jsx';
import { SearchInput, Select } from '../components/common/form.jsx';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import { Pagination } from '../components/common/Pagination.jsx';
import { EmployeeForm } from '../components/employees/EmployeeForm.jsx';
import { DeactivateDialog } from '../components/employees/DeactivateDialog.jsx';

const PAGE = 25;

export default function Employees() {
  const navigate = useNavigate();
  const { data: employees, loading, error, reload } = useAsync(() => employeeService.list(), []);
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('');
  const [status, setStatus] = useState('active');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ open: false, employee: null });
  const [deactivating, setDeactivating] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(null);
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get('new') === '1') { setForm({ open: true, employee: null }); setParams({}, { replace: true }); }
  }, [params, setParams]);

  const list = employees || [];
  const departments = useMemo(() => [...new Set(list.map((e) => e.department))].sort(), [list]);
  const designations = useMemo(() => [...new Set(list.map((e) => e.designation))].sort(), [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((e) => {
      if (status === 'active' && !e.is_active) return false;
      if (status === 'inactive' && e.is_active) return false;
      if (dept && e.department !== dept) return false;
      if (q && !e.full_name.toLowerCase().includes(q) && !e.employee_code.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [list, search, dept, status]);
  const pageRows = filtered.slice((page - 1) * PAGE, page * PAGE);
  const resetPage = (fn) => (v) => { fn(v); setPage(1); };

  const reactivate = async (e) => {
    try { await employeeService.reactivate(e.id); toast.success(`${e.full_name} is active again`); reload(); }
    catch (err) { toast.error('Could not reactivate', { description: err.message }); }
  };

  const askDelete = async (e) => {
    try {
      const n = await employeeService.recordCount(e.id);
      if (n > 0) {
        toast.info(`${e.full_name} has ${n} attendance or payroll records`, { description: 'Employees with history cannot be deleted. Mark them inactive instead.' });
        setDeactivating(e);
        return;
      }
      setDeleting(e);
    } catch (err) { toast.error(err.message); }
  };

  const doDelete = async () => {
    setBusy(true);
    try { await employeeService.remove(deleting.id); toast.success(`${deleting.full_name} deleted`); setDeleting(null); reload(); }
    catch (err) { toast.error('Could not delete', { description: err.message }); }
    finally { setBusy(false); }
  };

  const activeCount = list.filter((e) => e.is_active).length;

  return (
    <div>
      <PageHeader title="Employees" description={`${activeCount} active · ${list.length - activeCount} inactive`}
        actions={<Button icon={UserPlus} onClick={() => setForm({ open: true, employee: null })}>Add employee</Button>} />

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
          <SearchInput value={search} onChange={resetPage(setSearch)} placeholder="Search by name or employee ID" className="w-full sm:w-72" />
          <Select aria-label="Department" value={dept} onChange={(e) => resetPage(setDept)(e.target.value)} className="w-auto">
            <option value="">All departments</option>
            {departments.map((d) => <option key={d}>{d}</option>)}
          </Select>
          <Select aria-label="Status" value={status} onChange={(e) => resetPage(setStatus)(e.target.value)} className="w-auto">
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">All employees</option>
          </Select>
          <span className="ml-auto text-xs text-slate-500">{filtered.length} {filtered.length === 1 ? 'employee' : 'employees'}</span>
        </div>

        {loading && !employees ? <LoadingBlock label="Loading employees…" />
          : error ? <ErrorState message={error} onRetry={reload} />
          : list.length === 0 ? (
            <EmptyState icon={Users} title="No employees yet" description="Add your team to start marking attendance and running payroll."
              action={<Button icon={UserPlus} onClick={() => setForm({ open: true, employee: null })}>Add your first employee</Button>} />
          ) : filtered.length === 0 ? (
            <EmptyState title="No employees match" description="Try a different search or filter."
              action={<Button variant="secondary" onClick={() => { setSearch(''); setDept(''); setStatus('all'); }}>Clear filters</Button>} />
          ) : (
            <>
              <div className="scroll-thin overflow-x-auto">
                <table className="w-full min-w-[900px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                      <th className="py-2.5 pl-4 pr-3 font-medium">Employee ID</th>
                      <th className="py-2.5 pr-3 font-medium">Name</th>
                      <th className="py-2.5 pr-3 font-medium">Department</th>
                      <th className="py-2.5 pr-3 font-medium">Designation</th>
                      <th className="py-2.5 pr-3 text-right font-medium">Monthly salary</th>
                      <th className="py-2.5 pr-3 font-medium">Joining date</th>
                      <th className="py-2.5 pr-3 font-medium">Status</th>
                      <th className="py-2.5 pr-4 text-right font-medium"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((e) => (
                      <tr key={e.id} className="cursor-pointer border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50"
                        onClick={() => navigate(`/employees/${e.id}`)}>
                        <td className="py-2.5 pl-4 pr-3 font-mono text-xs text-slate-500">{e.employee_code}</td>
                        <td className="py-2.5 pr-3">
                          <Link to={`/employees/${e.id}`} onClick={(ev) => ev.stopPropagation()} className="flex items-center gap-2.5 font-medium text-slate-900 hover:text-brand-700">
                            <Avatar name={e.full_name} className="size-7 text-[11px]" />{e.full_name}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">{e.department}</td>
                        <td className="py-2.5 pr-3 text-slate-600">{e.designation}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-slate-800">{formatINR(e.monthly_salary)}</td>
                        <td className="py-2.5 pr-3 text-slate-600">{formatDate(e.joining_date)}</td>
                        <td className="py-2.5 pr-3">
                          {e.is_active
                            ? <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-600/20" dot="bg-emerald-500">Active</Badge>
                            : <Badge className="bg-slate-100 text-slate-600 ring-slate-500/20">Inactive{e.employment_end_date ? ` · ${formatDate(e.employment_end_date, 'd MMM yy')}` : ''}</Badge>}
                        </td>
                        <td className="relative py-2.5 pr-4 text-right" onClick={(ev) => ev.stopPropagation()}>
                          <button type="button" aria-label={`Actions for ${e.full_name}`} aria-haspopup="menu" onClick={() => setMenu(menu === e.id ? null : e.id)}
                            className="inline-grid size-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"><MoreHorizontal className="size-4" /></button>
                          {menu === e.id && (
                            <>
                              <div className="fixed inset-0 z-10" onClick={() => setMenu(null)} aria-hidden />
                              <div role="menu" className="absolute right-4 top-11 z-20 w-48 rounded-lg border border-slate-200 bg-white p-1 text-left shadow-[0_8px_24px_rgba(12,52,44,.10)] animate-pop">
                                <MenuItem icon={Pencil} onClick={() => { setMenu(null); setForm({ open: true, employee: e }); }}>Edit details</MenuItem>
                                {e.is_active
                                  ? <MenuItem icon={UserMinus} onClick={() => { setMenu(null); setDeactivating(e); }}>Deactivate</MenuItem>
                                  : <MenuItem icon={UserCheck} onClick={() => { setMenu(null); reactivate(e); }}>Reactivate</MenuItem>}
                                <MenuItem icon={Trash2} danger onClick={() => { setMenu(null); askDelete(e); }}>Delete</MenuItem>
                              </div>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={page} pageSize={PAGE} total={filtered.length} onChange={setPage} />
            </>
          )}
      </Card>

      <EmployeeForm open={form.open} employee={form.employee} departments={departments} designations={designations}
        onClose={() => setForm({ open: false, employee: null })} onSaved={reload} />
      <DeactivateDialog employee={deactivating} onClose={() => setDeactivating(null)} onDone={reload} />
      <ConfirmDialog open={Boolean(deleting)} onClose={() => setDeleting(null)} tone="danger" loading={busy}
        title={`Delete ${deleting?.full_name}?`} confirmLabel="Delete permanently" onConfirm={doDelete}
        message="This employee has no attendance or payroll records, so they can be deleted. This cannot be undone." />
    </div>
  );
}

function MenuItem({ icon: Icon, children, danger, ...props }) {
  return (
    <button type="button" role="menuitem" className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm ${danger ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-700 hover:bg-slate-100'}`} {...props}>
      <Icon className="size-4 opacity-70" /> {children}
    </button>
  );
}
