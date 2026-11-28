import api from './api';

export const assignmentService = {
  async list(params = {}) {
    const res = await api.get('/assignments', { params });
    return res.data.data;
  },
  async create(payload) {
    const res = await api.post('/assignments', payload);
    return res.data.data.assignment;
  },
  async update(id, payload) {
    const res = await api.patch(`/assignments/${id}`, payload);
    return res.data.data.assignment;
  },
  async deactivate(id) {
    const res = await api.delete(`/assignments/${id}`);
    return res.data.data.assignment;
  },
};
