import { Brand, Process, WorkingRule } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { doDateRangesOverlap, toUtcMidnight } from '../utils/dateUtils.js';

export async function listWorkingRules(query) {
  const { page = 1, limit = 20, brandId, processId, isActive } = query;
  const filter = {};
  if (brandId) filter.brandId = brandId;
  if (processId) filter.processId = processId;
  if (typeof isActive === 'boolean') filter.isActive = isActive;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    WorkingRule.find(filter)
      .populate('brandId', 'brandName brandCode isActive')
      .populate('processId', 'processName processCode isActive')
      .sort({ isActive: -1, effectiveFrom: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    WorkingRule.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function assertBrandProcessActive(brandId, processId) {
  const [brand, proc] = await Promise.all([
    Brand.findById(brandId).lean(),
    Process.findById(processId).lean(),
  ]);
  if (!brand) throw new ApiError(404, 'Brand not found');
  if (!brand.isActive) throw new ApiError(400, 'Brand is inactive');
  if (!proc) throw new ApiError(404, 'Process not found');
  if (!proc.isActive) throw new ApiError(400, 'Process is inactive');
}

async function assertNoOverlappingRule({
  brandId,
  processId,
  effectiveFrom,
  effectiveTo,
  excludeId = null,
}) {
  const existing = await WorkingRule.find({
    brandId,
    processId,
    isActive: true,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  }).lean();

  for (const rule of existing) {
    if (
      doDateRangesOverlap(
        effectiveFrom,
        effectiveTo || null,
        rule.effectiveFrom,
        rule.effectiveTo || null
      )
    ) {
      throw new ApiError(
        409,
        'An active overlapping working rule already exists for this Brand and Process.'
      );
    }
  }
}

export async function createWorkingRule(payload) {
  const effectiveFrom = toUtcMidnight(payload.effectiveFrom);
  const effectiveTo = payload.effectiveTo ? toUtcMidnight(payload.effectiveTo) : null;

  await assertBrandProcessActive(payload.brandId, payload.processId);

  if (payload.isActive !== false) {
    await assertNoOverlappingRule({
      brandId: payload.brandId,
      processId: payload.processId,
      effectiveFrom,
      effectiveTo,
    });
  }

  const created = await WorkingRule.create({
    ...payload,
    effectiveFrom,
    effectiveTo,
  });

  return WorkingRule.findById(created._id)
    .populate('brandId', 'brandName brandCode isActive')
    .populate('processId', 'processName processCode isActive')
    .lean();
}

export async function updateWorkingRule(id, payload) {
  const existing = await WorkingRule.findById(id);
  if (!existing) throw new ApiError(404, 'Working rule not found');

  const nextBrandId = payload.brandId || existing.brandId;
  const nextProcessId = payload.processId || existing.processId;
  const nextFrom = payload.effectiveFrom
    ? toUtcMidnight(payload.effectiveFrom)
    : existing.effectiveFrom;
  const nextTo =
    payload.effectiveTo !== undefined
      ? payload.effectiveTo
        ? toUtcMidnight(payload.effectiveTo)
        : null
      : existing.effectiveTo;
  const nextActive =
    payload.isActive !== undefined ? payload.isActive : existing.isActive;

  if (nextTo && nextTo < nextFrom) {
    throw new ApiError(400, 'effectiveTo cannot be earlier than effectiveFrom');
  }

  if (nextActive) {
    await assertBrandProcessActive(nextBrandId, nextProcessId);
    await assertNoOverlappingRule({
      brandId: nextBrandId,
      processId: nextProcessId,
      effectiveFrom: nextFrom,
      effectiveTo: nextTo,
      excludeId: id,
    });
  }

  Object.assign(existing, {
    ...payload,
    effectiveFrom: nextFrom,
    effectiveTo: nextTo,
  });
  await existing.save();

  return WorkingRule.findById(existing._id)
    .populate('brandId', 'brandName brandCode isActive')
    .populate('processId', 'processName processCode isActive')
    .lean();
}

export async function deactivateWorkingRule(id) {
  const rule = await WorkingRule.findByIdAndUpdate(
    id,
    { isActive: false },
    { new: true }
  )
    .populate('brandId', 'brandName brandCode')
    .populate('processId', 'processName processCode')
    .lean();

  if (!rule) throw new ApiError(404, 'Working rule not found');
  return rule;
}
