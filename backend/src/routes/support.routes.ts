import { Router } from "express";
import { protect } from "../middleware/auth.middleware";
import {
  createSupportTicket,
  getMySupportTickets,
  getMySupportTicket,
  replyToSupportTicket,
} from "../controllers/support.controller";

const router = Router();

router.use(protect);

router.post("/", createSupportTicket);
router.get("/", getMySupportTickets);
router.get("/:ticketId", getMySupportTicket);
router.post("/:ticketId/reply", replyToSupportTicket);

export default router;
