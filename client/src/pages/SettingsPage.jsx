import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UserPlus, KeyRound, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authService } from '../services/authService';
import { ROLE_LABELS, ROLES } from '../utils/constants';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name is required'),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(8, 'Minimum 8 characters'),
  role: z.enum(['ADMIN', 'POD_LEAD', 'EMPLOYEE']),
});

export function SettingsPage() {
  const { user, isAdmin } = useAuth();
  const toast = useToast();

  const [usersData, setUsersData] = useState({ items: [], pagination: null });
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const pwForm = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });

  const userForm = useForm({
    resolver: zodResolver(createUserSchema),
    defaultValues: { name: '', email: '', password: '', role: 'EMPLOYEE' },
  });

  const fetchUsers = async (page = 1) => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    try {
      const res = await authService.listUsers({ page, limit: 10 });
      setUsersData(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [isAdmin]);

  const handlePasswordChange = async (values) => {
    try {
      await authService.changePassword(values);
      toast.success('Password updated successfully');
      pwForm.reset();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleCreateUser = async (values) => {
    try {
      await authService.createUser(values);
      toast.success('User account created');
      userForm.reset();
      setCreateOpen(false);
      fetchUsers();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const toggleUserStatus = async (target) => {
    try {
      await authService.updateUserStatus(target._id, !target.isActive);
      toast.success(`User ${target.isActive ? 'deactivated' : 'activated'}`);
      fetchUsers();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    { key: 'name', header: 'Name' },
    { key: 'email', header: 'Email' },
    {
      key: 'role',
      header: 'Role',
      render: (row) => (
        <span className="text-xs font-medium text-slate-700">
          {ROLE_LABELS[row.role] || row.role}
        </span>
      ),
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (row) => (
        <StatusBadge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) =>
        row._id !== user?._id ? (
          <button
            type="button"
            onClick={() => toggleUserStatus(row)}
            className="text-xs font-medium text-slate-700 hover:text-slate-950 underline"
          >
            {row.isActive ? 'Deactivate' : 'Activate'}
          </button>
        ) : (
          <span className="text-xs text-slate-400">Current user</span>
        ),
    },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Shield className="h-4 w-4 text-slate-500" />
            Account Profile
          </h2>
          <div className="text-sm space-y-2 text-slate-700">
            <p>
              <span className="text-slate-500">Name:</span>{' '}
              <span className="font-medium text-slate-900">{user?.name}</span>
            </p>
            <p>
              <span className="text-slate-500">Email:</span>{' '}
              <span className="font-medium text-slate-900">{user?.email}</span>
            </p>
            <p>
              <span className="text-slate-500">Role:</span>{' '}
              <span className="font-medium text-slate-900">
                {ROLE_LABELS[user?.role] || user?.role}
              </span>
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-3">
            <KeyRound className="h-4 w-4 text-slate-500" />
            Change Password
          </h2>
          <form
            onSubmit={pwForm.handleSubmit(handlePasswordChange)}
            className="space-y-3"
          >
            <div>
              <input
                type="password"
                placeholder="Current password"
                {...pwForm.register('currentPassword')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              {pwForm.formState.errors.currentPassword && (
                <p className="text-xs text-rose-600 mt-1">
                  {pwForm.formState.errors.currentPassword.message}
                </p>
              )}
            </div>
            <div>
              <input
                type="password"
                placeholder="New password (min 8 chars)"
                {...pwForm.register('newPassword')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              {pwForm.formState.errors.newPassword && (
                <p className="text-xs text-rose-600 mt-1">
                  {pwForm.formState.errors.newPassword.message}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={pwForm.formState.isSubmitting}
              className="px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
            >
              Update Password
            </button>
          </form>
        </div>
      </div>

      {isAdmin && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              User Accounts & Role Access
            </h2>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
            >
              <UserPlus className="h-4 w-4" />
              Add User Account
            </button>
          </div>
          <DataTable
            columns={columns}
            data={usersData.items}
            loading={loadingUsers}
            pagination={usersData.pagination}
            onPageChange={fetchUsers}
          />
        </div>
      )}

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create User Account"
      >
        <form
          onSubmit={userForm.handleSubmit(handleCreateUser)}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Full Name
            </label>
            <input
              type="text"
              {...userForm.register('name')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {userForm.formState.errors.name && (
              <p className="text-xs text-rose-600 mt-1">
                {userForm.formState.errors.name.message}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Email
            </label>
            <input
              type="email"
              {...userForm.register('email')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {userForm.formState.errors.email && (
              <p className="text-xs text-rose-600 mt-1">
                {userForm.formState.errors.email.message}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Temporary Password
            </label>
            <input
              type="password"
              {...userForm.register('password')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {userForm.formState.errors.password && (
              <p className="text-xs text-rose-600 mt-1">
                {userForm.formState.errors.password.message}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Role
            </label>
            <select
              {...userForm.register('role')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {Object.values(ROLES).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={userForm.formState.isSubmitting}
              className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg"
            >
              Create Account
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
