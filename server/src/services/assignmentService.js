import { Assignment, Brand, Employee, Process } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ROLES } from '../utils/constants.js';
import { doDateRangesOverlap, toUtcMidnight } from '../utils/dateUtils.js';

export async function listAssignments(query, user) {
  const { page = 1, limit = 20, employeeId, brandId, processId, isActive } = query;
  const filter = {};

  if (user.role === ROLES.EMPLOYEE) {
    if (!user.employeeId?._id) {
      return { items: [], pagination: { page, limit, total: 0, totalPages: 1 } };
    }
    filter.employeeId = user.employeeId._id;
  } else if (user.role === ROLES.POD_LEAD) {
    if (!user.employeeId?.podId) {
      return { items: [], pagination: { page, limit, total: 0, totalPages: 1 } };
    }
    const podEmployees = await Employee.find({ podId: user.employeeId.podId })
      .select('_id')
      .lean();
    const podEmpIds = podEmployees.map((e) => e._id);
    if (employeeId) {
      const allowed = podEmpIds.some((id) => String(id) === String(employeeId));
      if (!allowed) {
        return { items: [], pagination: { page, limit, total: 0, totalPages: 1 } };
      }
      filter.employeeId = employeeId;
    } else {
      filter.employeeId = { $in: podEmpIds };
    }
  } else if (employeeId) {
    filter.employeeId = employeeId;
  }

  if (brandId) filter.brandId = brandId;
  if (processId) filter.processId = processId;
  if (typeof isActive === 'boolean') filter.isActive = isActive;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Assignment.find(filter)
      .populate('employeeId', 'fullName employeeCode podId isActive')
      .populate('brandId', 'brandName brandCode isActive')
      .populate('processId', 'processName processCode isActive')
      .sort({ isActive: -1, priority: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Assignment.countDocuments(filter),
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

async function assertReferencesValid({ employeeId, brandId, processId }) {
  const [employee, brand, processDoc] = await Promise.all([
    Employee.findById(employeeId).lean(),
    Brand.findById(brandId).lean(),
    Process.findById(processId).lean(),
  ]);

  if (!employee) throw new ApiError(404, 'Employee not found');
  if (!employee.isActive) {
    throw new ApiError(400, 'Cannot assign an inactive employee');
  }

  if (!brand) throw new ApiError(404, 'Brand not found');
  if (!brand.isActive) {
    throw new ApiError(400, 'Cannot create assignment for an inactive brand');
  }

  if (!processDoc) throw new ApiError(404, 'Process not found');
  if (!processDoc.isActive) {
    throw new ApiError(400, 'Cannot create assignment for an inactive process');
  }
}

async function assertNoOverlappingDuplicate({
  employeeId,
  brandId,
  processId,
  startDate,
  endDate,
  excludeId = null,
}) {
  const query = {
    employeeId,
    brandId,
    processId,
    isActive: true,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  };

  const existingAssignments = await Assignment.find(query).lean();
  for (const existing of existingAssignments) {
    if (
      doDateRangesOverlap(
        startDate,
        endDate || null,
        existing.startDate,
        existing.endDate || null
      )
    ) {
      throw new ApiError(
        409,
        'An active overlapping assignment already exists for this Employee, Brand, and Process.'
      );
    }
  }
}

export async function createAssignment(payload) {
  const startDate = toUtcMidnight(payload.startDate);
  const endDate = payload.endDate ? toUtcMidnight(payload.endDate) : null;

  if (endDate && endDate < startDate) {
    throw new ApiError(400, 'End date cannot be earlier than start date');
  }

  await assertReferencesValid(payload);

  if (payload.isActive !== false) {
    await assertNoOverlappingDuplicate({
      employeeId: payload.employeeId,
      brandId: payload.brandId,
      processId: payload.processId,
      startDate,
      endDate,
    });
  }

  const created = await Assignment.create({
    ...payload,
    startDate,
    endDate,
  });

  return Assignment.findById(created._id)
    .populate('employeeId', 'fullName employeeCode podId isActive')
    .populate('brandId', 'brandName brandCode isActive')
    .populate('processId', 'processName processCode isActive')
    .lean();
}

export async function updateAssignment(id, payload) {
  const existing = await Assignment.findById(id);
  if (!existing) throw new ApiError(404, 'Assignment not found');

  const nextEmployeeId = payload.employeeId || existing.employeeId;
  const nextBrandId = payload.brandId || existing.brandId;
  const nextProcessId = payload.processId || existing.processId;
  const nextStart = payload.startDate
    ? toUtcMidnight(payload.startDate)
    : existing.startDate;
  const nextEnd =
    payload.endDate !== undefined
      ? payload.endDate
        ? toUtcMidnight(payload.endDate)
        : null
      : existing.endDate;
  const nextActive =
    payload.isActive !== undefined ? payload.isActive : existing.isActive;

  if (nextEnd && nextEnd < nextStart) {
    throw new ApiError(400, 'End date cannot be earlier than start date');
  }

  if (nextActive) {
    await assertReferencesValid({
      employeeId: nextEmployeeId,
      brandId: nextBrandId,
      processId: nextProcessId,
    });

    await assertNoOverlappingDuplicate({
      employeeId: nextEmployeeId,
      brandId: nextBrandId,
      processId: nextProcessId,
      startDate: nextStart,
      endDate: nextEnd,
      excludeId: id,
    });
  }

  Object.assign(existing, {
    ...payload,
    startDate: nextStart,
    endDate: nextEnd,
  });
  await existing.save();

  return Assignment.findById(existing._id)
    .populate('employeeId', 'fullName employeeCode podId isActive')
    .populate('brandId', 'brandName brandCode isActive')
    .populate('processId', 'processName processCode isActive')
    .lean();
}

export async function deactivateAssignment(id) {
  const assignment = await Assignment.findByIdAndUpdate(
    id,
    { isActive: false },
    { new: true }
  )
    .populate('employeeId', 'fullName employeeCode')
    .populate('brandId', 'brandName brandCode')
    .populate('processId', 'processName processCode')
    .lean();

  if (!assignment) throw new ApiError(404, 'Assignment not found');
  return assignment;
}
