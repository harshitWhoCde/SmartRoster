import { Assignment, Brand, Roster, WorkingRule } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listBrands(query) {
  const { page = 1, limit = 20, search, isActive } = query;
  const filter = {};
  if (typeof isActive === 'boolean') filter.isActive = isActive;
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ brandName: regex }, { brandCode: regex }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Brand.find(filter).sort({ brandName: 1 }).skip(skip).limit(limit).lean(),
    Brand.countDocuments(filter),
  ]);

  return {
    items,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}

export async function getBrandDetails(id) {
  const brand = await Brand.findById(id).lean();
  if (!brand) throw new ApiError(404, 'Brand not found');

  const now = new Date();
  const [assignments, workingRules, currentRoster] = await Promise.all([
    Assignment.find({ brandId: id, isActive: true })
      .populate('employeeId', 'fullName employeeCode availabilityStatus isActive')
      .populate('processId', 'processName processCode')
      .lean(),
    WorkingRule.find({ brandId: id, isActive: true })
      .populate('processId', 'processName processCode')
      .lean(),
    Roster.findOne({ month: now.getUTCMonth() + 1, year: now.getUTCFullYear() })
      .populate('entries.employeeId', 'fullName employeeCode')
      .populate('entries.processId', 'processName processCode')
      .lean(),
  ]);

  const rosterEntries = (currentRoster?.entries || [])
    .filter((e) => String(e.brandId) === String(id))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  return { brand, assignments, workingRules, rosterEntries };
}

export async function createBrand(payload) {
  return Brand.create(payload);
}

export async function updateBrand(id, payload) {
  const brand = await Brand.findByIdAndUpdate(id, payload, {
    new: true,
    runValidators: true,
  }).lean();
  if (!brand) throw new ApiError(404, 'Brand not found');
  return brand;
}

export async function deactivateBrand(id) {
  const brand = await Brand.findByIdAndUpdate(
    id,
    { isActive: false },
    { new: true }
  ).lean();
  if (!brand) throw new ApiError(404, 'Brand not found');
  return brand;
}
