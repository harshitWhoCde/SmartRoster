import { Router } from 'express';
import * as reportController from '../controllers/reportController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.use(authenticate);
router.use(authorize(ROLES.ADMIN, ROLES.POD_LEAD));

router.get(
  '/monthly',
  validate(reportController.monthlyReportSchema),
  reportController.getMonthly
);
router.get(
  '/monthly/export',
  validate(reportController.monthlyReportSchema),
  reportController.exportMonthlyCsv
);

export default router;
