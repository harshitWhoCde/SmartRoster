import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import {
  User,
  Employee,
  Pod,
  Brand,
  Process,
  Assignment,
  WorkingRule,
  Leave,
  Holiday,
  Roster,
  Conflict,
  RosterAuditLog,
} from '../src/models/index.js';
import {
  toUtcMidnight,
  formatDateKey,
  getDaysInMonth,
  getDayOfWeekUtc,
  isDateInRange,
  doDateRangesOverlap,
  doTimeRangesOverlap,
  doDatedShiftsOverlap,
} from '../src/utils/dateUtils.js';
import { validate } from '../src/middleware/validateMiddleware.js';
import { errorHandler } from '../src/middleware/errorMiddleware.js';
import { ApiError } from '../src/utils/ApiError.js';
import { ROSTER_ENTRY_STATUSES } from '../src/utils/constants.js';

describe('Date Utilities', () => {
  it('normalizes YYYY-MM-DD and Date objects to UTC midnight', () => {
    const d = toUtcMidnight('2025-12-15');
    expect(d.toISOString()).toBe('2025-12-15T00:00:00.000Z');
    expect(formatDateKey(d)).toBe('2025-12-15');
    expect(getDayOfWeekUtc(d)).toBe(1); // Monday
  });

  it('computes exact days in leap and non-leap February', () => {
    expect(getDaysInMonth(2024, 2)).toHaveLength(29);
    expect(getDaysInMonth(2025, 2)).toHaveLength(28);
    expect(getDaysInMonth(2025, 12)).toHaveLength(31);
  });

  it('detects overlapping date and shift time ranges including overnight shifts', () => {
    expect(isDateInRange('2025-12-15', '2025-12-01', null)).toBe(true);
    expect(isDateInRange('2025-11-30', '2025-12-01', null)).toBe(false);
    expect(
      doDateRangesOverlap('2025-12-01', '2025-12-10', '2025-12-10', '2025-12-20')
    ).toBe(true);
    expect(
      doDateRangesOverlap('2025-12-01', '2025-12-09', '2025-12-10', '2025-12-20')
    ).toBe(false);

    // Same-day overlapping shifts
    expect(doTimeRangesOverlap('09:00', '18:00', '14:00', '22:00')).toBe(true);
    // Back-to-back non-overlapping shifts
    expect(doTimeRangesOverlap('09:00', '14:00', '14:00', '19:00')).toBe(false);
    // Overnight shifts starting same day
    expect(doTimeRangesOverlap('22:00', '06:00', '23:00', '07:00')).toBe(true);
    // Overnight shift on Dec 15 (22:00-06:00) vs Dec 16 early morning (04:00-10:00)
    expect(
      doDatedShiftsOverlap('2025-12-15', '22:00', '06:00', '2025-12-16', '04:00', '10:00')
    ).toBe(true);
    expect(
      doDatedShiftsOverlap('2025-12-15', '22:00', '06:00', '2025-12-16', '06:00', '14:00')
    ).toBe(false);
  });
});

describe('Mongoose Models & Validations', () => {
  it('exports all 12 core and supporting models', () => {
    expect(User).toBeDefined();
    expect(Employee).toBeDefined();
    expect(Pod).toBeDefined();
    expect(Brand).toBeDefined();
    expect(Process).toBeDefined();
    expect(Assignment).toBeDefined();
    expect(WorkingRule).toBeDefined();
    expect(Leave).toBeDefined();
    expect(Holiday).toBeDefined();
    expect(Roster).toBeDefined();
    expect(Conflict).toBeDefined();
    expect(RosterAuditLog).toBeDefined();
  });

  it('strips passwordHash when serializing User to JSON', () => {
    const user = new User({
      name: 'Admin User',
      email: 'ADMIN@EXAMPLE.COM',
      passwordHash: '$2b$10$secretHashValue',
      role: 'ADMIN',
    });
    const json = user.toJSON();
    expect(json.email).toBe('admin@example.com');
    expect(json.passwordHash).toBeUndefined();
  });

  it('validates Employee weekday numbers and deduplicates uppercase skills', () => {
    const validEmp = new Employee({
      employeeCode: 'emp001',
      fullName: 'Rahul Sharma',
      email: 'rahul@company.com',
      skills: ['cs', 'ACC', 'cs'],
      defaultWeeklyOffs: [0],
      joiningDate: '2025-01-10',
    });
    expect(validEmp.validateSync()).toBeUndefined();
    expect(validEmp.employeeCode).toBe('EMP001');
    expect(validEmp.skills).toEqual(['CS', 'ACC']);

    const invalidEmp = new Employee({
      employeeCode: 'EMP002',
      fullName: 'Invalid Day',
      email: 'bad@company.com',
      defaultWeeklyOffs: [9],
      joiningDate: '2025-01-10',
    });
    expect(invalidEmp.validateSync()?.errors?.defaultWeeklyOffs).toBeDefined();
  });

  it('rejects Assignment, WorkingRule, and Leave with inverted date ranges', async () => {
    const id = new mongoose.Types.ObjectId();

    const badAssignment = new Assignment({
      employeeId: id,
      brandId: id,
      processId: id,
      startDate: '2025-12-20',
      endDate: '2025-12-10',
    });
    await expect(badAssignment.validate()).rejects.toThrow();

    const badRule = new WorkingRule({
      brandId: id,
      processId: id,
      shiftStartTime: '09:00',
      shiftEndTime: '09:00',
      effectiveFrom: '2025-12-01',
    });
    await expect(badRule.validate()).rejects.toThrow();

    const badLeave = new Leave({
      employeeId: id,
      leaveType: 'PLANNED_LEAVE',
      startDate: '2025-12-15',
      endDate: '2025-12-12',
      reason: 'Trip',
    });
    await expect(badLeave.validate()).rejects.toThrow();
  });

  it('prevents duplicate roster entries for the same employee, date, brand, and process', async () => {
    const empId = new mongoose.Types.ObjectId();
    const brandId = new mongoose.Types.ObjectId();
    const processId = new mongoose.Types.ObjectId();

    const roster = new Roster({
      month: 12,
      year: 2025,
      entries: [
        {
          employeeId: empId,
          date: '2025-12-15',
          brandId,
          processId,
          status: ROSTER_ENTRY_STATUSES.WORKING,
        },
        {
          employeeId: empId,
          date: '2025-12-15',
          brandId,
          processId,
          status: ROSTER_ENTRY_STATUSES.WORKING,
        },
      ],
    });

    await expect(roster.validate()).rejects.toThrow(/Duplicate roster entry/);
  });
});

describe('Validation & Error Handling Middleware', () => {
  it('returns structured 400 errors from Zod validation and maps operational errors cleanly', async () => {
    const testApp = express();
    testApp.use(express.json());

    const schema = {
      body: z.object({
        month: z.number().int().min(1).max(12),
      }),
    };

    testApp.post('/test-validate', validate(schema), (req, res) => {
      res.json({ success: true, data: req.body });
    });

    testApp.get('/test-dup', (_req, _res, next) => {
      const err = new Error('dup');
      err.code = 11000;
      err.keyPattern = { email: 1 };
      next(err);
    });

    testApp.get('/test-api-err', (_req, _res, next) => {
      next(new ApiError(403, 'Forbidden action'));
    });

    testApp.use(errorHandler);

    const invalidRes = await request(testApp).post('/test-validate').send({ month: 15 });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.success).toBe(false);
    expect(invalidRes.body.errors[0].field).toBe('month');

    const dupRes = await request(testApp).get('/test-dup');
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.message).toContain('email');

    const forbiddenRes = await request(testApp).get('/test-api-err');
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.message).toBe('Forbidden action');
  });
});
