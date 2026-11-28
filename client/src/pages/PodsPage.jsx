import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, Pencil, Plus, UserPlus, UserMinus } from 'lucide-react';
import { employeeService, podService } from '../services/masterDataService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

const podSchema = z.object({
  podName: z.string().trim().min(2, 'Pod name required'),
  podCode: z.string().trim().min(2, 'Pod code required'),
  podLeadId: z.string().optional().default(''),
  description: z.string().trim().optional().default(''),
});

export function PodsPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [data, setData] = useState({ items: [], pagination: null });
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detailModal, setDetailModal] = useState({ open: false, loading: false, data: null });
  const [selectedMemberId, setSelectedMemberId] = useState('');

  const form = useForm({
    resolver: zodResolver(podSchema),
    defaultValues: { podName: '', podCode: '', podLeadId: '', description: '' },
  });

  const loadPods = async (targetPage = page) => {
    setLoading(true);
    try {
      const res = await podService.list({ page: targetPage, limit: 15 });
      setData(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    employeeService
      .list({ limit: 100, isActive: 'true' })
      .then((res) => setEmployees(res.items || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadPods(page);
  }, [page]);

  const openCreate = () => {
    setEditing(null);
    form.reset({ podName: '', podCode: '', podLeadId: '', description: '' });
    setFormOpen(true);
  };

  const openEdit = (pod) => {
    setEditing(pod);
    form.reset({
      podName: pod.podName,
      podCode: pod.podCode,
      podLeadId: pod.podLeadId?._id || pod.podLeadId || '',
      description: pod.description || '',
    });
    setFormOpen(true);
  };

  const openDetails = async (pod) => {
    setDetailModal({ open: true, loading: true, data: null });
    try {
      const details = await podService.getById(pod._id);
      setDetailModal({ open: true, loading: false, data: details });
    } catch (err) {
      toast.error(err.message);
      setDetailModal({ open: false, loading: false, data: null });
    }
  };

  const onSubmit = async (values) => {
    const payload = {
      ...values,
      podLeadId: values.podLeadId || null,
    };
    try {
      if (editing) {
        await podService.update(editing._id, payload);
        toast.success('Pod updated');
      } else {
        await podService.create(payload);
        toast.success('Pod created');
      }
      setFormOpen(false);
      loadPods(page);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleAddMember = async () => {
    if (!selectedMemberId || !detailModal.data?.pod?._id) return;
    try {
      const updated = await podService.addMember(detailModal.data.pod._id, selectedMemberId);
      setDetailModal((d) => ({ ...d, data: updated }));
      setSelectedMemberId('');
      toast.success('Employee added to pod');
      loadPods(page);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRemoveMember = async (empId) => {
    if (!detailModal.data?.pod?._id) return;
    try {
      const updated = await podService.removeMember(detailModal.data.pod._id, empId);
      setDetailModal((d) => ({ ...d, data: updated }));
      toast.success('Employee removed from pod');
      loadPods(page);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    { key: 'podCode', header: 'Code' },
    { key: 'podName', header: 'Pod Name' },
    {
      key: 'podLeadId',
      header: 'Pod Lead',
      render: (row) => row.podLeadId?.fullName || <span className="text-slate-400">Unassigned</span>,
    },
    {
      key: 'employeeIds',
      header: 'Members',
      render: (row) => `${row.employeeIds?.length || 0} employees`,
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
            <button
              type="button"
              onClick={() => openEdit(row)}
              className="p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">
          Organize employees into operational pods and assign Pod Leads.
        </p>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
          >
            <Plus className="h-4 w-4" /> Create Pod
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
        title={editing ? 'Edit Pod' : 'Create Pod'}
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Pod Code
            </label>
            <input
              {...form.register('podCode')}
              placeholder="POD-ALPHA"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Pod Name
            </label>
            <input
              {...form.register('podName')}
              placeholder="Pod Alpha"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Pod Lead
            </label>
            <select
              {...form.register('podLeadId')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">No Pod Lead assigned</option>
              {employees.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.fullName} ({e.employeeCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={2}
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
              {editing ? 'Save Changes' : 'Create Pod'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={detailModal.open}
        onClose={() => setDetailModal({ open: false, loading: false, data: null })}
        title="Pod Members & Roster"
        maxWidth="max-w-3xl"
      >
        {detailModal.loading ? (
          <LoadingSpinner />
        ) : (
          detailModal.data && (
            <div className="space-y-4 text-sm">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-slate-900">
                    {detailModal.data.pod.podName} ({detailModal.data.pod.podCode})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Pod Lead: {detailModal.data.pod.podLeadId?.fullName || 'Unassigned'}
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-700">
                  {detailModal.data.employees.length} Members
                </span>
              </div>

              {isAdmin && (
                <div className="flex gap-2">
                  <select
                    value={selectedMemberId}
                    onChange={(e) => setSelectedMemberId(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Select employee to add to pod...</option>
                    {employees
                      .filter(
                        (e) =>
                          !detailModal.data.employees.some(
                            (m) => String(m._id) === String(e._id)
                          )
                      )
                      .map((e) => (
                        <option key={e._id} value={e._id}>
                          {e.fullName} ({e.employeeCode})
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddMember}
                    disabled={!selectedMemberId}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg disabled:opacity-50"
                  >
                    <UserPlus className="h-4 w-4" /> Add
                  </button>
                </div>
              )}

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {detailModal.data.employees.length ? (
                  detailModal.data.employees.map((emp) => (
                    <div key={emp._id} className="p-3 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-slate-900">
                          {emp.fullName} ({emp.employeeCode})
                        </p>
                        <p className="text-xs text-slate-500">{emp.designation}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge
                          status={emp.isActive ? emp.availabilityStatus : 'INACTIVE'}
                        />
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(emp._id)}
                            title="Remove from pod"
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                          >
                            <UserMinus className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="p-4 text-xs text-slate-500">No employees in this pod yet.</p>
                )}
              </div>
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
