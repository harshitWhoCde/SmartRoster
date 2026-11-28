import * as holidayService from '../services/holidayService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const list = asyncHandler(async (req, res) => {
  const data = await holidayService.listHolidays(req.query);
  res.status(200).json({ success: true, data });
});

export const create = asyncHandler(async (req, res) => {
  const holiday = await holidayService.createHoliday(req.body);
  res.status(201).json({
    success: true,
    message: 'Public holiday added successfully',
    data: { holiday },
  });
});

export const update = asyncHandler(async (req, res) => {
  const holiday = await holidayService.updateHoliday(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Public holiday updated successfully',
    data: { holiday },
  });
});

export const deactivate = asyncHandler(async (req, res) => {
  const holiday = await holidayService.deactivateHoliday(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Public holiday deactivated successfully',
    data: { holiday },
  });
});
