import * as leaveService from '../services/leaveService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const list = asyncHandler(async (req, res) => {
  const data = await leaveService.listLeaves(req.query, req.user);
  res.status(200).json({ success: true, data });
});

export const submit = asyncHandler(async (req, res) => {
  const leave = await leaveService.submitLeaveRequest(req.body, req.user);
  res.status(201).json({
    success: true,
    message: 'Leave request submitted (Pending approval)',
    data: { leave },
  });
});

export const review = asyncHandler(async (req, res) => {
  const result = await leaveService.reviewLeaveRequest(
    req.params.id,
    req.body,
    req.user
  );
  res.status(200).json({
    success: true,
    message: `Leave request ${req.body.decision.toLowerCase()}`,
    data: result,
  });
});
