import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Check, X, Calendar, Trash2 } from 'lucide-react';
import { holidayService, leaveService } from '../services/rulesAndLeaveService';
import { employeeService } from '../services/masterDataService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';

const leaveSchema = z
  .object({
    employeeId: z.string().optional().default(''),
    leaveType: z.enum(['PLANNED_LEAVE', 'SICK_LEAVE', 'COMP_OFF']),
    startDate: z.string().min(1, 'Start date required'),
    endDate: z.string().min(1, 'End date required'),
    reason: z.string().trim().min(3, 'Please provide a brief reason'),
  })
  .refine((d) => new Date(d.endDate) >= new Date(d.startDate), {
    message: 'End date cannot precede start date',
    path: ['endDate'],
  });

const holidaySchema = z.object({
  holidayName: z.string().trim().min(2, 'Holiday name required'),
  date: z.string().min(1, 'Date required'),
  holidayType: z.enum(['NATIONAL', 'REGIONAL', 'COMPANY', 'OPTIONAL']),
  description: z.string().trim().optional().default(''),
});

export function LeavesHolidaysPage() {
  const { isAdmin, isPodLead, isEmployee } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState('leaves');
  const [leavesData, setLeavesData] = useState({ items: [], pagination: null });
  const [holidaysData, setHolidaysData] = useState({ items: [], pagination: null });
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [leaveStatusFilter, setLeaveStatusFilter] = useState('');
  const [leavePage, setLeavePage] = useState(1);

  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [impactBanner, setImpactBanner] = useState(null);

  const leaveForm = useForm({
    resolver: zodResolver(leaveSchema),
    defaultValues: {
      employeeId: '',
      leaveType: 'PLANNED_LEAVE',
      startDate: '',
      endDate: '',
      reason: '',
    },
  });

  const holidayForm = useForm({
    resolver: zodResolver(holidaySchema),
    defaultValues: {
      holidayName: '',
      date: '',
      holidayType: 'NATIONAL',
      description: '',
    },
  });

  const loadLeaves = async (page = leavePage, status = leaveStatusFilter) => {
    setLoading(true);
    try {
      const params = { page, limit: 15 };
      if (status) params.status = status;
      const res = await leaveService.list(params);
      setLeavesData(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadHolidays = async () => {
    setLoading(true);
    try {
      const res = await holidayService.list({ limit: 50 });
      setHolidaysData(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isEmployee) {
      employeeService
        .list({ limit: 100, isActive: 'true' })
        .then((res) => setEmployees(res.items || []))
        .catch(() => {});
    }
  }, [isEmployee]);

  useEffect(() => {
    if (tab === 'leaves') loadLeaves(leavePage, leaveStatusFilter);
    else loadHolidays();
  }, [tab, leavePage, leaveStatusFilter]);

  const handleLeaveSubmit = async (values) => {
    const payload = {
      leaveType: values.leaveType,
      startDate: values.startDate,
      endDate: values.endDate,
      reason: values.reason,
      ...(values.employeeId ? { employeeId: values.employeeId } : {}),
    };
    try {
      await leaveService.submit(payload);
      toast.success('Leave request submitted (Pending approval)');
      leaveForm.reset();
      setLeaveModalOpen(false);
      loadLeaves(1, leaveStatusFilter);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleReviewLeave = async (leaveId, decision) => {
    try {
      const res = await leaveService.review(leaveId, { decision });
      toast.success(`Leave ${decision.toLowerCase()}`);
      if (res.rosterImpact?.hasImpact) {
        setImpactBanner(res.rosterImpact);
        toast.warning(
          `Roster impact detected on ${res.rosterImpact.affectedDates.join(', ')}`
        );
      }
      loadLeaves(leavePage, leaveStatusFilter);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleHolidaySubmit = async (values) => {
    try {
      await holidayService.create(values);
      toast.success('Public holiday added');
      holidayForm.reset();
      setHolidayModalOpen(false);
      loadHolidays();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeleteHoliday = async (id) => {
    try {
      await holidayService.deactivate(id);
      toast.success('Holiday removed');
      loadHolidays();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const leaveColumns = [
    {
      key: 'employee',
      header: 'Employee',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">
            {row.employeeId?.fullName || 'Self'}
          </p>
          <p className="text-xs text-slate-500">{row.employeeId?.employeeCode}</p>
        </div>
      ),
    },
    {
      key: 'leaveType',
      header: 'Type',
      render: (row) => (
        <span className="text-xs font-medium text-slate-800">
          {row.leaveType.replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      key: 'dates',
      header: 'Dates',
      render: (row) =>
        `${String(row.startDate).slice(0, 10)} → ${String(row.endDate).slice(0, 10)}`,
    },
    {
      key: 'reason',
      header: 'Reason',
      render: (row) => (
        <span className="max-w-xs truncate block text-slate-600">{row.reason}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    ...(isAdmin || isPodLead
      ? [
          {
            key: 'actions',
            header: 'Review',
            render: (row) =>
              row.status === 'PENDING' ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleReviewLeave(row._id, 'APPROVED')}
                    title="Approve"
                    className="p-1.5 rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewLeave(row._id, 'REJECTED')}
                    title="Reject"
                    className="p-1.5 rounded-md bg-rose-50 text-rose-700 hover:bg-rose-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <span className="text-xs text-slate-400">
                  {row.approvedBy?.name ? `By ${row.approvedBy.name}` : 'Reviewed'}
                </span>
              ),
          },
        ]
      : []),
  ];

  const holidayColumns = [
    {
      key: 'date',
      header: 'Date',
      render: (row) => (
        <span className="font-medium text-slate-900">
          {String(row.date).slice(0, 10)}
        </span>
      ),
    },
    { key: 'holidayName', header: 'Holiday Name' },
    {
      key: 'holidayType',
      header: 'Type',
      render: (row) => <StatusBadge status="PUBLIC_HOLIDAY" label={row.holidayType} />,
    },
    {
      key: 'scope',
      header: 'Scope',
      render: (row) => row.applicableTo?.scope || 'ALL',
    },
    ...(isAdmin
      ? [
          {
            key: 'actions',
            header: 'Actions',
            render: (row) => (
              <button
                type="button"
                onClick={() => handleDeleteHoliday(row._id)}
                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('leaves')}
            className={`px-4 py-1.5 text-sm font-medium rounded-md ${
              tab === 'leaves' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Leave & Comp-Off Requests
          </button>
          <button
            type="button"
            onClick={() => setTab('holidays')}
            className={`px-4 py-1.5 text-sm font-medium rounded-md ${
              tab === 'holidays' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Public Holidays
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          {tab === 'leaves' && (
            <>
              <select
                value={leaveStatusFilter}
                onChange={(e) => {
                  setLeaveStatusFilter(e.target.value);
                  setLeavePage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">All Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </select>
              <button
                type="button"
                onClick={() => setLeaveModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
              >
                <Plus className="h-4 w-4" /> Request Leave
              </button>
            </>
          )}

          {tab === 'holidays' && isAdmin && (
            <button
              type="button"
              onClick={() => setHolidayModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
            >
              <Calendar className="h-4 w-4" /> Add Holiday
            </button>
          )}
        </div>
      </div>

      {impactBanner && (
        <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-amber-900">
              Existing Roster Impacted by Leave Approval
            </p>
            <p className="text-xs text-amber-800 mt-0.5">
              {impactBanner.affectedEntriesCount} scheduled working shift(s) on{' '}
              {impactBanner.affectedDates.join(', ')} were flagged for revalidation, and{' '}
              {impactBanner.conflictsCreated} conflict alert(s) were created. Review them in
              Conflicts & Alerts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setImpactBanner(null)}
            className="text-amber-700 hover:text-amber-900 text-xs font-medium"
          >
            Dismiss
          </button>
        </div>
      )}

      {tab === 'leaves' ? (
        <DataTable
          columns={leaveColumns}
          data={leavesData.items}
          loading={loading}
          pagination={leavesData.pagination}
          onPageChange={setLeavePage}
        />
      ) : (
        <DataTable
          columns={holidayColumns}
          data={holidaysData.items}
          loading={loading}
        />
      )}

      <Modal
        isOpen={leaveModalOpen}
        onClose={() => setLeaveModalOpen(false)}
        title="Submit Leave / Comp-Off Request"
      >
        <form onSubmit={leaveForm.handleSubmit(handleLeaveSubmit)} className="space-y-4">
          {!isEmployee && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Employee (optional if submitting for yourself)
              </label>
              <select
                {...leaveForm.register('employeeId')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select Employee...</option>
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Leave Type
            </label>
            <select
              {...leaveForm.register('leaveType')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="PLANNED_LEAVE">Planned Leave</option>
              <option value="SICK_LEAVE">Sick Leave</option>
              <option value="COMP_OFF">Comp-Off</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Start Date
              </label>
              <input
                type="date"
                {...leaveForm.register('startDate')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                End Date
              </label>
              <input
                type="date"
                {...leaveForm.register('endDate')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              {leaveForm.formState.errors.endDate && (
                <p className="text-xs text-rose-600 mt-1">
                  {leaveForm.formState.errors.endDate.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason</label>
            <textarea
              rows={3}
              {...leaveForm.register('reason')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setLeaveModalOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg"
            >
              Submit Request
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={holidayModalOpen}
        onClose={() => setHolidayModalOpen(false)}
        title="Add Public Holiday"
      >
        <form onSubmit={holidayForm.handleSubmit(handleHolidaySubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Holiday Name
            </label>
            <input
              {...holidayForm.register('holidayName')}
              placeholder="Christmas Day"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                {...holidayForm.register('date')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
              <select
                {...holidayForm.register('holidayType')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="NATIONAL">National</option>
                <option value="REGIONAL">Regional</option>
                <option value="COMPANY">Company</option>
                <option value="OPTIONAL">Optional</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              {...holidayForm.register('description')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setHolidayModalOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg"
            >
              Add Holiday
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
