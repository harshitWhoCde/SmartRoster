import * as podService from '../services/podService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const list = asyncHandler(async (req, res) => {
  const data = await podService.listPods(req.query, req.user);
  res.status(200).json({ success: true, data });
});

export const getById = asyncHandler(async (req, res) => {
  const data = await podService.getPodDetails(req.params.id, req.user);
  res.status(200).json({ success: true, data });
});

export const create = asyncHandler(async (req, res) => {
  const pod = await podService.createPod(req.body);
  res.status(201).json({
    success: true,
    message: 'Pod created successfully',
    data: { pod },
  });
});

export const update = asyncHandler(async (req, res) => {
  const pod = await podService.updatePod(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Pod updated successfully',
    data: { pod },
  });
});

export const addMember = asyncHandler(async (req, res) => {
  const data = await podService.addEmployeeToPod(req.params.id, req.body.employeeId);
  res.status(200).json({
    success: true,
    message: 'Employee added to pod',
    data,
  });
});

export const removeMember = asyncHandler(async (req, res) => {
  const data = await podService.removeEmployeeFromPod(
    req.params.id,
    req.params.employeeId
  );
  res.status(200).json({
    success: true,
    message: 'Employee removed from pod',
    data,
  });
});

export const deactivate = asyncHandler(async (req, res) => {
  const pod = await podService.deactivatePod(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Pod deactivated successfully',
    data: { pod },
  });
});
