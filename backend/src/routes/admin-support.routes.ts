import { Router } from "express";
import { protectAdmin } from "../middleware/auth.middleware";
import { adminOnly } from "../middleware/admin.middleware";
import { auditAdminActivity } from "../middleware/adminAudit.middleware";

import {
  getAdminSupportTickets,
  getAdminSupportTicket,
  getSupportAgents,
  replyToSupportTicketAsAdmin,
  updateSupportTicketStatus,
  updateSupportTicketPriority,
  assignSupportTicket,
} from "../controllers/admin-support.controller";

const router = Router();

router.use(protectAdmin, adminOnly);

router.get("/agents", getSupportAgents);
router.get("/", getAdminSupportTickets);
router.get("/:ticketId", getAdminSupportTicket);

router.post("/:ticketId/reply", auditAdminActivity, replyToSupportTicketAsAdmin);
router.patch("/:ticketId/status", auditAdminActivity, updateSupportTicketStatus);
router.patch("/:ticketId/priority", auditAdminActivity, updateSupportTicketPriority);
router.patch("/:ticketId/assign", auditAdminActivity, assignSupportTicket);

export default router;
