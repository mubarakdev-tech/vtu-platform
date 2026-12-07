import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  register,
  login,
  adminLogin,
  logout,
  adminLogout,
  forgotPassword,
  resetPassword,
  getMe,
  changePassword,
} from "../controllers/auth.controller";
import { protect, protectAdmin, requireTrustedOrigin, rejectUntrustedOriginIfPresent } from "../middleware/auth.middleware";

const router = Router();

const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    message: "Too many admin login attempts. Try again in 15 minutes.",
  },
});

router.post("/register", rejectUntrustedOriginIfPresent, register);
router.post("/login", rejectUntrustedOriginIfPresent, login);
router.post("/admin-login", requireTrustedOrigin, adminLoginLimiter, adminLogin);

router.get("/me", protect, getMe);
router.post("/change-password", protect, changePassword);
router.post("/logout", protect, logout);

router.get("/admin-me", protectAdmin, getMe);
router.post("/admin-change-password", protectAdmin, changePassword);
router.post("/admin-logout", protectAdmin, adminLogout);

router.post("/forgot-password", forgotPassword);
router.post("/reset-password/:token", resetPassword);

export default router;
