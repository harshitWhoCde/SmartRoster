import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, Pencil, Plus, Ban } from 'lucide-react';
import { processService } from '../services/masterDataService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

const processSchema = z.object({
  processName: z.string().trim().min(2, 'Process name required'),
  processCode: z.string().trim().min(2, 'Process code required'),
  description: z.string().trim().optional().default(''),
  defaultMinimumStaff: z.coerce.number().int().min(0).default(1),
  isActive: z.boolean().default(true),
});

export function ProcessesPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [data, setData] = useState({ items: [], pagination: null });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(null);
  const [detailModal, setDetailModal] = useState({ open: false, loading: false, data: null });

  const form = useForm({
    resolver: zodResolver(processSchema),
    defaultValues: {
      processName: '',
      processCode: '',
      description: '',
      defaultMinimumStaff: 1,
      isActive: true,
    },
  });

  const loadProcesses = async (targetPage = page) => {
    setLoading(true);
    try {
      const res = await processService.list({ page: targetPage, limit: 15 });
      setData(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProcesses(page);
  }, [page]);

  const openCreate = () => {
    setEditing(null);
    form.reset({
      processName: '',
      processCode: '',
      description: '',
      defaultMinimumStaff: 1,
      isActive: true,
    });
    setFormOpen(true);
  };

  const openEdit = (proc) => {
    setEditing(proc);
    form.reset({
      processName: proc.processName,
      processCode: proc.processCode,
      description: proc.description || '',
      defaultMinimumStaff: proc.defaultMinimumStaff ?? 1,
      isActive: proc.isActive,
    });
    setFormOpen(true);
  };

  const openDetails = async (proc) => {
    setDetailModal({ open: true, loading: true, data: null });
    try {
      const details = await processService.getById(proc._id);
      setDetailModal({ open: true, loading: false, data: details });
    } catch (err) {
      toast.error(err.message);
      setDetailModal({ open: false, loading: false, data: null });
    }
  };

  const onSubmit = async (values) => {
    try {
      if (editing) {
        await processService.update(editing._id, values);
        toast.success('Process updated');
      } else {
        await processService.create(values);
        toast.success('Process created');
      }
      setFormOpen(false);
      loadProcesses(page);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeactivate = async () => {
    if (!confirmDeactivate) return;
    try {
      await processService.deactivate(confirmDeactivate._id);
      toast.success('Process deactivated');
      setConfirmDeactivate(null);
      loadProcesses(page);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    { key: 'processCode', header: 'Code' },
    { key: 'processName', header: 'Process Name' },
    {
      key: 'defaultMinimumStaff',
      header: 'Default Min Staff',
      render: (row) => `${row.defaultMinimumStaff ?? 1} staff`,
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (row) => <StatusBadge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openDetails(row)}
            className="p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
          >
            <Eye className="h-4 w-4" />
          </button>
          {isAdmin && (
            <>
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
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">
          Manage operational workflows (CS, ACC, Retention, NDR) and default minimum staffing.
        </p>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
          >
            <Plus className="h-4 w-4" /> Add Process
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={data.items}
        loading={loading}
        pagination={data.pagination}
        onPageChange={setPage}
      />

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Process' : 'Add Process'}
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Process Code
            </label>
            <input
              {...form.register('processCode')}
              placeholder="CS"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Process Name
            </label>
            <input
              {...form.register('processName')}
              placeholder="Customer Support"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Minimum Staff Required
            </label>
            <input
              type="number"
              min="0"
              {...form.register('defaultMinimumStaff')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              {...form.register('description')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg"
            >
              {editing ? 'Save Changes' : 'Create Process'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={detailModal.open}
        onClose={() => setDetailModal({ open: false, loading: false, data: null })}
        title="Process Usage & Staff"
        maxWidth="max-w-2xl"
      >
        {detailModal.loading ? (
          <LoadingSpinner />
        ) : (
          detailModal.data && (
            <div className="space-y-4 text-sm">
              <p className="font-semibold text-slate-900">
                {detailModal.data.process.processName} ({detailModal.data.process.processCode})
              </p>
              <div>
                <h4 className="font-semibold text-slate-900 mb-2">
                  Brands Using This Process ({detailModal.data.workingRules.length})
                </h4>
                {detailModal.data.workingRules.length ? (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {detailModal.data.workingRules.map((r) => (
                      <div key={r._id} className="p-3 flex justify-between">
                        <span>{r.brandId?.brandName}</span>
                        <span className="text-xs text-slate-500">
                          Min Staff: {r.minimumStaffRequired}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No brands configured yet.</p>
                )}
              </div>
              <div>
                <h4 className="font-semibold text-slate-900 mb-2">
                  Assigned Employees ({detailModal.data.assignments.length})
                </h4>
                {detailModal.data.assignments.length ? (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {detailModal.data.assignments.map((a) => (
                      <div key={a._id} className="p-3 flex justify-between">
                        <span>{a.employeeId?.fullName}</span>
                        <span className="text-xs text-slate-500">{a.brandId?.brandName}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No employees assigned yet.</p>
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
        title="Deactivate Process"
        message={`Deactivate ${confirmDeactivate?.processName}?`}
        confirmLabel="Deactivate"
      />
    </div>
  );
}
