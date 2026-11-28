import { Router } from 'express';
import * as processController from '../controllers/processController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createProcessSchema,
  idParamSchema,
  listSimpleSchema,
  updateProcessSchema,
} from '../validators/masterDataValidator.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(listSimpleSchema),
  processController.list
);
router.get(
  '/:id',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(idParamSchema),
  processController.getById
);
router.post(
  '/',
  authorize(ROLES.ADMIN),
  validate(createProcessSchema),
  processController.create
);
router.patch(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(updateProcessSchema),
  processController.update
);
router.delete(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(idParamSchema),
  processController.deactivate
);

export default router;
