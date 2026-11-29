import api from './api';

export const conflictService = {
  async list(params = {}) {
    const res = await api.get('/conflicts', { params });
    return res.data.data;
  },
  async resolve(id, payload) {
    const res = await api.patch(`/conflicts/${id}/resolve`, payload);
    return res.data.data.conflict;
  },
};
