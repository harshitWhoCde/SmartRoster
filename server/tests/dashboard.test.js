import { describe, it, expect, vi, afterEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import {
  User,
  Employee,
  Brand,
  Process,
  Pod,
  Leave,
  Roster,
  Assignment,
} from '../src/models/index.js';
import { signAccessToken } from '../src/services/authService.js';
import { ROLES } from '../src/utils/constants.js';

function mockChain(result) {
  const chain = {
    select: () => chain,
    populate: () => chain,
    sort: () => chain,
    limit: () => chain,
    lean: () => Promise.resolve(result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

describe('GET /api/dashboard/overview', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('requires authentication (401)', async () => {
    const res = await request(app).get('/api/dashboard/overview');
    expect(res.status).toBe(401);
  });

  it('returns live zeroed KPIs and chart arrays when collections are empty', async () => {
    const adminId = new mongoose.Types.ObjectId();
    const token = signAccessToken({ _id: adminId, role: ROLES.ADMIN });

    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({
        _id: adminId,
        name: 'Admin',
        email: 'admin@smartroster.local',
        role: ROLES.ADMIN,
        isActive: true,
      })
    );
    vi.spyOn(Employee, 'countDocuments').mockResolvedValue(0);
    vi.spyOn(Brand, 'countDocuments').mockResolvedValue(0);
    vi.spyOn(Process, 'countDocuments').mockResolvedValue(0);
    vi.spyOn(Pod, 'countDocuments').mockResolvedValue(0);
    vi.spyOn(Leave, 'countDocuments').mockResolvedValue(0);
    vi.spyOn(Leave, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Roster, 'findOne').mockReturnValue(mockChain(null));
    vi.spyOn(Pod, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Brand, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Employee, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Assignment, 'find').mockReturnValue(mockChain([]));

    const res = await request(app)
      .get('/api/dashboard/overview')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.kpis.totalEmployees).toBe(0);
    expect(res.body.data.kpis.rosterStatus).toBe('NOT_GENERATED');
    expect(res.body.data.charts.podDistribution).toEqual([]);
    expect(res.body.data.lists.pendingLeaves).toEqual([]);
  });
});
