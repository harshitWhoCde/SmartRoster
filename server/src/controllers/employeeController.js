import * as employeeService from '../services/employeeService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const list = asyncHandler(async (req, res) => {
  const data = await employeeService.listEmployees(req.query, req.user);
  res.status(200).json({ success: true, data });
});

export const getById = asyncHandler(async (req, res) => {
  const data = await employeeService.getEmployeeDetails(req.params.id, req.user);
  res.status(200).json({ success: true, data });
});

export const create = asyncHandler(async (req, res) => {
  const employee = await employeeService.createEmployee(req.body);
  res.status(201).json({
    success: true,
    message: 'Employee created successfully',
    data: { employee },
  });
});

export const update = asyncHandler(async (req, res) => {
  const employee = await employeeService.updateEmployee(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Employee updated successfully',
    data: { employee },
  });
});

export const deactivate = asyncHandler(async (req, res) => {
  const employee = await employeeService.deactivateEmployee(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Employee deactivated successfully',
    data: { employee },
  });
});
