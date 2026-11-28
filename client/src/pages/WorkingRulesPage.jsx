import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Pencil, Plus, Ban } from 'lucide-react';
import { workingRuleService } from '../services/rulesAndLeaveService';
import { brandService, processService } from '../services/masterDataService';
import { useToast } from '../context/ToastContext';
import { WEEKDAYS } from '../utils/constants';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

const PATTERNS = [
  { value: 'EVERY_DAY', label: 'Every Day (7 days + Holidays)' },
  {
    value: 'EVERY_DAY_EXCEPT_PUBLIC_HOLIDAYS',
    label: 'Every Day Except Public Holidays',
  },
  {
    value: 'WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS',
    label: 'Mon–Fri Except Public Holidays',
  },
  { value: 'CUSTOM', label: 'Custom Schedule' },
];

const ruleSchema = z
  .object({
    brandId: z.string().min(1, 'Brand is required'),
    processId: z.string().min(1, 'Process is required'),
    operatingPattern: z.enum([
      'EVERY_DAY',
      'EVERY_DAY_EXCEPT_PUBLIC_HOLIDAYS',
      'WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS',
      'CUSTOM',
    ]),
    workingDays: z.array(z.number()).min(1, 'Select at least one working day'),
    includeSundays: z.boolean(),
    includePublicHolidays: z.boolean(),
    minimumStaffRequired: z.coerce.number().int().min(0),
    shiftStartTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:mm required'),
    shiftEndTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:mm required'),
    effectiveFrom: z.string().min(1, 'Effective from date required'),
    effectiveTo: z.string().optional().default(''),
    dayOverrides: z.record(z.string()).optional().default({}),
  })
  .refine((d) => d.shiftStartTime !== d.shiftEndTime, {
    message: 'Shift end time must differ from start time',
    path: ['shiftEndTime'],
  });

export function WorkingRulesPage() {
  const toast = useToast();
  const [data, setData] = useState({ items: [], pagination: null });
  const [brands, setBrands] = useState([]);
  const [processes, setProcesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ brandId: '', processId: '', page: 1 });

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(null);

  const form = useForm({
    resolver: zodResolver(ruleSchema),
    defaultValues: {
      brandId: '',
      processId: '',
      operatingPattern: 'WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS',
      workingDays: [1, 2, 3, 4, 5],
      includeSundays: false,
      includePublicHolidays: false,
      minimumStaffRequired: 1,
      shiftStartTime: '09:00',
      shiftEndTime: '18:00',
      effectiveFrom: new Date().toISOString().slice(0, 10),
      effectiveTo: '',
      dayOverrides: {},
    },
  });

  const loadRules = async (next = filters) => {
    setLoading(true);
    try {
      const params = { page: next.page, limit: 15, isActive: 'true' };
      if (next.brandId) params.brandId = next.brandId;
      if (next.processId) params.processId = next.processId;
      const res = await workingRuleService.list(params);
      setData(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.all([
      brandService.list({ limit: 100, isActive: 'true' }),
      processService.list({ limit: 100, isActive: 'true' }),
    ])
      .then(([bRes, pRes]) => {
        setBrands(bRes.items || []);
        setProcesses(pRes.items || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadRules(filters);
  }, [filters.page, filters.brandId, filters.processId]);

  const applyPatternPreset = (pattern) => {
    form.setValue('operatingPattern', pattern);
    if (pattern === 'EVERY_DAY') {
      form.setValue('workingDays', [0, 1, 2, 3, 4, 5, 6]);
      form.setValue('includeSundays', true);
      form.setValue('includePublicHolidays', true);
    } else if (pattern === 'EVERY_DAY_EXCEPT_PUBLIC_HOLIDAYS') {
      form.setValue('workingDays', [0, 1, 2, 3, 4, 5, 6]);
      form.setValue('includeSundays', true);
      form.setValue('includePublicHolidays', false);
    } else if (pattern === 'WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS') {
      form.setValue('workingDays', [1, 2, 3, 4, 5]);
      form.setValue('includeSundays', false);
      form.setValue('includePublicHolidays', false);
    }
  };

  const toggleDay = (dayVal) => {
    const curr = form.getValues('workingDays') || [];
    const next = curr.includes(dayVal)
      ? curr.filter((d) => d !== dayVal)
      : [...curr, dayVal].sort();
    form.setValue('workingDays', next);
    form.setValue('includeSundays', next.includes(0));
  };

  const openCreate = () => {
    setEditing(null);
    form.reset({
      brandId: '',
      processId: '',
      operatingPattern: 'WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS',
      workingDays: [1, 2, 3, 4, 5],
      includeSundays: false,
      includePublicHolidays: false,
      minimumStaffRequired: 1,
      shiftStartTime: '09:00',
      shiftEndTime: '18:00',
      effectiveFrom: new Date().toISOString().slice(0, 10),
      effectiveTo: '',
      dayOverrides: {},
    });
    setFormOpen(true);
  };

  const openEdit = (rule) => {
    setEditing(rule);
    const overrides = {};
    if (rule.requiredStaffByDay) {
      for (const [k, v] of Object.entries(rule.requiredStaffByDay)) {
        if (v !== undefined && v !== null) overrides[k] = String(v);
      }
    }
    form.reset({
      brandId: rule.brandId?._id || rule.brandId || '',
      processId: rule.processId?._id || rule.processId || '',
      operatingPattern: rule.operatingPattern,
      workingDays: rule.workingDays || [1, 2, 3, 4, 5],
      includeSundays: Boolean(rule.includeSundays),
      includePublicHolidays: Boolean(rule.includePublicHolidays),
      minimumStaffRequired: rule.minimumStaffRequired ?? 1,
      shiftStartTime: rule.shiftStartTime || '09:00',
      shiftEndTime: rule.shiftEndTime || '18:00',
      effectiveFrom: rule.effectiveFrom ? String(rule.effectiveFrom).slice(0, 10) : '',
      effectiveTo: rule.effectiveTo ? String(rule.effectiveTo).slice(0, 10) : '',
      dayOverrides: overrides,
    });
    setFormOpen(true);
  };

  const onSubmit = async (values) => {
    const requiredStaffByDay = {};
    for (const [k, v] of Object.entries(values.dayOverrides || {})) {
      if (v !== '' && v !== undefined && v !== null) {
        requiredStaffByDay[k] = Number(v);
      }
    }

    const payload = {
      brandId: values.brandId,
      processId: values.processId,
      operatingPattern: values.operatingPattern,
      workingDays: values.workingDays,
      includeSundays: values.includeSundays,
      includePublicHolidays: values.includePublicHolidays,
      minimumStaffRequired: values.minimumStaffRequired,
      requiredStaffByDay,
      shiftStartTime: values.shiftStartTime,
      shiftEndTime: values.shiftEndTime,
      effectiveFrom: values.effectiveFrom,
      effectiveTo: values.effectiveTo || null,
      isActive: true,
    };

    try {
      if (editing) {
        await workingRuleService.update(editing._id, payload);
        toast.success('Working rule updated');
      } else {
        await workingRuleService.create(payload);
        toast.success('Working rule created');
      }
      setFormOpen(false);
      loadRules(filters);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeactivate = async () => {
    if (!confirmDeactivate) return;
    try {
      await workingRuleService.deactivate(confirmDeactivate._id);
      toast.success('Working rule deactivated');
      setConfirmDeactivate(null);
      loadRules(filters);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const selectedDays = form.watch('workingDays') || [];

  const columns = [
    {
      key: 'brandProcess',
      header: 'Brand & Process',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.brandId?.brandName}</p>
          <p className="text-xs text-slate-500">{row.processId?.processName}</p>
        </div>
      ),
    },
    {
      key: 'pattern',
      header: 'Operating Pattern',
      render: (row) => (
        <div>
          <p className="text-xs font-medium text-slate-800">
            {row.operatingPattern.replace(/_/g, ' ')}
          </p>
          <p className="text-xs text-slate-500">
            {(row.workingDays || [])
              .map((d) => WEEKDAYS.find((w) => w.value === d)?.short)
              .join(', ')}
          </p>
        </div>
      ),
    },
    {
      key: 'shift',
      header: 'Shift Window',
      render: (row) => `${row.shiftStartTime} – ${row.shiftEndTime}`,
    },
    {
      key: 'staff',
      header: 'Min Staffing',
      render: (row) => {
        const overrides = Object.entries(row.requiredStaffByDay || {}).filter(
          ([, v]) => v !== undefined && v !== null
        );
        return (
          <div>
            <p className="font-medium text-slate-800">{row.minimumStaffRequired} staff</p>
            {overrides.length > 0 && (
              <p className="text-[11px] text-slate-500">
                {overrides
                  .map(([d, v]) => `${WEEKDAYS.find((w) => w.value === Number(d))?.short}:${v}`)
                  .join(', ')}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: 'holidays',
      header: 'Holidays',
      render: (row) => (
        <StatusBadge
          status={row.includePublicHolidays ? 'ACTIVE' : 'INACTIVE'}
          label={row.includePublicHolidays ? 'Operates' : 'Off'}
        />
      ),
    },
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
          <button
            type="button"
            onClick={() => setConfirmDeactivate(row)}
            className="p-1.5 text-rose-600 hover:text-rose-700 rounded-md hover:bg-rose-50"
          >
            <Ban className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={filters.brandId}
            onChange={(e) => setFilters((f) => ({ ...f, brandId: e.target.value, page: 1 }))}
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
            onChange={(e) => setFilters((f) => ({ ...f, processId: e.target.value, page: 1 }))}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Processes</option>
            {processes.map((p) => (
              <option key={p._id} value={p._id}>
                {p.processName}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
        >
          <Plus className="h-4 w-4" /> Add Working Rule
        </button>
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
        title={editing ? 'Edit Working Rule' : 'Configure Brand + Process Working Rule'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Brand</label>
              <select
                {...form.register('brandId')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select Brand...</option>
                {brands.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.brandName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Process</label>
              <select
                {...form.register('processId')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select Process...</option>
                {processes.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.processName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Operating Pattern
            </label>
            <select
              value={form.watch('operatingPattern')}
              onChange={(e) => applyPatternPreset(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {PATTERNS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Operating Days
            </label>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const active = selectedDays.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(day.value)}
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

          <div className="flex flex-wrap gap-5 text-sm text-slate-700">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" {...form.register('includeSundays')} />
              Operates on Sundays
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" {...form.register('includePublicHolidays')} />
              Operates on Public Holidays
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default Min Staff
              </label>
              <input
                type="number"
                min="0"
                {...form.register('minimumStaffRequired')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Shift Start
              </label>
              <input
                type="time"
                {...form.register('shiftStartTime')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Shift End
              </label>
              <input
                type="time"
                {...form.register('shiftEndTime')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Effective From
              </label>
              <input
                type="date"
                {...form.register('effectiveFrom')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Optional Per-Weekday Minimum Staff Overrides (leave blank for default)
            </label>
            <div className="grid grid-cols-7 gap-2">
              {WEEKDAYS.map((day) => (
                <div key={day.value}>
                  <span className="block text-[11px] text-slate-500 text-center mb-1">
                    {day.short}
                  </span>
                  <input
                    type="number"
                    min="0"
                    placeholder="-"
                    {...form.register(`dayOverrides.${day.value}`)}
                    className="w-full px-2 py-1.5 text-xs text-center border border-slate-300 rounded-lg"
                  />
                </div>
              ))}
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
              className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg"
            >
              {editing ? 'Save Changes' : 'Create Rule'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmDeactivate)}
        onClose={() => setConfirmDeactivate(null)}
        onConfirm={handleDeactivate}
        title="Deactivate Working Rule"
        message={`Deactivate working rule for ${confirmDeactivate?.brandId?.brandName} (${confirmDeactivate?.processId?.processName})?`}
        confirmLabel="Deactivate"
      />
    </div>
  );
}
