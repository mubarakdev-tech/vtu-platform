import { Response } from "express";
import { randomBytes } from "crypto";
import mongoose from "mongoose";
import { AuthRequest } from "../middleware/auth.middleware";
import SupportTicket, {
  SupportCategory,
} from "../models/supportTicket.model";
import Transaction from "../models/transaction.model";

const SUPPORT_CATEGORIES: SupportCategory[] = [
  "ACCOUNT_ACCESS",
  "VERIFICATION",
  "WALLET_FUNDING",
  "AIRTIME",
  "DATA",
  "PAYMENTS",
  "GENERAL_COMPLAINT",
];

const getUserId = (req: AuthRequest): string | null => {
  const id = req.user?._id || req.user?.id;
  return id ? String(id) : null;
};

const generateTicketNumber = (): string => {
  const date = new Date();
  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("");

  return `ABU-${datePart}-${randomBytes(3).toString("hex").toUpperCase()}`;
};

// @desc    Create a customer support ticket
// @route   POST /api/support
// @access  Private
export const createSupportTicket = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = getUserId(req);
    const { category, subject, message, transactionReference } = req.body;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Please login to submit a support ticket.",
      });
    }

    if (!SUPPORT_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid support category.",
      });
    }

    const cleanSubject =
      typeof subject === "string" ? subject.trim() : "";
    const cleanMessage =
      typeof message === "string" ? message.trim() : "";
    const cleanReference =
      typeof transactionReference === "string"
        ? transactionReference.trim()
        : "";

    if (cleanSubject.length < 3 || cleanSubject.length > 150) {
      return res.status(400).json({
        success: false,
        message: "Subject must be between 3 and 150 characters.",
      });
    }

    if (!cleanMessage || cleanMessage.length > 5000) {
      return res.status(400).json({
        success: false,
        message: "Message must be between 1 and 5000 characters.",
      });
    }

    if (cleanReference.length > 150) {
      return res.status(400).json({
        success: false,
        message: "Transaction reference cannot exceed 150 characters.",
      });
    }

    if (cleanReference) {
      const customerTransaction = await Transaction.findOne({
        user: userId,
        reference: cleanReference,
      })
        .select("_id")
        .lean();

      if (!customerTransaction) {
        return res.status(400).json({
          success: false,
          message: "The transaction reference was not found in your account.",
        });
      }
    }

    const ticket = await SupportTicket.create({
      ticketNumber: generateTicketNumber(),
      user: userId,
      category,
      subject: cleanSubject,
      transactionReference: cleanReference || null,
      status: "OPEN",
      priority: "MEDIUM",
      messages: [
        {
          sender: "CUSTOMER",
          senderId: userId,
          senderName: String(req.user?.name || "Customer").slice(0, 100),
          message: cleanMessage,
          createdAt: new Date(),
        },
      ],
      lastMessageAt: new Date(),
    });

    return res.status(201).json({
      success: true,
      message: "Your support ticket has been submitted successfully.",
      ticket,
    });
  } catch (error: any) {
    console.error("CREATE SUPPORT TICKET ERROR:", error);

    if (error?.code === 11000) {
      return res.status(503).json({
        success: false,
        message: "Unable to generate a ticket reference. Please try again.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to submit your support ticket at this time.",
    });
  }
};

// @desc    Get the authenticated customer's support tickets
// @route   GET /api/support
// @access  Private
export const getMySupportTickets = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = getUserId(req);

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Please login to view your support tickets.",
      });
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const [tickets, total] = await Promise.all([
      SupportTicket.find({ user: userId })
        .select("-messages")
        .sort({ lastMessageAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SupportTicket.countDocuments({ user: userId }),
    ]);

    return res.status(200).json({
      success: true,
      count: tickets.length,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      tickets,
    });
  } catch (error) {
    console.error("GET CUSTOMER SUPPORT TICKETS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve your support tickets.",
    });
  }
};

// @desc    Get one of the authenticated customer's support tickets
// @route   GET /api/support/:ticketId
// @access  Private
export const getMySupportTicket = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = getUserId(req);
    const ticketId = Array.isArray(req.params.ticketId) ? req.params.ticketId[0] : req.params.ticketId;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Please login to view this support ticket.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(ticketId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid support ticket reference.",
      });
    }

    const ticket = await SupportTicket.findOne({
      _id: ticketId,
      user: userId,
    }).populate("assignedTo", "name");

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Support ticket not found.",
      });
    }

    return res.status(200).json({
      success: true,
      ticket,
    });
  } catch (error) {
    console.error("GET CUSTOMER SUPPORT TICKET ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve this support ticket.",
    });
  }
};

// @desc    Reply to the authenticated customer's support ticket
// @route   POST /api/support/:ticketId/reply
// @access  Private
export const replyToSupportTicket = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = getUserId(req);
    const ticketId = Array.isArray(req.params.ticketId) ? req.params.ticketId[0] : req.params.ticketId;
    const message =
      typeof req.body.message === "string" ? req.body.message.trim() : "";

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Please login to reply to this support ticket.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(ticketId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid support ticket reference.",
      });
    }

    if (!message || message.length > 5000) {
      return res.status(400).json({
        success: false,
        message: "Reply must be between 1 and 5000 characters.",
      });
    }

    const ticket = await SupportTicket.findOne({
      _id: ticketId,
      user: userId,
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Support ticket not found.",
      });
    }

    if (ticket.status === "CLOSED") {
      return res.status(400).json({
        success: false,
        message: "This ticket is closed. Please create a new support ticket.",
      });
    }

    ticket.messages.push({
      sender: "CUSTOMER",
      senderId: new mongoose.Types.ObjectId(userId),
      senderName: String(req.user?.name || "Customer").slice(0, 100),
      message,
      createdAt: new Date(),
    });

    if (ticket.status === "RESOLVED") {
      ticket.status = "OPEN";
      ticket.resolvedAt = null;
    } else if (ticket.status === "WAITING_FOR_CUSTOMER") {
      ticket.status = "IN_PROGRESS";
    }

    ticket.lastMessageAt = new Date();
    await ticket.save();

    return res.status(200).json({
      success: true,
      message: "Your reply has been sent successfully.",
      ticket,
    });
  } catch (error) {
    console.error("CUSTOMER SUPPORT REPLY ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to send your reply at this time.",
    });
  }
};
