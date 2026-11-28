import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { User } from '../src/models/index.js';
import { env } from '../src/config/env.js';
import {
  hashPassword,
  verifyPassword,
  signAccessToken,
} from '../src/services/authService.js';
import { ROLES } from '../src/utils/constants.js';

function mockQuery(result) {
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

describe('Auth Service & RBAC API', () => {
  const adminId = new mongoose.Types.ObjectId();
  const employeeUserId = new mongoose.Types.ObjectId();
  const podLeadUserId = new mongoose.Types.ObjectId();

  let adminPasswordHash;

  beforeEach(async () => {
    adminPasswordHash = await hashPassword('StrongPass123!');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hashes and verifies passwords with bcrypt and signs valid JWTs', async () => {
    expect(adminPasswordHash).not.toBe('StrongPass123!');
    expect(await verifyPassword('StrongPass123!', adminPasswordHash)).toBe(true);
    expect(await verifyPassword('WrongPass', adminPasswordHash)).toBe(false);

    const token = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    const decoded = jwt.verify(token, env.JWT_SECRET);
    expect(decoded.sub).toBe(String(adminId));
    expect(decoded.role).toBe(ROLES.ADMIN);
  });

  it('POST /api/auth/login authenticates valid user and hides passwordHash', async () => {
    const fakeUser = {
      _id: adminId,
      name: 'Operations Admin',
      email: 'admin@smartroster.local',
      passwordHash: adminPasswordHash,
      role: ROLES.ADMIN,
      isActive: true,
      toObject() {
        return { ...this };
      },
    };

    vi.spyOn(User, 'findOne').mockReturnValue(mockQuery(fakeUser));

    const res = await request(app).post('/api/auth/login').send({
      email: 'admin@smartroster.local',
      password: 'StrongPass123!',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTypeOf('string');
    expect(res.body.data.user.email).toBe('admin@smartroster.local');
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  it('POST /api/auth/login rejects wrong password (401), inactive account (403), and invalid input (400)', async () => {
    const badValidation = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: '' });
    expect(badValidation.status).toBe(400);

    const activeUser = {
      _id: adminId,
      email: 'admin@smartroster.local',
      passwordHash: adminPasswordHash,
      role: ROLES.ADMIN,
      isActive: true,
    };
    vi.spyOn(User, 'findOne').mockReturnValue(mockQuery(activeUser));

    const wrongPass = await request(app).post('/api/auth/login').send({
      email: 'admin@smartroster.local',
      password: 'WrongPassword!',
    });
    expect(wrongPass.status).toBe(401);

    vi.spyOn(User, 'findOne').mockReturnValue(
      mockQuery({ ...activeUser, isActive: false })
    );
    const inactiveRes = await request(app).post('/api/auth/login').send({
      email: 'admin@smartroster.local',
      password: 'StrongPass123!',
    });
    expect(inactiveRes.status).toBe(403);
  });

  it('GET /api/auth/me enforces JWT authentication and returns active user', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const badToken = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);

    const token = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockQuery({
        _id: adminId,
        name: 'Operations Admin',
        email: 'admin@smartroster.local',
        passwordHash: adminPasswordHash,
        role: ROLES.ADMIN,
        isActive: true,
      })
    );

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('admin@smartroster.local');
    expect(meRes.body.data.user.passwordHash).toBeUndefined();
  });

  it('enforces backend RBAC on /api/auth/users (blocks EMPLOYEE and POD_LEAD, allows ADMIN)', async () => {
    const empToken = signAccessToken({ _id: employeeUserId, role: ROLES.EMPLOYEE });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockQuery({
        _id: employeeUserId,
        name: 'Rahul',
        email: 'rahul@company.com',
        role: ROLES.EMPLOYEE,
        isActive: true,
      })
    );

    const empRes = await request(app)
      .get('/api/auth/users')
      .set('Authorization', `Bearer ${empToken}`);
    expect(empRes.status).toBe(403);

    const podLeadToken = signAccessToken({ _id: podLeadUserId, role: ROLES.POD_LEAD });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockQuery({
        _id: podLeadUserId,
        name: 'Pod Lead',
        email: 'lead@company.com',
        role: ROLES.POD_LEAD,
        isActive: true,
      })
    );

    const leadRes = await request(app)
      .post('/api/auth/users')
      .set('Authorization', `Bearer ${podLeadToken}`)
      .send({
        name: 'New Emp',
        email: 'newemp@company.com',
        password: 'Password123!',
        role: ROLES.EMPLOYEE,
      });
    expect(leadRes.status).toBe(403);

    // Admin allowed
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockQuery({
        _id: adminId,
        name: 'Admin',
        email: 'admin@smartroster.local',
        role: ROLES.ADMIN,
        isActive: true,
      })
    );
    vi.spyOn(User, 'findOne').mockReturnValue(mockQuery(null));
    vi.spyOn(User, 'create').mockResolvedValue({
      _id: employeeUserId,
      name: 'New Emp',
      email: 'newemp@company.com',
      passwordHash: 'hashed',
      role: ROLES.EMPLOYEE,
      isActive: true,
      toObject() {
        return { ...this };
      },
    });

    const createRes = await request(app)
      .post('/api/auth/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'New Emp',
        email: 'newemp@company.com',
        password: 'Password123!',
        role: ROLES.EMPLOYEE,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.user.email).toBe('newemp@company.com');
    expect(createRes.body.data.user.passwordHash).toBeUndefined();
  });

  it('prevents an admin from deactivating their own account', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockQuery({
        _id: adminId,
        name: 'Admin',
        email: 'admin@smartroster.local',
        role: ROLES.ADMIN,
        isActive: true,
      })
    );

    const res = await request(app)
      .patch(`/api/auth/users/${adminId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('cannot deactivate your own account');
  });
});
