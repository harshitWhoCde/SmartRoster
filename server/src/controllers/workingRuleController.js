import * as workingRuleService from '../services/workingRuleService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const list = asyncHandler(async (req, res) => {
  const data = await workingRuleService.listWorkingRules(req.query);
  res.status(200).json({ success: true, data });
});

export const create = asyncHandler(async (req, res) => {
  const rule = await workingRuleService.createWorkingRule(req.body);
  res.status(201).json({
    success: true,
    message: 'Working rule created successfully',
    data: { rule },
  });
});

export const update = asyncHandler(async (req, res) => {
  const rule = await workingRuleService.updateWorkingRule(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Working rule updated successfully',
    data: { rule },
  });
});

export const deactivate = asyncHandler(async (req, res) => {
  const rule = await workingRuleService.deactivateWorkingRule(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Working rule deactivated successfully',
    data: { rule },
  });
});
