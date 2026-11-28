import * as assignmentService from '../services/assignmentService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const list = asyncHandler(async (req, res) => {
  const data = await assignmentService.listAssignments(req.query, req.user);
  res.status(200).json({ success: true, data });
});

export const create = asyncHandler(async (req, res) => {
  const assignment = await assignmentService.createAssignment(req.body);
  res.status(201).json({
    success: true,
    message: 'Assignment created successfully',
    data: { assignment },
  });
});

export const update = asyncHandler(async (req, res) => {
  const assignment = await assignmentService.updateAssignment(
    req.params.id,
    req.body
  );
  res.status(200).json({
    success: true,
    message: 'Assignment updated successfully',
    data: { assignment },
  });
});

export const deactivate = asyncHandler(async (req, res) => {
  const assignment = await assignmentService.deactivateAssignment(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Assignment deactivated successfully',
    data: { assignment },
  });
});
