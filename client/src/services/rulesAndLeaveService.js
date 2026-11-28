import api from './api';

export const workingRuleService = {
  async list(params = {}) {
    const res = await api.get('/working-rules', { params });
    return res.data.data;
  },
  async create(payload) {
    const res = await api.post('/working-rules', payload);
    return res.data.data.rule;
  },
  async update(id, payload) {
    const res = await api.patch(`/working-rules/${id}`, payload);
    return res.data.data.rule;
  },
  async deactivate(id) {
    const res = await api.delete(`/working-rules/${id}`);
    return res.data.data.rule;
  },
};

export const leaveService = {
  async list(params = {}) {
    const res = await api.get('/leaves', { params });
    return res.data.data;
  },
  async submit(payload) {
    const res = await api.post('/leaves', payload);
    return res.data.data.leave;
  },
  async review(id, payload) {
    const res = await api.patch(`/leaves/${id}/review`, payload);
    return res.data.data;
  },
};

export const holidayService = {
  async list(params = {}) {
    const res = await api.get('/holidays', { params });
    return res.data.data;
  },
  async create(payload) {
    const res = await api.post('/holidays', payload);
    return res.data.data.holiday;
  },
  async update(id, payload) {
    const res = await api.patch(`/holidays/${id}`, payload);
    return res.data.data.holiday;
  },
  async deactivate(id) {
    const res = await api.delete(`/holidays/${id}`);
    return res.data.data.holiday;
  },
};
