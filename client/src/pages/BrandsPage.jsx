import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, Pencil, Plus, Search, Ban } from 'lucide-react';
import { brandService } from '../services/masterDataService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

const brandSchema = z.object({
  brandName: z.string().trim().min(2, 'Brand name required'),
  brandCode: z.string().trim().min(2, 'Brand code required'),
  description: z.string().trim().optional().default(''),
  isActive: z.boolean().default(true),
});

export function BrandsPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [data, setData] = useState({ items: [], pagination: null });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(null);
  const [detailModal, setDetailModal] = useState({ open: false, loading: false, data: null });

  const form = useForm({
    resolver: zodResolver(brandSchema),
    defaultValues: { brandName: '', brandCode: '', description: '', isActive: true },
  });

  const loadBrands = async (targetPage = page, targetSearch = search) => {
    setLoading(true);
    try {
      const res = await brandService.list({
        page: targetPage,
        limit: 15,
        ...(targetSearch ? { search: targetSearch } : {}),
      });
      setData(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBrands(page, search);
  }, [page]);

  const openCreate = () => {
    setEditing(null);
    form.reset({ brandName: '', brandCode: '', description: '', isActive: true });
    setFormOpen(true);
  };

  const openEdit = (brand) => {
    setEditing(brand);
    form.reset({
      brandName: brand.brandName,
      brandCode: brand.brandCode,
      description: brand.description || '',
      isActive: brand.isActive,
    });
    setFormOpen(true);
  };

  const openDetails = async (brand) => {
    setDetailModal({ open: true, loading: true, data: null });
    try {
      const details = await brandService.getById(brand._id);
      setDetailModal({ open: true, loading: false, data: details });
    } catch (err) {
      toast.error(err.message);
      setDetailModal({ open: false, loading: false, data: null });
    }
  };

  const onSubmit = async (values) => {
    try {
      if (editing) {
        await brandService.update(editing._id, values);
        toast.success('Brand updated');
      } else {
        await brandService.create(values);
        toast.success('Brand created');
      }
      setFormOpen(false);
      loadBrands(page, search);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeactivate = async () => {
    if (!confirmDeactivate) return;
    try {
      await brandService.deactivate(confirmDeactivate._id);
      toast.success('Brand deactivated');
      setConfirmDeactivate(null);
      loadBrands(page, search);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    { key: 'brandCode', header: 'Code' },
    { key: 'brandName', header: 'Brand Name' },
    {
      key: 'description',
      header: 'Description',
      render: (row) => (
        <span className="text-slate-500 max-w-xs truncate block">
          {row.description || '-'}
        </span>
      ),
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search brands..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') loadBrands(1, search);
              }}
              className="pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white w-64"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setPage(1);
              loadBrands(1, search);
            }}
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
            <Plus className="h-4 w-4" /> Add Brand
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
        title={editing ? 'Edit Brand' : 'Add New Brand'}
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Brand Code
            </label>
            <input
              {...form.register('brandCode')}
              placeholder="NIKE"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Brand Name
            </label>
            <input
              {...form.register('brandName')}
              placeholder="Nike"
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
              {editing ? 'Save Changes' : 'Create Brand'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={detailModal.open}
        onClose={() => setDetailModal({ open: false, loading: false, data: null })}
        title="Brand Operations Overview"
        maxWidth="max-w-3xl"
      >
        {detailModal.loading ? (
          <LoadingSpinner />
        ) : (
          detailModal.data && (
            <div className="space-y-4 text-sm">
              <div>
                <h3 className="font-semibold text-slate-900">
                  {detailModal.data.brand.brandName} ({detailModal.data.brand.brandCode})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {detailModal.data.brand.description || 'No description provided.'}
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-slate-900 mb-2">
                  Assigned Employees ({detailModal.data.assignments.length})
                </h4>
                {detailModal.data.assignments.length ? (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {detailModal.data.assignments.map((a) => (
                      <div key={a._id} className="p-3 flex justify-between">
                        <span>
                          <strong>{a.employeeId?.fullName}</strong> — {a.processId?.processName}
                        </span>
                        <span className="text-xs text-slate-500">
                          Priority {a.priority} • {a.allocationPercentage}%
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No employees assigned yet.</p>
                )}
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 mb-2">
                  Working Rules ({detailModal.data.workingRules.length})
                </h4>
                {detailModal.data.workingRules.length ? (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {detailModal.data.workingRules.map((r) => (
                      <div key={r._id} className="p-3 flex justify-between">
                        <span>
                          <strong>{r.processId?.processName}</strong> ({r.operatingPattern.replace(/_/g, ' ')})
                        </span>
                        <span className="text-xs text-slate-500">
                          Min Staff: {r.minimumStaffRequired} • {r.shiftStartTime}–{r.shiftEndTime}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No working rules configured.</p>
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
        title="Deactivate Brand"
        message={`Deactivate ${confirmDeactivate?.brandName}?`}
        confirmLabel="Deactivate"
      />
    </div>
  );
}
