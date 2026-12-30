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
  verifyEmail,
  resendVerificationEmail,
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

const verifyEmailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many verification attempts. Please try again later.",
  },
});

const resendVerificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many verification email requests. Please try again later.",
  },
});
router.post("/register", rejectUntrustedOriginIfPresent, register);
router.post("/login", rejectUntrustedOriginIfPresent, login);
router.post("/verify-email", rejectUntrustedOriginIfPresent, verifyEmailLimiter, verifyEmail);
router.post("/resend-verification", rejectUntrustedOriginIfPresent, protect, resendVerificationLimiter, resendVerificationEmail);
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
