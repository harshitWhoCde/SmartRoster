import { Router } from 'express';
import * as employeeController from '../controllers/employeeController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createEmployeeSchema,
  idParamSchema,
  listEmployeesSchema,
  updateEmployeeSchema,
} from '../validators/masterDataValidator.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(listEmployeesSchema),
  employeeController.list
);
router.get(
  '/:id',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(idParamSchema),
  employeeController.getById
);
router.post(
  '/',
  authorize(ROLES.ADMIN),
  validate(createEmployeeSchema),
  employeeController.create
);
router.patch(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(updateEmployeeSchema),
  employeeController.update
);
router.delete(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(idParamSchema),
  employeeController.deactivate
);

export default router;
