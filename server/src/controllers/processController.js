import * as processService from '../services/processService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const list = asyncHandler(async (req, res) => {
  const data = await processService.listProcesses(req.query);
  res.status(200).json({ success: true, data });
});

export const getById = asyncHandler(async (req, res) => {
  const data = await processService.getProcessDetails(req.params.id);
  res.status(200).json({ success: true, data });
});

export const create = asyncHandler(async (req, res) => {
  const process = await processService.createProcess(req.body);
  res.status(201).json({
    success: true,
    message: 'Process created successfully',
    data: { process },
  });
});

export const update = asyncHandler(async (req, res) => {
  const process = await processService.updateProcess(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Process updated successfully',
    data: { process },
  });
});

export const deactivate = asyncHandler(async (req, res) => {
  const process = await processService.deactivateProcess(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Process deactivated successfully',
    data: { process },
  });
});
