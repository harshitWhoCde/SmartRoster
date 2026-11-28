import { Router } from 'express';
import * as leaveController from '../controllers/leaveController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createLeaveSchema,
  listLeavesSchema,
  reviewLeaveSchema,
} from '../validators/rulesAndLeaveValidator.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD, ROLES.EMPLOYEE),
  validate(listLeavesSchema),
  leaveController.list
);
router.post(
  '/',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD, ROLES.EMPLOYEE),
  validate(createLeaveSchema),
  leaveController.submit
);
router.patch(
  '/:id/review',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(reviewLeaveSchema),
  leaveController.review
);

export default router;
