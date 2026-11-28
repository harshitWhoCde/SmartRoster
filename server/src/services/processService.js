import { Assignment, Process, WorkingRule } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listProcesses(query) {
  const { page = 1, limit = 20, search, isActive } = query;
  const filter = {};
  if (typeof isActive === 'boolean') filter.isActive = isActive;
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ processName: regex }, { processCode: regex }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Process.find(filter).sort({ processName: 1 }).skip(skip).limit(limit).lean(),
    Process.countDocuments(filter),
  ]);

  return {
    items,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}

export async function getProcessDetails(id) {
  const processDoc = await Process.findById(id).lean();
  if (!processDoc) throw new ApiError(404, 'Process not found');

  const [assignments, workingRules] = await Promise.all([
    Assignment.find({ processId: id, isActive: true })
      .populate('employeeId', 'fullName employeeCode isActive')
      .populate('brandId', 'brandName brandCode')
      .lean(),
    WorkingRule.find({ processId: id, isActive: true })
      .populate('brandId', 'brandName brandCode')
      .lean(),
  ]);

  return { process: processDoc, assignments, workingRules };
}

export async function createProcess(payload) {
  return Process.create(payload);
}

export async function updateProcess(id, payload) {
  const processDoc = await Process.findByIdAndUpdate(id, payload, {
    new: true,
    runValidators: true,
  }).lean();
  if (!processDoc) throw new ApiError(404, 'Process not found');
  return processDoc;
}

export async function deactivateProcess(id) {
  const processDoc = await Process.findByIdAndUpdate(
    id,
    { isActive: false },
    { new: true }
  ).lean();
  if (!processDoc) throw new ApiError(404, 'Process not found');
  return processDoc;
}
