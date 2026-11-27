import { Response } from "express";
import mongoose from "mongoose";
import { AuthRequest } from "../middleware/auth.middleware";
import SupportTicket, {
  SupportStatus,
  SupportPriority,
  SupportCategory,
} from "../models/supportTicket.model";
import User from "../models/user.model";

const STATUSES: SupportStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_CUSTOMER",
  "RESOLVED",
  "CLOSED",
];

const PRIORITIES: SupportPriority[] = [
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
];

const CATEGORIES: SupportCategory[] = [
  "ACCOUNT_ACCESS",
  "VERIFICATION",
  "WALLET_FUNDING",
  "AIRTIME",
  "DATA",
  "PAYMENTS",
  "GENERAL_COMPLAINT",
];

const getAdminId = (req: AuthRequest): string | null => {
  const id = req.user?._id || req.user?.id;

  return id && mongoose.Types.ObjectId.isValid(String(id))
    ? String(id)
    : null;
};

const getTicketId = (req: AuthRequest): string | null => {
  const value = req.params.ticketId;
  const id = Array.isArray(value) ? value[0] : value;

  return id && mongoose.Types.ObjectId.isValid(id) ? id : null;
};

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// @desc    Get and filter all support tickets
// @route   GET /api/admin/support
// @access  Admin
export const getAdminSupportTickets = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};

    const status = String(req.query.status || "").toUpperCase();
    const priority = String(req.query.priority || "").toUpperCase();
    const category = String(req.query.category || "").toUpperCase();

    if (status && status !== "ALL") {
      if (!STATUSES.includes(status as SupportStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid support ticket status.",
        });
      }

      filter.status = status;
    }

    if (priority && priority !== "ALL") {
      if (!PRIORITIES.includes(priority as SupportPriority)) {
        return res.status(400).json({
          success: false,
          message: "Invalid support ticket priority.",
        });
      }

      filter.priority = priority;
    }

    if (category && category !== "ALL") {
      if (!CATEGORIES.includes(category as SupportCategory)) {
        return res.status(400).json({
          success: false,
          message: "Invalid support ticket category.",
        });
      }

      filter.category = category;
    }

    const search =
      typeof req.query.search === "string"
        ? req.query.search.trim().slice(0, 100)
        : "";

    if (search) {
      const expression = new RegExp(escapeRegex(search), "i");

      const matchingUsers = await User.find({
        $or: [{ name: expression }, { email: expression }],
      })
        .select("_id")
        .limit(200)
        .lean();

      const matchingUserIds = matchingUsers.map((user) => user._id);

      filter.$or = [
        { ticketNumber: expression },
        { subject: expression },
        { transactionReference: expression },
        ...(matchingUserIds.length
          ? [{ user: { $in: matchingUserIds } }]
          : []),
      ];
    }

    const [tickets, total] = await Promise.all([
      SupportTicket.find(filter)
        .select("-messages")
        .populate("user", "name email phone")
        .populate("assignedTo", "name email")
        .sort({ lastMessageAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      SupportTicket.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      tickets,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("GET ADMIN SUPPORT TICKETS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve support tickets.",
    });
  }
};

// @desc    Get one ticket with its full conversation
// @route   GET /api/admin/support/:ticketId
// @access  Admin
export const getAdminSupportTicket = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const ticketId = getTicketId(req);

    if (!ticketId) {
      return res.status(400).json({
        success: false,
        message: "Invalid support ticket reference.",
      });
    }

    const ticket = await SupportTicket.findById(ticketId)
      .populate("user", "name email phone")
      .populate("assignedTo", "name email");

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
    console.error("GET ADMIN SUPPORT TICKET ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve this support ticket.",
    });
  }
};

// @desc    Reply to a customer support ticket
// @route   POST /api/admin/support/:ticketId/reply
// @access  Admin
export const replyToSupportTicketAsAdmin = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const adminId = getAdminId(req);
    const ticketId = getTicketId(req);

    const message =
      typeof req.body.message === "string"
        ? req.body.message.trim()
        : "";

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required.",
      });
    }

    if (!ticketId) {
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

    const ticket = await SupportTicket.findById(ticketId);

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Support ticket not found.",
      });
    }

    if (ticket.status === "CLOSED") {
      return res.status(400).json({
        success: false,
        message: "This ticket is closed and cannot receive replies.",
      });
    }

    ticket.messages.push({
      sender: "ADMIN",
      senderId: new mongoose.Types.ObjectId(adminId),
      senderName: String(req.user?.name || "AbuPay Support").slice(0, 100),
      message,
      createdAt: new Date(),
    });

    ticket.status = "WAITING_FOR_CUSTOMER";
    ticket.lastMessageAt = new Date();
    ticket.resolvedAt = null;
    ticket.closedAt = null;

    await ticket.save();

    const updatedTicket = await SupportTicket.findById(ticket._id)
      .populate("user", "name email phone")
      .populate("assignedTo", "name email");

    return res.status(200).json({
      success: true,
      message: "Support reply sent successfully.",
      ticket: updatedTicket,
    });
  } catch (error) {
    console.error("ADMIN SUPPORT REPLY ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to send support reply.",
    });
  }
};

// @desc    Update support ticket status
// @route   PATCH /api/admin/support/:ticketId/status
// @access  Admin
export const updateSupportTicketStatus = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const ticketId = getTicketId(req);
    const status = String(req.body.status || "").toUpperCase();

    if (!ticketId) {
      return res.status(400).json({
        success: false,
        message: "Invalid support ticket reference.",
      });
    }

    if (!STATUSES.includes(status as SupportStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid support ticket status.",
      });
    }

    const ticket = await SupportTicket.findById(ticketId);

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Support ticket not found.",
      });
    }

    ticket.status = status as SupportStatus;
    ticket.resolvedAt =
      status === "RESOLVED" ? new Date() : null;
    ticket.closedAt =
      status === "CLOSED" ? new Date() : null;

    await ticket.save();

    return res.status(200).json({
      success: true,
      message: "Support ticket status updated.",
      ticket,
    });
  } catch (error) {
    console.error("UPDATE SUPPORT STATUS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update support ticket status.",
    });
  }
};

// @desc    Update support ticket priority
// @route   PATCH /api/admin/support/:ticketId/priority
// @access  Admin
export const updateSupportTicketPriority = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const ticketId = getTicketId(req);
    const priority = String(req.body.priority || "").toUpperCase();

    if (!ticketId) {
      return res.status(400).json({
        success: false,
        message: "Invalid support ticket reference.",
      });
    }

    if (!PRIORITIES.includes(priority as SupportPriority)) {
      return res.status(400).json({
        success: false,
        message: "Invalid support ticket priority.",
      });
    }

    const ticket = await SupportTicket.findByIdAndUpdate(
      ticketId,
      { $set: { priority } },
      { new: true, runValidators: true }
    );

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Support ticket not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Support ticket priority updated.",
      ticket,
    });
  } catch (error) {
    console.error("UPDATE SUPPORT PRIORITY ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update support ticket priority.",
    });
  }
};

// @desc    Assign or unassign a support ticket
// @route   PATCH /api/admin/support/:ticketId/assign
// @access  Admin
export const assignSupportTicket = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const ticketId = getTicketId(req);

    if (!ticketId) {
      return res.status(400).json({
        success: false,
        message: "Invalid support ticket reference.",
      });
    }

    const assignedTo = req.body.assignedTo;

    if (
      assignedTo !== null &&
      assignedTo !== "" &&
      assignedTo !== undefined
    ) {
      if (
        typeof assignedTo !== "string" ||
        !mongoose.Types.ObjectId.isValid(assignedTo)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid admin account reference.",
        });
      }

      const adminUser = await User.findOne({
        _id: assignedTo,
        role: { $in: ["admin", "super_admin"] },
      }).select("_id");

      if (!adminUser) {
        return res.status(400).json({
          success: false,
          message: "The selected account is not an admin or super admin.",
        });
      }
    }

    const ticket = await SupportTicket.findByIdAndUpdate(
      ticketId,
      {
        $set: {
          assignedTo:
            assignedTo === null || assignedTo === ""
              ? null
              : assignedTo || null,
        },
      },
      { new: true, runValidators: true }
    )
      .populate("user", "name email phone")
      .populate("assignedTo", "name email");

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Support ticket not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Support ticket assignment updated.",
      ticket,
    });
  } catch (error) {
    console.error("ASSIGN SUPPORT TICKET ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update support ticket assignment.",
    });
  }
};

// @desc    List administrators available for support ticket assignment
// @route   GET /api/admin/support/agents
// @access  Admin
export const getSupportAgents = async (
  _req: AuthRequest,
  res: Response
) => {
  try {
    const agents = await User.find({
      role: { $in: ["admin", "super_admin"] },
    })
      .select("_id name email")
      .sort({ name: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      agents,
    });
  } catch (error) {
    console.error("GET SUPPORT AGENTS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve support administrators.",
    });
  }
};
