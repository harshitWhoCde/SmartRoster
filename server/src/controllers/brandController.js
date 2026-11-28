import * as brandService from '../services/brandService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const list = asyncHandler(async (req, res) => {
  const data = await brandService.listBrands(req.query);
  res.status(200).json({ success: true, data });
});

export const getById = asyncHandler(async (req, res) => {
  const data = await brandService.getBrandDetails(req.params.id);
  res.status(200).json({ success: true, data });
});

export const create = asyncHandler(async (req, res) => {
  const brand = await brandService.createBrand(req.body);
  res.status(201).json({
    success: true,
    message: 'Brand created successfully',
    data: { brand },
  });
});

export const update = asyncHandler(async (req, res) => {
  const brand = await brandService.updateBrand(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Brand updated successfully',
    data: { brand },
  });
});

export const deactivate = asyncHandler(async (req, res) => {
  const brand = await brandService.deactivateBrand(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Brand deactivated successfully',
    data: { brand },
  });
});
