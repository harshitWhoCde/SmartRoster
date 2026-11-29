import api from './api';

export const rosterService = {
  async list(params = {}) {
    const res = await api.get('/rosters', { params });
    return res.data.data;
  },
  async getById(id) {
    const res = await api.get(`/rosters/${id}`);
    return res.data.data;
  },
  async generate(payload) {
    const res = await api.post('/rosters/generate', payload);
    return res.data.data;
  },
  async validate(id) {
    const res = await api.post(`/rosters/${id}/validate`);
    return res.data.data;
  },
  async publish(id) {
    const res = await api.post(`/rosters/${id}/publish`);
    return res.data.data.roster;
  },
  async unpublish(id) {
    const res = await api.post(`/rosters/${id}/unpublish`);
    return res.data.data.roster;
  },
  async previewEntryEdit(rosterId, payload) {
    const res = await api.post(`/rosters/${rosterId}/entries/preview`, payload);
    return res.data.data;
  },
  async applyEntryEdit(rosterId, payload) {
    const res = await api.patch(`/rosters/${rosterId}/entries`, payload);
    return res.data.data;
  },
  async getAuditLogs(rosterId) {
    const res = await api.get(`/rosters/${rosterId}/audit-logs`);
    return res.data.data;
  },
  async getRevalidationPlan(rosterId) {
    const res = await api.get(`/rosters/${rosterId}/revalidation-plan`);
    return res.data.data;
  },
  async revalidateAffected(rosterId, payload) {
    const res = await api.post(`/rosters/${rosterId}/revalidate-affected`, payload);
    return res.data.data;
  },
};
