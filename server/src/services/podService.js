import { Employee, Pod, Roster } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ROLES } from '../utils/constants.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listPods(query, user) {
  const { page = 1, limit = 20, search, isActive } = query;
  const filter = {};
  if (user.role === ROLES.POD_LEAD && user.employeeId?.podId) {
    filter._id = user.employeeId.podId;
  }
  if (typeof isActive === 'boolean') filter.isActive = isActive;
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ podName: regex }, { podCode: regex }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Pod.find(filter)
      .populate('podLeadId', 'fullName employeeCode email')
      .sort({ podName: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Pod.countDocuments(filter),
  ]);

  return {
    items,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}

export async function getPodDetails(id, user) {
  if (
    user.role === ROLES.POD_LEAD &&
    String(id) !== String(user.employeeId?.podId)
  ) {
    throw new ApiError(403, 'You can only view details of your assigned pod');
  }

  const pod = await Pod.findById(id)
    .populate('podLeadId', 'fullName employeeCode email designation')
    .lean();
  if (!pod) throw new ApiError(404, 'Pod not found');

  const employees = await Employee.find({ podId: id })
    .select('fullName employeeCode email designation availabilityStatus isActive')
    .sort({ fullName: 1 })
    .lean();

  const employeeIdSet = new Set(employees.map((e) => String(e._id)));
  const now = new Date();
  const currentRoster = await Roster.findOne({
    month: now.getUTCMonth() + 1,
    year: now.getUTCFullYear(),
  })
    .populate('entries.employeeId', 'fullName employeeCode')
    .populate('entries.brandId', 'brandName brandCode')
    .populate('entries.processId', 'processName processCode')
    .lean();

  const rosterEntries = (currentRoster?.entries || [])
    .filter((e) => employeeIdSet.has(String(e.employeeId?._id || e.employeeId)))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  return { pod, employees, rosterEntries };
}

export async function createPod(payload) {
  if (payload.podLeadId) {
    const leadExists = await Employee.exists({ _id: payload.podLeadId });
    if (!leadExists) throw new ApiError(404, 'Selected Pod Lead employee not found');
  }

  const pod = await Pod.create(payload);

  if (payload.employeeIds?.length) {
    await Employee.updateMany(
      { _id: { $in: payload.employeeIds } },
      { podId: pod._id }
    );
  }

  return Pod.findById(pod._id)
    .populate('podLeadId', 'fullName employeeCode email')
    .lean();
}

export async function updatePod(id, payload) {
  if (payload.podLeadId) {
    const leadExists = await Employee.exists({ _id: payload.podLeadId });
    if (!leadExists) throw new ApiError(404, 'Selected Pod Lead employee not found');
  }

  const pod = await Pod.findByIdAndUpdate(id, payload, {
    new: true,
    runValidators: true,
  })
    .populate('podLeadId', 'fullName employeeCode email')
    .lean();

  if (!pod) throw new ApiError(404, 'Pod not found');
  return pod;
}

export async function addEmployeeToPod(podId, employeeId) {
  const [pod, employee] = await Promise.all([
    Pod.findById(podId),
    Employee.findById(employeeId),
  ]);
  if (!pod) throw new ApiError(404, 'Pod not found');
  if (!employee) throw new ApiError(404, 'Employee not found');

  if (employee.podId && String(employee.podId) !== String(podId)) {
    await Pod.findByIdAndUpdate(employee.podId, {
      $pull: { employeeIds: employee._id },
    });
  }

  employee.podId = pod._id;
  await employee.save();

  await Pod.findByIdAndUpdate(pod._id, {
    $addToSet: { employeeIds: employee._id },
  });

  return getPodDetails(podId, { role: ROLES.ADMIN });
}

export async function removeEmployeeFromPod(podId, employeeId) {
  const [pod, employee] = await Promise.all([
    Pod.findById(podId),
    Employee.findById(employeeId),
  ]);
  if (!pod) throw new ApiError(404, 'Pod not found');
  if (!employee) throw new ApiError(404, 'Employee not found');

  await Pod.findByIdAndUpdate(podId, { $pull: { employeeIds: employee._id } });
  if (String(employee.podId) === String(podId)) {
    employee.podId = null;
    await employee.save();
  }

  return getPodDetails(podId, { role: ROLES.ADMIN });
}

export async function deactivatePod(id) {
  const pod = await Pod.findByIdAndUpdate(
    id,
    { isActive: false },
    { new: true }
  ).lean();
  if (!pod) throw new ApiError(404, 'Pod not found');
  return pod;
}
