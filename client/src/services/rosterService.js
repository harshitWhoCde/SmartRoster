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
};
