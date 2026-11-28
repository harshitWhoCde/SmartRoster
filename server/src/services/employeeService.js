import {
  Assignment,
  Employee,
  Leave,
  Pod,
  Roster,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { AVAILABILITY_STATUSES, ROLES } from '../utils/constants.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listEmployees(query, user) {
  const { page = 1, limit = 20, search, podId, isActive, availabilityStatus } = query;
  const filter = {};

  if (user.role === ROLES.POD_LEAD) {
    if (!user.employeeId?.podId) {
      return { items: [], pagination: { page, limit, total: 0, totalPages: 1 } };
    }
    filter.podId = user.employeeId.podId;
  } else if (podId) {
    filter.podId = podId;
  }

  if (typeof isActive === 'boolean') filter.isActive = isActive;
  if (availabilityStatus) filter.availabilityStatus = availabilityStatus;

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ fullName: regex }, { employeeCode: regex }, { email: regex }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Employee.find(filter)
      .populate('podId', 'podName podCode')
      .sort({ fullName: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Employee.countDocuments(filter),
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

export async function getEmployeeDetails(id, user) {
  const employee = await Employee.findById(id)
    .populate('podId', 'podName podCode podLeadId')
    .lean();

  if (!employee) {
    throw new ApiError(404, 'Employee not found');
  }

  if (
    user.role === ROLES.POD_LEAD &&
    String(employee.podId?._id || employee.podId) !== String(user.employeeId?.podId)
  ) {
    throw new ApiError(403, 'You can only view employees within your assigned pod');
  }

  const now = new Date();
  const [assignments, leaves, currentRoster] = await Promise.all([
    Assignment.find({ employeeId: id })
      .populate('brandId', 'brandName brandCode')
      .populate('processId', 'processName processCode')
      .sort({ isActive: -1, priority: 1 })
      .lean(),
    Leave.find({ employeeId: id }).sort({ startDate: -1 }).limit(20).lean(),
    Roster.findOne({ month: now.getUTCMonth() + 1, year: now.getUTCFullYear() })
      .populate('entries.brandId', 'brandName brandCode')
      .populate('entries.processId', 'processName processCode')
      .lean(),
  ]);

  const rosterEntries = (currentRoster?.entries || [])
    .filter((e) => String(e.employeeId) === String(id))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  return {
    employee,
    assignments,
    leaves,
    rosterEntries,
  };
}

export async function createEmployee(payload) {
  if (payload.podId) {
    const podExists = await Pod.exists({ _id: payload.podId });
    if (!podExists) throw new ApiError(404, 'Selected pod does not exist');
  }

  const employee = await Employee.create(payload);

  if (employee.podId) {
    await Pod.findByIdAndUpdate(employee.podId, {
      $addToSet: { employeeIds: employee._id },
    });
  }

  return Employee.findById(employee._id).populate('podId', 'podName podCode').lean();
}

export async function updateEmployee(id, payload) {
  const existing = await Employee.findById(id);
  if (!existing) throw new ApiError(404, 'Employee not found');

  const previousPodId = existing.podId ? String(existing.podId) : null;
  const nextPodId =
    payload.podId !== undefined
      ? payload.podId
        ? String(payload.podId)
        : null
      : previousPodId;

  if (nextPodId && nextPodId !== previousPodId) {
    const podExists = await Pod.exists({ _id: nextPodId });
    if (!podExists) throw new ApiError(404, 'Target pod does not exist');
  }

  Object.assign(existing, payload);
  await existing.save();

  if (previousPodId !== nextPodId) {
    if (previousPodId) {
      await Pod.findByIdAndUpdate(previousPodId, {
        $pull: { employeeIds: existing._id },
      });
    }
    if (nextPodId) {
      await Pod.findByIdAndUpdate(nextPodId, {
        $addToSet: { employeeIds: existing._id },
      });
    }
  }

  return Employee.findById(existing._id).populate('podId', 'podName podCode').lean();
}

export async function deactivateEmployee(id) {
  const employee = await Employee.findByIdAndUpdate(
    id,
    {
      isActive: false,
      availabilityStatus: AVAILABILITY_STATUSES.INACTIVE,
    },
    { new: true }
  )
    .populate('podId', 'podName podCode')
    .lean();

  if (!employee) throw new ApiError(404, 'Employee not found');
  return employee;
}
