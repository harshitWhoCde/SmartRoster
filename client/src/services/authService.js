import api from './api';

export const authService = {
  async login(credentials) {
    const res = await api.post('/auth/login', credentials);
    return res.data.data;
  },

  async logout() {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network errors on client-side logout
    }
  },

  async getMe() {
    const res = await api.get('/auth/me');
    return res.data.data.user;
  },

  async changePassword(payload) {
    const res = await api.post('/auth/change-password', payload);
    return res.data;
  },

  async listUsers(params = {}) {
    const res = await api.get('/auth/users', { params });
    return res.data.data;
  },

  async createUser(payload) {
    const res = await api.post('/auth/users', payload);
    return res.data.data.user;
  },

  async updateUserStatus(id, isActive) {
    const res = await api.patch(`/auth/users/${id}/status`, { isActive });
    return res.data.data.user;
  },
};
