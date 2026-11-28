import { Router } from 'express';
import * as assignmentController from '../controllers/assignmentController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  assignmentIdParamSchema,
  createAssignmentSchema,
  listAssignmentsSchema,
  updateAssignmentSchema,
} from '../validators/assignmentValidator.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD, ROLES.EMPLOYEE),
  validate(listAssignmentsSchema),
  assignmentController.list
);
router.post(
  '/',
  authorize(ROLES.ADMIN),
  validate(createAssignmentSchema),
  assignmentController.create
);
router.patch(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(updateAssignmentSchema),
  assignmentController.update
);
router.delete(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(assignmentIdParamSchema),
  assignmentController.deactivate
);

export default router;
