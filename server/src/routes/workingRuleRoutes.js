import { Router } from 'express';
import * as workingRuleController from '../controllers/workingRuleController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createWorkingRuleSchema,
  listWorkingRulesSchema,
  ruleIdParamSchema,
  updateWorkingRuleSchema,
} from '../validators/rulesAndLeaveValidator.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(ROLES.ADMIN, ROLES.POD_LEAD),
  validate(listWorkingRulesSchema),
  workingRuleController.list
);
router.post(
  '/',
  authorize(ROLES.ADMIN),
  validate(createWorkingRuleSchema),
  workingRuleController.create
);
router.patch(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(updateWorkingRuleSchema),
  workingRuleController.update
);
router.delete(
  '/:id',
  authorize(ROLES.ADMIN),
  validate(ruleIdParamSchema),
  workingRuleController.deactivate
);

export default router;
