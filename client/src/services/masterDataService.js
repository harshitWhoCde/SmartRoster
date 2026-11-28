import api from './api';

export const employeeService = {
  async list(params = {}) {
    const res = await api.get('/employees', { params });
    return res.data.data;
  },
  async getById(id) {
    const res = await api.get(`/employees/${id}`);
    return res.data.data;
  },
  async create(payload) {
    const res = await api.post('/employees', payload);
    return res.data.data.employee;
  },
  async update(id, payload) {
    const res = await api.patch(`/employees/${id}`, payload);
    return res.data.data.employee;
  },
  async deactivate(id) {
    const res = await api.delete(`/employees/${id}`);
    return res.data.data.employee;
  },
};

export const brandService = {
  async list(params = {}) {
    const res = await api.get('/brands', { params });
    return res.data.data;
  },
  async getById(id) {
    const res = await api.get(`/brands/${id}`);
    return res.data.data;
  },
  async create(payload) {
    const res = await api.post('/brands', payload);
    return res.data.data.brand;
  },
  async update(id, payload) {
    const res = await api.patch(`/brands/${id}`, payload);
    return res.data.data.brand;
  },
  async deactivate(id) {
    const res = await api.delete(`/brands/${id}`);
    return res.data.data.brand;
  },
};

export const processService = {
  async list(params = {}) {
    const res = await api.get('/processes', { params });
    return res.data.data;
  },
  async getById(id) {
    const res = await api.get(`/processes/${id}`);
    return res.data.data;
  },
  async create(payload) {
    const res = await api.post('/processes', payload);
    return res.data.data.process;
  },
  async update(id, payload) {
    const res = await api.patch(`/processes/${id}`, payload);
    return res.data.data.process;
  },
  async deactivate(id) {
    const res = await api.delete(`/processes/${id}`);
    return res.data.data.process;
  },
};

export const podService = {
  async list(params = {}) {
    const res = await api.get('/pods', { params });
    return res.data.data;
  },
  async getById(id) {
    const res = await api.get(`/pods/${id}`);
    return res.data.data;
  },
  async create(payload) {
    const res = await api.post('/pods', payload);
    return res.data.data.pod;
  },
  async update(id, payload) {
    const res = await api.patch(`/pods/${id}`, payload);
    return res.data.data.pod;
  },
  async addMember(podId, employeeId) {
    const res = await api.post(`/pods/${podId}/members`, { employeeId });
    return res.data.data;
  },
  async removeMember(podId, employeeId) {
    const res = await api.delete(`/pods/${podId}/members/${employeeId}`);
    return res.data.data;
  },
  async deactivate(id) {
    const res = await api.delete(`/pods/${id}`);
    return res.data.data.pod;
  },
};
