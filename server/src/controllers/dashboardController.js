import * as dashboardService from '../services/dashboardService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getOverview = asyncHandler(async (req, res) => {
  const data = await dashboardService.getDashboardOverview(req.user);
  res.status(200).json({
    success: true,
    data,
  });
});
