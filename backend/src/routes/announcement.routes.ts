import express from "express";

import {
  getAnnouncements,
  getAllAnnouncements,
  getAnnouncementById,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  toggleAnnouncementStatus,
} from "../controllers/announcement.controller";

import { protectAdmin } from "../middleware/auth.middleware";
import { adminOnly } from "../middleware/admin.middleware";
import { auditAdminActivity } from "../middleware/adminAudit.middleware";

const router =
  express.Router();

// =====================================================
// PUBLIC ANNOUNCEMENTS
// =====================================================
//
// GET /api/announcements
//
// No login required.
//
// Customer frontend can use this endpoint.
//
// =====================================================

router.get(
  "/",
  getAnnouncements
);

// =====================================================
// ADMIN ANNOUNCEMENTS
// =====================================================
//
// Everything below this point requires:
//
// 1. Valid login
// 2. Admin or super_admin role
//
// =====================================================

router.get(
  "/admin/all",
  protectAdmin,
  adminOnly,
  getAllAnnouncements
);

// =====================================================
// CREATE
// =====================================================
//
// POST /api/announcements
//
// =====================================================

router.post(
  "/",
  protectAdmin,
  adminOnly,
  auditAdminActivity,
  createAnnouncement
);

// =====================================================
// GET SINGLE
// =====================================================
//
// GET /api/announcements/:id
//
// =====================================================

router.get(
  "/:id",
  protectAdmin,
  adminOnly,
  getAnnouncementById
);

// =====================================================
// UPDATE
// =====================================================
//
// PUT /api/announcements/:id
//
// =====================================================

router.put(
  "/:id",
  protectAdmin,
  adminOnly,
  auditAdminActivity,
  updateAnnouncement
);

// =====================================================
// DELETE
// =====================================================
//
// DELETE /api/announcements/:id
//
// =====================================================

router.delete(
  "/:id",
  protectAdmin,
  adminOnly,
  auditAdminActivity,
  deleteAnnouncement
);

// =====================================================
// CHANGE STATUS
// =====================================================
//
// PATCH /api/announcements/:id/status
//
// =====================================================

router.patch(
  "/:id/status",
  protectAdmin,
  adminOnly,
  auditAdminActivity,
  toggleAnnouncementStatus
);

// =====================================================
// EXPORT
// =====================================================

export default router;
