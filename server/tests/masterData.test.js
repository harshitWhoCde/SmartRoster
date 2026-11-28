import { describe, it, expect, vi, afterEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { Brand, Employee, Pod, Process, User } from '../src/models/index.js';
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

describe('Master Data APIs (Employees, Brands, Processes, Pods)', () => {
  const adminId = new mongoose.Types.ObjectId();
  const podId = new mongoose.Types.ObjectId();
  const podLeadId = new mongoose.Types.ObjectId();
  const empUserId = new mongoose.Types.ObjectId();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks EMPLOYEE role from /api/employees and restricts POD_LEAD from creating brands', async () => {
    const empToken = signAccessToken({ _id: empUserId, role: ROLES.EMPLOYEE });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: empUserId, role: ROLES.EMPLOYEE, isActive: true })
    );
    const empRes = await request(app)
      .get('/api/employees')
      .set('Authorization', `Bearer ${empToken}`);
    expect(empRes.status).toBe(403);

    const leadToken = signAccessToken({ _id: podLeadId, role: ROLES.POD_LEAD });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({
        _id: podLeadId,
        role: ROLES.POD_LEAD,
        isActive: true,
        employeeId: { podId },
      })
    );
    const leadCreateBrand = await request(app)
      .post('/api/brands')
      .set('Authorization', `Bearer ${leadToken}`)
      .send({ brandName: 'Nike', brandCode: 'NIKE' });
    expect(leadCreateBrand.status).toBe(403);
  });

  it('scopes GET /api/employees to Pod Lead assigned podId', async () => {
    const leadToken = signAccessToken({ _id: podLeadId, role: ROLES.POD_LEAD });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({
        _id: podLeadId,
        role: ROLES.POD_LEAD,
        isActive: true,
        employeeId: { podId },
      })
    );

    const findSpy = vi.spyOn(Employee, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Employee, 'countDocuments').mockResolvedValue(0);

    const res = await request(app)
      .get('/api/employees')
      .set('Authorization', `Bearer ${leadToken}`);

    expect(res.status).toBe(200);
    expect(findSpy).toHaveBeenCalledWith(expect.objectContaining({ podId }));
  });

  it('ADMIN creates employee and syncs Pod.employeeIds', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    const createdEmpId = new mongoose.Types.ObjectId();

    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );
    vi.spyOn(Pod, 'exists').mockResolvedValue({ _id: podId });
    vi.spyOn(Employee, 'create').mockResolvedValue({
      _id: createdEmpId,
      podId,
    });
    const podUpdateSpy = vi
      .spyOn(Pod, 'findByIdAndUpdate')
      .mockReturnValue(mockChain({ _id: podId }));
    vi.spyOn(Employee, 'findById').mockReturnValue(
      mockChain({
        _id: createdEmpId,
        employeeCode: 'EMP001',
        fullName: 'Rahul Sharma',
        podId: { _id: podId, podName: 'Pod Alpha' },
      })
    );

    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeCode: 'emp001',
        fullName: 'Rahul Sharma',
        email: 'rahul@company.com',
        podId: String(podId),
        skills: ['CS', 'ACC'],
        defaultWeeklyOffs: [0],
        joiningDate: '2025-01-15',
      });

    expect(res.status).toBe(201);
    expect(podUpdateSpy).toHaveBeenCalledWith(podId, {
      $addToSet: { employeeIds: createdEmpId },
    });
  });

  it('ADMIN creates Brand and Process successfully', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );
    vi.spyOn(Brand, 'create').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      brandName: 'Nike',
      brandCode: 'NIKE',
    });
    vi.spyOn(Process, 'create').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      processName: 'Customer Support',
      processCode: 'CS',
      defaultMinimumStaff: 1,
    });

    const brandRes = await request(app)
      .post('/api/brands')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ brandName: 'Nike', brandCode: 'nike' });
    expect(brandRes.status).toBe(201);

    const processRes = await request(app)
      .post('/api/processes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ processName: 'Customer Support', processCode: 'cs', defaultMinimumStaff: 1 });
    expect(processRes.status).toBe(201);
  });
});
