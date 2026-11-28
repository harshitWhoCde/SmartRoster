import { describe, it, expect, vi, afterEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import {
  Assignment,
  Brand,
  Employee,
  Process,
  User,
} from '../src/models/index.js';
import { signAccessToken } from '../src/services/authService.js';
import { ROLES } from '../src/utils/constants.js';

function mockChain(result) {
  const chain = {
    select: () => chain,
    populate: () => chain,
    sort: () => chain,
    skip: () => chain,
    limit: () => chain,
    lean: () => Promise.resolve(result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

describe('Resource Allocation & Assignments API', () => {
  const adminId = new mongoose.Types.ObjectId();
  const empUserId = new mongoose.Types.ObjectId();
  const empId = new mongoose.Types.ObjectId();
  const brandId = new mongoose.Types.ObjectId();
  const processId = new mongoose.Types.ObjectId();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('scopes GET /api/assignments to self for EMPLOYEE role and blocks POST mutations', async () => {
    const empToken = signAccessToken({ _id: empUserId, role: ROLES.EMPLOYEE });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({
        _id: empUserId,
        role: ROLES.EMPLOYEE,
        isActive: true,
        employeeId: { _id: empId },
      })
    );

    const findSpy = vi.spyOn(Assignment, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Assignment, 'countDocuments').mockResolvedValue(0);

    const listRes = await request(app)
      .get('/api/assignments')
      .set('Authorization', `Bearer ${empToken}`);
    expect(listRes.status).toBe(200);
    expect(findSpy).toHaveBeenCalledWith(expect.objectContaining({ employeeId: empId }));

    const createRes = await request(app)
      .post('/api/assignments')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        employeeId: String(empId),
        brandId: String(brandId),
        processId: String(processId),
        startDate: '2025-12-01',
      });
    expect(createRes.status).toBe(403);
  });

  it('rejects overlapping duplicate active assignment with 409 Conflict', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );
    vi.spyOn(Employee, 'findById').mockReturnValue(
      mockChain({ _id: empId, isActive: true })
    );
    vi.spyOn(Brand, 'findById').mockReturnValue(
      mockChain({ _id: brandId, isActive: true })
    );
    vi.spyOn(Process, 'findById').mockReturnValue(
      mockChain({ _id: processId, isActive: true })
    );

    vi.spyOn(Assignment, 'find').mockReturnValue(
      mockChain([
        {
          _id: new mongoose.Types.ObjectId(),
          employeeId: empId,
          brandId,
          processId,
          startDate: new Date('2025-12-01T00:00:00.000Z'),
          endDate: null,
          isActive: true,
        },
      ])
    );

    const res = await request(app)
      .post('/api/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: String(empId),
        brandId: String(brandId),
        processId: String(processId),
        startDate: '2025-12-10',
      });

    expect(res.status).toBe(409);
    expect(res.body.message).toContain('overlapping assignment');
  });

  it('allows non-overlapping sequential assignment for same tuple and blocks inactive employee', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );

    vi.spyOn(Employee, 'findById').mockReturnValue(
      mockChain({ _id: empId, isActive: true })
    );
    vi.spyOn(Brand, 'findById').mockReturnValue(
      mockChain({ _id: brandId, isActive: true })
    );
    vi.spyOn(Process, 'findById').mockReturnValue(
      mockChain({ _id: processId, isActive: true })
    );

    vi.spyOn(Assignment, 'find').mockReturnValue(
      mockChain([
        {
          _id: new mongoose.Types.ObjectId(),
          employeeId: empId,
          brandId,
          processId,
          startDate: new Date('2025-11-01T00:00:00.000Z'),
          endDate: new Date('2025-11-30T00:00:00.000Z'),
          isActive: true,
        },
      ])
    );
    const createdId = new mongoose.Types.ObjectId();
    vi.spyOn(Assignment, 'create').mockResolvedValue({ _id: createdId });
    vi.spyOn(Assignment, 'findById').mockReturnValue(
      mockChain({ _id: createdId, employeeId: empId, brandId, processId })
    );

    const okRes = await request(app)
      .post('/api/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: String(empId),
        brandId: String(brandId),
        processId: String(processId),
        startDate: '2025-12-01',
        endDate: '2025-12-31',
      });
    expect(okRes.status).toBe(201);

    // Inactive employee blocked
    vi.spyOn(Employee, 'findById').mockReturnValue(
      mockChain({ _id: empId, isActive: false })
    );
    const inactiveRes = await request(app)
      .post('/api/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: String(empId),
        brandId: String(brandId),
        processId: String(processId),
        startDate: '2026-01-01',
      });
    expect(inactiveRes.status).toBe(400);
  });
});
