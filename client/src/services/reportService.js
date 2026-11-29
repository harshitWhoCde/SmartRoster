import api from './api';

export const reportService = {
  async getMonthly(month, year) {
    const res = await api.get('/reports/monthly', { params: { month, year } });
    return res.data.data;
  },
  async downloadCsv(month, year, type = 'employees') {
    const res = await api.get('/reports/monthly/export', {
      params: { month, year, type },
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `smart-roster-${type}-${year}-${String(month).padStart(2, '0')}.csv`
    );
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
