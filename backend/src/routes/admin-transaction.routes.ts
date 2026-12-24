
import { Router } from "express";
import { protectAdmin } from "../middleware/auth.middleware";
import { adminOnly } from "../middleware/admin.middleware";
import { auditAdminActivity } from "../middleware/adminAudit.middleware";
import {
  getAdminTransactions,
  adminRefundTransaction,
  adminHistoricalDataRefund,
} from "../controllers/admin-transaction.controller";

const router = Router();

router.post(
  "/historical-refund",
  protectAdmin,
  adminOnly,
  adminHistoricalDataRefund
);

router.use(protectAdmin, adminOnly, auditAdminActivity);

router.get("/", getAdminTransactions);

router.post("/:transactionId/refund", adminRefundTransaction);

export default router;
