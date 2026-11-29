import * as conflictService from '../services/conflictService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const list = asyncHandler(async (req, res) => {
  const data = await conflictService.listConflicts(req.query, req.user);
  res.status(200).json({ success: true, data });
});

export const resolve = asyncHandler(async (req, res) => {
  const conflict = await conflictService.resolveConflict(
    req.params.id,
    req.body,
    req.user
  );
  res.status(200).json({
    success: true,
    message: `Conflict marked as ${req.body.resolutionStatus}`,
    data: { conflict },
  });
});
