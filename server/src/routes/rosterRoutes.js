import { Router } from 'express';
import * as rosterController from '../controllers/rosterController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  editRosterEntrySchema,
  generateRosterSchema,
  getRosterQuerySchema,
  revalidateAffectedSchema,
  rosterIdParamSchema,
} from '../validators/rosterValidator.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD, ROLES.EMPLOYEE),
  validate(getRosterQuerySchema),
  rosterController.list
);
router.get(
  '/:id',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(rosterIdParamSchema),
  rosterController.getById
);
router.post(
  '/generate',
  authorize(ROLES.ADMIN),
  validate(generateRosterSchema),
  rosterController.generate
);
router.post(
  '/:id/validate',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(rosterIdParamSchema),
  rosterController.validateRoster
);
router.post(
  '/:id/publish',
  authorize(ROLES.ADMIN),
  validate(rosterIdParamSchema),
  rosterController.publish
);
router.post(
  '/:id/unpublish',
  authorize(ROLES.ADMIN),
  validate(rosterIdParamSchema),
  rosterController.unpublish
);
router.post(
  '/:id/entries/preview',
  authorize(ROLES.ADMIN),
  validate(editRosterEntrySchema),
  rosterController.previewEntryEdit
);
router.patch(
  '/:id/entries',
  authorize(ROLES.ADMIN),
  validate(editRosterEntrySchema),
  rosterController.applyEntryEdit
);
router.get(
  '/:id/audit-logs',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(rosterIdParamSchema),
  rosterController.getAuditLogs
);
router.get(
  '/:id/revalidation-plan',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(rosterIdParamSchema),
  rosterController.getRevalidationSuggestions
);
router.post(
  '/:id/revalidate-affected',
  authorize(ROLES.ADMIN),
  validate(revalidateAffectedSchema),
  rosterController.revalidateAffected
);

export default router;
