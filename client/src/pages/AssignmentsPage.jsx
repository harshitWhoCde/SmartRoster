import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Pencil, Plus, Ban, Star } from 'lucide-react';
import { assignmentService } from '../services/assignmentService';
import {
  brandService,
  employeeService,
  processService,
} from '../services/masterDataService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

const assignmentSchema = z
  .object({
    employeeId: z.string().min(1, 'Employee is required'),
    brandId: z.string().min(1, 'Brand is required'),
    processId: z.string().min(1, 'Process is required'),
    allocationPercentage: z.coerce.number().min(1).max(100),
    priority: z.coerce.number().int().min(1),
    isPrimary: z.boolean().default(false),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().optional().default(''),
    isActive: z.boolean().default(true),
  })
  .refine(
    (data) => !data.endDate || new Date(data.endDate) >= new Date(data.startDate),
    { message: 'End date cannot precede start date', path: ['endDate'] }
  );

export function AssignmentsPage() {
  const { isAdmin, isEmployee } = useAuth();
  const toast = useToast();

  const [data, setData] = useState({ items: [], pagination: null });
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [brands, setBrands] = useState([]);
  const [processes, setProcesses] = useState([]);

  const [filters, setFilters] = useState({
    employeeId: '',
    brandId: '',
    processId: '',
    isActive: 'true',
    page: 1,
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(null);

  const form = useForm({
    resolver: zodResolver(assignmentSchema),
    defaultValues: {
      employeeId: '',
      brandId: '',
      processId: '',
      allocationPercentage: 100,
      priority: 1,
      isPrimary: true,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '',
      isActive: true,
    },
  });

  const loadAssignments = async (next = filters) => {
    setLoading(true);
    try {
      const params = { page: next.page, limit: 15 };
      if (next.employeeId) params.employeeId = next.employeeId;
      if (next.brandId) params.brandId = next.brandId;
      if (next.processId) params.processId = next.processId;
      if (next.isActive !== 'ALL') params.isActive = next.isActive;
      const res = await assignmentService.list(params);
      setData(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isEmployee) return;
    Promise.all([
      employeeService.list({ limit: 100, isActive: 'true' }),
      brandService.list({ limit: 100, isActive: 'true' }),
      processService.list({ limit: 100, isActive: 'true' }),
    ])
      .then(([empRes, brandRes, procRes]) => {
        setEmployees(empRes.items || []);
        setBrands(brandRes.items || []);
        setProcesses(procRes.items || []);
      })
      .catch(() => {});
  }, [isEmployee]);

  useEffect(() => {
    loadAssignments(filters);
  }, [filters.page, filters.employeeId, filters.brandId, filters.processId, filters.isActive]);

  const openCreate = () => {
    setEditing(null);
    form.reset({
      employeeId: '',
      brandId: '',
      processId: '',
      allocationPercentage: 100,
      priority: 1,
      isPrimary: true,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '',
      isActive: true,
    });
    setFormOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    form.reset({
      employeeId: row.employeeId?._id || row.employeeId || '',
      brandId: row.brandId?._id || row.brandId || '',
      processId: row.processId?._id || row.processId || '',
      allocationPercentage: row.allocationPercentage ?? 100,
      priority: row.priority ?? 1,
      isPrimary: Boolean(row.isPrimary),
      startDate: row.startDate ? String(row.startDate).slice(0, 10) : '',
      endDate: row.endDate ? String(row.endDate).slice(0, 10) : '',
      isActive: row.isActive,
    });
    setFormOpen(true);
  };

  const onSubmit = async (values) => {
    const payload = {
      ...values,
      endDate: values.endDate ? values.endDate : null,
    };
    try {
      if (editing) {
        await assignmentService.update(editing._id, payload);
        toast.success('Assignment updated');
      } else {
        await assignmentService.create(payload);
        toast.success('Assignment created');
      }
      setFormOpen(false);
      loadAssignments(filters);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeactivate = async () => {
    if (!confirmDeactivate) return;
    try {
      await assignmentService.deactivate(confirmDeactivate._id);
      toast.success('Assignment deactivated');
      setConfirmDeactivate(null);
      loadAssignments(filters);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    {
      key: 'employee',
      header: 'Employee',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">
            {row.employeeId?.fullName || 'Unknown'}
          </p>
          <p className="text-xs text-slate-500">{row.employeeId?.employeeCode}</p>
        </div>
      ),
    },
    {
      key: 'brand',
      header: 'Brand',
      render: (row) => (
        <span className="font-medium text-slate-800">
          {row.brandId?.brandName || '-'}
        </span>
      ),
    },
    {
      key: 'process',
      header: 'Process',
      render: (row) => row.processId?.processName || '-',
    },
    {
      key: 'allocation',
      header: 'Allocation & Priority',
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-700">
            {row.allocationPercentage}% • P{row.priority}
          </span>
          {row.isPrimary && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-50 text-sky-700 border border-sky-200">
              <Star className="h-3 w-3" /> Primary
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'dates',
      header: 'Validity Window',
      render: (row) => (
        <span className="text-xs text-slate-600">
          {String(row.startDate).slice(0, 10)} →{' '}
          {row.endDate ? String(row.endDate).slice(0, 10) : 'Ongoing'}
        </span>
      ),
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (row) => <StatusBadge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
    ...(isAdmin
      ? [
          {
            key: 'actions',
            header: 'Actions',
            render: (row) => (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(row)}
                  className="p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                {row.isActive && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeactivate(row)}
                    className="p-1.5 text-rose-600 hover:text-rose-700 rounded-md hover:bg-rose-50"
                  >
                    <Ban className="h-4 w-4" />
                  </button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!isEmployee ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={filters.employeeId}
              onChange={(e) =>
                setFilters((f) => ({ ...f, employeeId: e.target.value, page: 1 }))
              }
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Employees</option>
              {employees.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.fullName}
                </option>
              ))}
            </select>

            <select
              value={filters.brandId}
              onChange={(e) =>
                setFilters((f) => ({ ...f, brandId: e.target.value, page: 1 }))
              }
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Brands</option>
              {brands.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.brandName}
                </option>
              ))}
            </select>

            <select
              value={filters.processId}
              onChange={(e) =>
                setFilters((f) => ({ ...f, processId: e.target.value, page: 1 }))
              }
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Processes</option>
              {processes.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.processName}
                </option>
              ))}
            </select>

            <select
              value={filters.isActive}
              onChange={(e) =>
                setFilters((f) => ({ ...f, isActive: e.target.value, page: 1 }))
              }
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="true">Active Only</option>
              <option value="false">Inactive Only</option>
              <option value="ALL">All</option>
            </select>
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            Your currently assigned brands and operational processes.
          </p>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
          >
            <Plus className="h-4 w-4" /> Assign Resource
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
        title={editing ? 'Edit Assignment' : 'Assign Employee to Brand & Process'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Employee
              </label>
              <select
                {...form.register('employeeId')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select...</option>
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Brand
              </label>
              <select
                {...form.register('brandId')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select...</option>
                {brands.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.brandName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Process
              </label>
              <select
                {...form.register('processId')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select...</option>
                {processes.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.processName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Allocation (%)
              </label>
              <input
                type="number"
                min="1"
                max="100"
                {...form.register('allocationPercentage')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Priority (1=High)
              </label>
              <input
                type="number"
                min="1"
                {...form.register('priority')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Start Date
              </label>
              <input
                type="date"
                {...form.register('startDate')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                End Date (optional)
              </label>
              <input
                type="date"
                {...form.register('endDate')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              {form.formState.errors.endDate && (
                <p className="text-xs text-rose-600 mt-1">
                  {form.formState.errors.endDate.message}
                </p>
              )}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" {...form.register('isPrimary')} />
            Primary assignment for this employee
          </label>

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
              {editing ? 'Save Changes' : 'Create Assignment'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmDeactivate)}
        onClose={() => setConfirmDeactivate(null)}
        onConfirm={handleDeactivate}
        title="Deactivate Assignment"
        message={`Deactivate ${confirmDeactivate?.employeeId?.fullName} from ${confirmDeactivate?.brandId?.brandName} (${confirmDeactivate?.processId?.processName})?`}
        confirmLabel="Deactivate"
      />
    </div>
  );
}
