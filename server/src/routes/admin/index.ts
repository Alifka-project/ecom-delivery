import { Router } from 'express';
import { requireAdmin } from '../../middleware/auth.js';
import catalog from './catalog.js';
import dashboard from './dashboard.js';
import orders from './orders.js';
import people from './people.js';

const router = Router();
router.use('/admin', requireAdmin);
router.use(dashboard);
router.use(catalog);
router.use(people);
router.use(orders);

export default router;
