import { Router } from 'express';
import * as brandController from '../controllers/brandController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createBrandSchema,
  idParamSchema,
  listSimpleSchema,
  updateBrandSchema,
} from '../validators/masterDataValidator.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(listSimpleSchema),
  brandController.list
);
router.get(
  '/:id',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(idParamSchema),
  brandController.getById
);
router.post(
  '/',
  authorize(ROLES.ADMIN),
  validate(createBrandSchema),
  brandController.create
);
router.patch(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(updateBrandSchema),
  brandController.update
);
router.delete(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(idParamSchema),
  brandController.deactivate
);

export default router;
