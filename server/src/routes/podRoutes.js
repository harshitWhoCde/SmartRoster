import { Router } from 'express';
import * as podController from '../controllers/podController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createPodSchema,
  idParamSchema,
  listSimpleSchema,
  podMemberAddSchema,
  podMemberRemoveSchema,
  updatePodSchema,
} from '../validators/masterDataValidator.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(listSimpleSchema),
  podController.list
);
router.get(
  '/:id',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(idParamSchema),
  podController.getById
);
router.post(
  '/',
  authorize(ROLES.ADMIN),
  validate(createPodSchema),
  podController.create
);
router.patch(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(updatePodSchema),
  podController.update
);
router.post(
  '/:id/members',
  authorize(ROLES.ADMIN),
  validate(podMemberAddSchema),
  podController.addMember
);
router.delete(
  '/:id/members/:employeeId',
  authorize(ROLES.ADMIN),
  validate(podMemberRemoveSchema),
  podController.removeMember
);
router.delete(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(idParamSchema),
  podController.deactivate
);

export default router;
