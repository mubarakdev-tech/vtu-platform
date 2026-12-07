import { Router } from "express";
import { protectAdmin } from "../middleware/auth.middleware";
import { adminOnly } from "../middleware/admin.middleware";
import { getAdminAuditLogs } from "../controllers/admin-audit.controller";

const router = Router();
router.use(protectAdmin, adminOnly);
router.get("/", getAdminAuditLogs);
export default router;
