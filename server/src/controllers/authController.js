import * as authService from '../services/authService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const result = await authService.loginUser({ email, password });

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: result,
  });
});

export const logout = asyncHandler(async (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await authService.getCurrentUser(req.user._id);
  res.status(200).json({
    success: true,
    data: { user },
  });
});

export const createUser = asyncHandler(async (req, res) => {
  const user = await authService.createUser(req.body);
  res.status(201).json({
    success: true,
    message: 'User account created successfully',
    data: { user },
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const data = await authService.listUsers(req.query);
  res.status(200).json({
    success: true,
    data,
  });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await authService.updateUserStatus(
    req.params.id,
    req.body.isActive,
    req.user._id
  );
  res.status(200).json({
    success: true,
    message: `User ${user.isActive ? 'activated' : 'deactivated'} successfully`,
    data: { user },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  await authService.changeUserPassword(
    req.user._id,
    req.body.currentPassword,
    req.body.newPassword
  );
  res.status(200).json({
    success: true,
    message: 'Password updated successfully',
  });
});
