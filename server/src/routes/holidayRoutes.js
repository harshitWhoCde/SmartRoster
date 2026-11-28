import { Router } from 'express';
import * as holidayController from '../controllers/holidayController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createHolidaySchema,
  listHolidaysSchema,
  ruleIdParamSchema,
  updateHolidaySchema,
} from '../validators/rulesAndLeaveValidator.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD, ROLES.EMPLOYEE),
  validate(listHolidaysSchema),
  holidayController.list
);
router.post(
  '/',
  authorize(ROLES.ADMIN),
  validate(createHolidaySchema),
  holidayController.create
);
router.patch(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(updateHolidaySchema),
  holidayController.update
);
router.delete(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(ruleIdParamSchema),
  holidayController.deactivate
);

export default router;
