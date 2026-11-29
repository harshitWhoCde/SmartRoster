import { z } from 'zod';
import * as reportService from '../services/reportService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const monthlyReportSchema = {
  query: z.object({
    month: z.coerce.number().int().min(1).max(12),
    year: z.coerce.number().int().min(2020).max(2100),
    type: z.enum(['employees', 'brands']).optional().default('employees'),
  }),
};

export const getMonthly = asyncHandler(async (req, res) => {
  const report = await reportService.getMonthlyReport(req.query, req.user);
  res.status(200).json({ success: true, data: report });
});

export const exportMonthlyCsv = asyncHandler(async (req, res) => {
  const report = await reportService.getMonthlyReport(req.query, req.user);
  const csv = reportService.buildCsvFromReport(report, req.query.type);
  const filename = `smart-roster-${req.query.type}-${req.query.year}-${String(req.query.month).padStart(2, '0')}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
});
