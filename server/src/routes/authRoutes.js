import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as authController from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  changePasswordSchema,
  createUserSchema,
  listUsersSchema,
  loginSchema,
  updateUserStatusSchema,
} from '../validators/authValidator.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again later.',
  },
});

router.post('/login', loginLimiter, validate(loginSchema), authController.login);
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.getMe);
router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  authController.changePassword
);

router.get(
  '/users',
  authenticate,
  authorize(ROLES.ADMIN),
  validate(listUsersSchema),
  authController.listUsers
);
router.post(
  '/users',
  authenticate,
  authorize(ROLES.ADMIN),
  validate(createUserSchema),
  authController.createUser
);
router.patch(
  '/users/:id/status',
  authenticate,
  authorize(ROLES.ADMIN),
  validate(updateUserStatusSchema),
  authController.updateUserStatus
);

export default router;
