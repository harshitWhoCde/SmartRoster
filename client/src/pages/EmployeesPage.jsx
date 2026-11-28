import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, Pencil, Plus, Search, UserX } from 'lucide-react';
import { employeeService, podService } from '../services/masterDataService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { WEEKDAYS } from '../utils/constants';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

const employeeSchema = z.object({
  employeeCode: z.string().trim().min(2, 'Code is required'),
  fullName: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Valid email required'),
  phone: z.string().trim().optional().default(''),
  podId: z.string().optional().default(''),
  designation: z.string().trim().optional().default('Operations Specialist'),
  skillsText: z.string().optional().default(''),
  availabilityStatus: z.enum(['AVAILABLE', 'ON_LEAVE', 'UNAVAILABLE', 'INACTIVE']),
  defaultWeeklyOffs: z.array(z.number()).default([0]),
  joiningDate: z.string().min(1, 'Joining date is required'),
  isActive: z.boolean().default(true),
});

export function EmployeesPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [data, setData] = useState({ items: [], pagination: null });
  const [pods, setPods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: '', podId: '', isActive: 'true', page: 1 });

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(null);
  const [detailModal, setDetailModal] = useState({ open: false, loading: false, data: null });

  const form = useForm({
    resolver: zodResolver(employeeSchema),
    defaultValues: {
      employeeCode: '',
      fullName: '',
      email: '',
      phone: '',
      podId: '',
      designation: 'Operations Specialist',
      skillsText: '',
      availabilityStatus: 'AVAILABLE',
      defaultWeeklyOffs: [0],
      joiningDate: new Date().toISOString().slice(0, 10),
      isActive: true,
    },
  });

  const loadEmployees = async (nextFilters = filters) => {
    setLoading(true);
    try {
      const params = { page: nextFilters.page, limit: 15 };
      if (nextFilters.search) params.search = nextFilters.search;
      if (nextFilters.podId) params.podId = nextFilters.podId;
      if (nextFilters.isActive !== 'ALL') params.isActive = nextFilters.isActive;
      const res = await employeeService.list(params);
      setData(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    podService.list({ limit: 100 }).then((res) => setPods(res.items || [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadEmployees(filters);
  }, [filters.page, filters.podId, filters.isActive]);

  const openCreate = () => {
    setEditing(null);
    form.reset({
      employeeCode: '',
      fullName: '',
      email: '',
      phone: '',
      podId: '',
      designation: 'Operations Specialist',
      skillsText: '',
      availabilityStatus: 'AVAILABLE',
      defaultWeeklyOffs: [0],
      joiningDate: new Date().toISOString().slice(0, 10),
      isActive: true,
    });
    setFormOpen(true);
  };

  const openEdit = (emp) => {
    setEditing(emp);
    form.reset({
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone || '',
      podId: emp.podId?._id || emp.podId || '',
      designation: emp.designation || 'Operations Specialist',
      skillsText: (emp.skills || []).join(', '),
      availabilityStatus: emp.availabilityStatus || 'AVAILABLE',
      defaultWeeklyOffs: emp.defaultWeeklyOffs || [0],
      joiningDate: emp.joiningDate ? String(emp.joiningDate).slice(0, 10) : '',
      isActive: emp.isActive,
    });
    setFormOpen(true);
  };

  const openDetails = async (emp) => {
    setDetailModal({ open: true, loading: true, data: null });
    try {
      const details = await employeeService.getById(emp._id);
      setDetailModal({ open: true, loading: false, data: details });
    } catch (err) {
      toast.error(err.message);
      setDetailModal({ open: false, loading: false, data: null });
    }
  };

  const onSubmit = async (values) => {
    const payload = {
      employeeCode: values.employeeCode,
      fullName: values.fullName,
      email: values.email,
      phone: values.phone,
      podId: values.podId || null,
      designation: values.designation,
      skills: values.skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      availabilityStatus: values.availabilityStatus,
      defaultWeeklyOffs: values.defaultWeeklyOffs,
      joiningDate: values.joiningDate,
      isActive: values.isActive,
    };

    try {
      if (editing) {
        await employeeService.update(editing._id, payload);
        toast.success('Employee updated');
      } else {
        await employeeService.create(payload);
        toast.success('Employee created');
      }
      setFormOpen(false);
      loadEmployees(filters);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeactivate = async () => {
    if (!confirmDeactivate) return;
    try {
      await employeeService.deactivate(confirmDeactivate._id);
      toast.success('Employee deactivated');
      setConfirmDeactivate(null);
      loadEmployees(filters);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const toggleOffDay = (dayValue) => {
    const current = form.getValues('defaultWeeklyOffs') || [];
    if (current.includes(dayValue)) {
      form.setValue(
        'defaultWeeklyOffs',
        current.filter((d) => d !== dayValue)
      );
    } else {
      form.setValue('defaultWeeklyOffs', [...current, dayValue].sort());
    }
  };

  const selectedOffs = form.watch('defaultWeeklyOffs') || [];

  const columns = [
    { key: 'employeeCode', header: 'Code' },
    {
      key: 'fullName',
      header: 'Employee',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.fullName}</p>
          <p className="text-xs text-slate-500">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'podId',
      header: 'Pod',
      render: (row) => row.podId?.podName || <span className="text-slate-400">Unassigned</span>,
    },
    {
      key: 'skills',
      header: 'Skills',
      render: (row) =>
        row.skills?.length ? row.skills.join(', ') : <span className="text-slate-400">-</span>,
    },
    {
      key: 'defaultWeeklyOffs',
      header: 'Weekly Offs',
      render: (row) =>
        (row.defaultWeeklyOffs || [])
          .map((d) => WEEKDAYS.find((w) => w.value === d)?.short)
          .filter(Boolean)
          .join(', ') || '-',
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge status={row.isActive ? row.availabilityStatus : 'INACTIVE'} />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openDetails(row)}
            title="View details"
            className="p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
          >
            <Eye className="h-4 w-4" />
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => openEdit(row)}
                title="Edit"
                className="p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
              >
                <Pencil className="h-4 w-4" />
              </button>
              {row.isActive && (
                <button
                  type="button"
                  onClick={() => setConfirmDeactivate(row)}
                  title="Deactivate"
                  className="p-1.5 text-rose-600 hover:text-rose-700 rounded-md hover:bg-rose-50"
                >
                  <UserX className="h-4 w-4" />
                </button>
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name, code, email..."
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') loadEmployees({ ...filters, page: 1 });
              }}
              className="pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white w-64"
            />
          </div>

          <select
            value={filters.podId}
            onChange={(e) => setFilters((f) => ({ ...f, podId: e.target.value, page: 1 }))}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Pods</option>
            {pods.map((p) => (
              <option key={p._id} value={p._id}>
                {p.podName}
              </option>
            ))}
          </select>

          <select
            value={filters.isActive}
            onChange={(e) => setFilters((f) => ({ ...f, isActive: e.target.value, page: 1 }))}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="true">Active Only</option>
            <option value="false">Inactive Only</option>
            <option value="ALL">All Statuses</option>
          </select>

          <button
            type="button"
            onClick={() => loadEmployees({ ...filters, page: 1 })}
            className="px-3 py-2 text-sm font-medium border border-slate-300 bg-white rounded-lg hover:bg-slate-50"
          >
            Search
          </button>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
          >
            <Plus className="h-4 w-4" /> Add Employee
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={data.items}
        loading={loading}
        pagination={data.pagination}
        onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
      />

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Employee' : 'Add New Employee'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Employee Code
              </label>
              <input
                {...form.register('employeeCode')}
                placeholder="EMP001"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              {form.formState.errors.employeeCode && (
                <p className="text-xs text-rose-600 mt-1">
                  {form.formState.errors.employeeCode.message}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Full Name
              </label>
              <input
                {...form.register('fullName')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              {form.formState.errors.fullName && (
                <p className="text-xs text-rose-600 mt-1">
                  {form.formState.errors.fullName.message}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Email
              </label>
              <input
                type="email"
                {...form.register('email')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Phone
              </label>
              <input
                {...form.register('phone')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Operational Pod
              </label>
              <select
                {...form.register('podId')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Unassigned</option>
                {pods.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.podName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Designation
              </label>
              <input
                {...form.register('designation')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Skills (comma-separated process codes)
              </label>
              <input
                {...form.register('skillsText')}
                placeholder="CS, ACC, RETENTION, NDR"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Joining Date
              </label>
              <input
                type="date"
                {...form.register('joiningDate')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Default Weekly Off Days
            </label>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const active = selectedOffs.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleOffDay(day.value)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={form.formState.isSubmitting}
              className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg"
            >
              {editing ? 'Save Changes' : 'Create Employee'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={detailModal.open}
        onClose={() => setDetailModal({ open: false, loading: false, data: null })}
        title="Employee Details"
        maxWidth="max-w-3xl"
      >
        {detailModal.loading ? (
          <LoadingSpinner />
        ) : (
          detailModal.data && (
            <div className="space-y-5 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-xs text-slate-500">Employee</p>
                  <p className="font-semibold text-slate-900">
                    {detailModal.data.employee.fullName} (
                    {detailModal.data.employee.employeeCode})
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Pod</p>
                  <p className="font-medium text-slate-800">
                    {detailModal.data.employee.podId?.podName || 'Unassigned'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Skills</p>
                  <p className="font-medium text-slate-800">
                    {(detailModal.data.employee.skills || []).join(', ') || '-'}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-slate-900 mb-2">
                  Assigned Brands & Processes ({detailModal.data.assignments.length})
                </h3>
                {detailModal.data.assignments.length ? (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {detailModal.data.assignments.map((a) => (
                      <div key={a._id} className="p-3 flex items-center justify-between">
                        <span>
                          <strong>{a.brandId?.brandName}</strong> • {a.processId?.processName} (
                          {a.allocationPercentage}%)
                        </span>
                        <StatusBadge status={a.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No assignments yet.</p>
                )}
              </div>

              <div>
                <h3 className="font-semibold text-slate-900 mb-2">
                  Recent Leave History ({detailModal.data.leaves.length})
                </h3>
                {detailModal.data.leaves.length ? (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {detailModal.data.leaves.map((l) => (
                      <div key={l._id} className="p-3 flex items-center justify-between">
                        <span>
                          {l.leaveType.replace(/_/g, ' ')}: {String(l.startDate).slice(0, 10)} to{' '}
                          {String(l.endDate).slice(0, 10)}
                        </span>
                        <StatusBadge status={l.status} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No leave requests recorded.</p>
                )}
              </div>
            </div>
          )
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmDeactivate)}
        onClose={() => setConfirmDeactivate(null)}
        onConfirm={handleDeactivate}
        title="Deactivate Employee"
        message={`Deactivate ${confirmDeactivate?.fullName}? Inactive employees will not receive new roster assignments.`}
        confirmLabel="Deactivate"
      />
    </div>
  );
}
