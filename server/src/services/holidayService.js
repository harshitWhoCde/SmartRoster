import { Holiday } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { toUtcMidnight } from '../utils/dateUtils.js';

export async function listHolidays(query) {
  const { page = 1, limit = 50, year, month, holidayType } = query;
  const filter = { isActive: true };

  if (holidayType) filter.holidayType = holidayType;

  if (year && month) {
    const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(year, month, 0, 0, 0, 0, 0));
    filter.date = { $gte: start, $lte: end };
  } else if (year) {
    const start = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(year, 11, 31, 0, 0, 0, 0));
    filter.date = { $gte: start, $lte: end };
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Holiday.find(filter).sort({ date: 1 }).skip(skip).limit(limit).lean(),
    Holiday.countDocuments(filter),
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

export async function createHoliday(payload) {
  return Holiday.create({
    ...payload,
    date: toUtcMidnight(payload.date),
  });
}

export async function updateHoliday(id, payload) {
  const updateData = { ...payload };
  if (updateData.date) updateData.date = toUtcMidnight(updateData.date);

  const holiday = await Holiday.findByIdAndUpdate(id, updateData, {
    new: true,
    runValidators: true,
  }).lean();
  if (!holiday) throw new ApiError(404, 'Holiday not found');
  return holiday;
}

export async function deactivateHoliday(id) {
  const holiday = await Holiday.findByIdAndUpdate(
    id,
    { isActive: false },
    { new: true }
  ).lean();
  if (!holiday) throw new ApiError(404, 'Holiday not found');
  return holiday;
}
