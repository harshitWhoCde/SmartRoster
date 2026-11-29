import { Router } from 'express';
import * as conflictController from '../controllers/conflictController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  listConflictsSchema,
  resolveConflictSchema,
} from '../validators/conflictValidator.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(listConflictsSchema),
  conflictController.list
);
router.patch(
  '/:id/resolve',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(resolveConflictSchema),
  conflictController.resolve
);

export default router;
