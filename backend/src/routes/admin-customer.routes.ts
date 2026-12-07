import { Router } from "express";
import { protectAdmin } from "../middleware/auth.middleware";
import { adminOnly } from "../middleware/admin.middleware";
import { auditAdminActivity } from "../middleware/adminAudit.middleware";
import { getAdminCustomers } from "../controllers/admin-customer.controller";

const router = Router();

router.use(protectAdmin, adminOnly, auditAdminActivity);

router.get("/", getAdminCustomers);

export default router;
