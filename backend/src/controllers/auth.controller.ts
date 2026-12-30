
import { Request, Response } from "express";
import User, { type IUser } from "../models/user.model";
import Wallet from "../models/wallet.model";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import transporter from "../config/email";
import env from "../config/env";
import { AuthRequest } from "../middleware/auth.middleware";
import {
  isStrongPassword,
  PASSWORD_POLICY_MESSAGE,
} from "../utils/passwordPolicy";
import { writeAdminAuditLog, writeAdminLoginFailureLog } from "../utils/adminAudit";

// ==========================================
// CREATE JWT
// ==========================================
const createToken = (id: string, tokenVersion = 0) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign({ id, tokenVersion, tokenType: "customer" }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });
};

const createAdminToken = (id: string, adminTokenVersion = 0) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign(
    { id, adminTokenVersion, tokenType: "admin" },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
};

// ==========================================
// COOKIE OPTIONS
// ==========================================
const isProduction = process.env.NODE_ENV === "production";

const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? ("none" as const) : ("lax" as const),
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

// ==========================================
// GENERATE UNIQUE REFERRAL CODE
// ==========================================
const generateUniqueReferralCode = async (): Promise<string> => {
  let referralCode = "";
  let exists = true;

  while (exists) {
    referralCode = `ABU${crypto
      .randomBytes(4)
      .toString("hex")
      .toUpperCase()}`;

    const existing = await User.findOne({ referralCode });
    exists = !!existing;
  }

  return referralCode;
};

// ==========================================
// REGISTER
// ==========================================
const sendVerificationEmail = async (user: IUser): Promise<boolean> => {
  const resendClient = transporter;

  if (!resendClient || !env.EMAIL_FROM) {
    return false;
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto
    .createHash("sha256")
    .update(rawToken)
    .digest("hex");

  try {
    user.verificationToken = tokenHash;
    user.verificationTokenExpires = new Date(
      Date.now() + 24 * 60 * 60 * 1000
    );
    user.verificationEmailLastSentAt = new Date();

    await user.save();

    const frontendUrl = (
      isProduction
        ? "https://abupay.com.ng"
        : env.FRONTEND_URL || "http://localhost:3000"
    ).replace(/\/+$/, "");

    const verificationLink =
      `${frontendUrl}/auth/verify-email/${rawToken}`;

    const safeName = user.name
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

    const emailResult = await resendClient.emails.send({
      from: env.EMAIL_FROM,
      to: user.email,
      subject: "Verify your AbuPay email address",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px;">
          <h2 style="color: #059669;">Welcome to AbuPay</h2>
          <p>Hello ${safeName},</p>
          <p>Please verify your email address to complete your AbuPay account setup.</p>
          <p><a href="${verificationLink}" style="display: inline-block; padding: 12px 20px; background: #059669; color: #ffffff; text-decoration: none; border-radius: 6px;">Verify Email Address</a></p>
          <p>This link expires in 24 hours and can only be used once.</p>
          <p>If you did not create this account, you can ignore this email.</p>
          <p>Regards,<br /><strong>AbuPay Team</strong></p>
        </div>
      `,
    });

    if (emailResult.error) {
      console.error('Verification email error:', emailResult.error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Unable to send verification email:', error);
    return false;
  }
};
export const register = async (req: Request, res: Response) => {
  try {
    const { name, email, phone, password, referralCode } = req.body;

    if (!name || !email || !phone || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email, phone and password are required.",
      });
    }

    if (!isStrongPassword(password)) {
      return res.status(400).json({
        success: false,
        message: PASSWORD_POLICY_MESSAGE,
      });
    }

    const cleanName = String(name).trim();
    const cleanEmail = String(email).toLowerCase().trim();
    const cleanPhone = String(phone).trim();

    const cleanReferralCode =
      typeof referralCode === "string"
        ? referralCode.trim().toUpperCase()
        : "";

    const existingUser = await User.findOne({ email: cleanEmail });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "User already exists.",
      });
    }

    let referringUser = null;

    if (cleanReferralCode) {
      referringUser = await User.findOne({
        referralCode: cleanReferralCode,
      });

      if (!referringUser) {
        return res.status(400).json({
          success: false,
          message: "Invalid referral code.",
        });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newReferralCode = await generateUniqueReferralCode();

    const user = await User.create({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      password: hashedPassword,
      role: "user",
      isVerified: false,
      referralCode: newReferralCode,
      referredBy: referringUser ? referringUser._id : null,
      referralCount: 0,
    });

    await Wallet.create({
      user: user._id,
      balance: 0,
    });

    if (referringUser) {
      await User.findByIdAndUpdate(referringUser._id, {
        $inc: { referralCount: 1 },
      });
    }

    const verificationEmailSent = await sendVerificationEmail(user);


    const token = createToken(
      user._id.toString(),
      user.tokenVersion ?? 0
    );

    res.cookie("token", token, cookieOptions);

    return res.status(201).json({
      success: true,
      message: verificationEmailSent
        ? "Account created successfully. Please check your email to verify your account."
        : "Account created successfully. You can request a verification email from your profile.",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        referralCode: user.referralCode,
        referralCount: user.referralCount,
        isVerified: user.isVerified,
      },
    });
  } catch (error: any) {
    console.error("Register error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

// ==========================================
// NORMAL USER LOGIN
// ==========================================
export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const user = await User.findOne({
      email: email.toLowerCase().trim(),
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    if (user.role !== "user") {
      return res.status(403).json({
        success: false,
        message: "Please use the administrator login.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const token = createToken(
      user._id.toString(),
      user.tokenVersion ?? 0
    );

    res.cookie("token", token, cookieOptions);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        referralCode: user.referralCode || null,
        referralCount: user.referralCount || 0,
        isVerified: user.isVerified,
      },
    });
  } catch (error: any) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

// ==========================================
// ADMIN LOGIN
// ==========================================
export const adminLogin = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const user = await User.findOne({
      email: email.toLowerCase().trim(),
    });

    if (!user) {
      await writeAdminLoginFailureLog({
        email,
        failureReason: "ACCOUNT_NOT_FOUND",
        statusCode: 401,
        req,
      });
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    if (user.role !== "admin" && user.role !== "super_admin") {
      await writeAdminLoginFailureLog({
        email,
        failureReason: "NOT_ADMIN",
        statusCode: 403,
        req,
      });
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin privileges required.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      await writeAdminLoginFailureLog({
        email,
        failureReason: "INVALID_PASSWORD",
        statusCode: 401,
        req,
      });
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const adminToken = createAdminToken(
      user._id.toString(),
      user.adminTokenVersion ?? 0
    );

    // Audit logging must not prevent a valid administrator from logging in.
    try {
      await writeAdminAuditLog({
        actor: user,
        action: "ADMIN_LOGIN",
        resource: "/api/auth/admin-login",
        method: "POST",
        statusCode: 200,
        req,
      });
    } catch (auditError) {
      console.error("Admin login audit write failed:", auditError);
    }

    res.cookie("adminToken", adminToken, cookieOptions);

    return res.status(200).json({
      success: true,
      message: "Admin login successful",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        referralCode: user.referralCode || null,
        referralCount: user.referralCount || 0,
      },
    });
  } catch (error: any) {
    console.error("Admin login error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ==========================================
// GET CURRENT USER
// ==========================================
export const getMe = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Not authorized. Please login.",
      });
    }

    return res.status(200).json({
      success: true,
      user: {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        phone: req.user.phone,
        role: req.user.role,
        referralCode: req.user.referralCode || null,
        referralCount: req.user.referralCount || 0,
        isVerified: req.user.isVerified,
      },
    });
  } catch (error: any) {
    console.error("Get current user error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ==========================================
// LOGOUT
// ==========================================
export const logout = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user || req.user.role !== "user") {
      return res.status(401).json({
        success: false,
        message: "Not authorized. Please login.",
      });
    }

    const user = await User.findById(req.user._id);

    if (!user || user.role !== "user") {
      return res.status(401).json({
        success: false,
        message: "Customer session is invalid.",
      });
    }

    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    res.clearCookie("token", {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? ("none" as const) : ("lax" as const),
      path: "/",
    });

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    console.error("Customer logout session revocation failed:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to confirm customer session revocation.",
    });
  }
};

export const adminLogout = async (req: AuthRequest, res: Response) => {
  try {
    if (
      !req.user ||
      (req.user.role !== "admin" && req.user.role !== "super_admin")
    ) {
      return res.status(401).json({
        success: false,
        message: "Not authorized. Please login.",
      });
    }

    const user = await User.findById(req.user._id);

    if (
      !user ||
      (user.role !== "admin" && user.role !== "super_admin")
    ) {
      return res.status(401).json({
        success: false,
        message: "Administrator session is invalid.",
      });
    }

    user.adminTokenVersion = (user.adminTokenVersion ?? 0) + 1;
    await user.save();

    try {
      await writeAdminAuditLog({
        actor: user,
        action: "ADMIN_LOGOUT",
        resource: "/api/auth/admin-logout",
        method: "POST",
        statusCode: 200,
        req,
      });
    } catch (auditError) {
      console.error("Admin logout audit write failed:", auditError);
    }

    res.clearCookie("adminToken", {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? ("none" as const) : ("lax" as const),
      path: "/",
    });

    return res.status(200).json({
      success: true,
      message: "Administrator logged out successfully",
    });
  } catch (error) {
    console.error("Admin logout session revocation failed:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to confirm administrator session revocation.",
    });
  }
};

export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email address is required.",
      });
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (!transporter || !env.EMAIL_FROM) {
      console.error(
        "Password reset email unavailable: Resend is not configured."
      );

      return res.status(503).json({
        success: false,
        message:
          "Password reset email is temporarily unavailable. Please try again later.",
      });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenHash = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    user.resetPasswordToken = resetTokenHash;
    user.resetPasswordExpires = new Date(
      Date.now() + 15 * 60 * 1000
    );

    await user.save();

    const frontendUrl =
      process.env.FRONTEND_URL || "http://localhost:3000";

    const resetLink = `${frontendUrl}/reset-password/${resetToken}`;

    const emailResult = await transporter.emails.send({
      from: env.EMAIL_FROM,
      to: user.email,
      subject: "AbuPay Password Reset",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px;">
          <h2 style="color: #059669;">AbuPay Password Reset</h2>
          <p>Hello ${user.name},</p>
          <p>We received a request to reset your AbuPay password.</p>
          <p>Click the button below to create a new password:</p>
          <p>
            <a href="${resetLink}" style="display: inline-block; padding: 12px 20px; background-color: #059669; color: white; text-decoration: none; border-radius: 6px;">
              Reset Password
            </a>
          </p>
          <p>This password reset link will expire in 15 minutes.</p>
          <p>If you did not request a password reset, you can safely ignore this email.</p>
          <p>Regards,<br /><strong>AbuPay Team</strong></p>
        </div>
      `,
    });

    if (emailResult.error) {
      console.error("Resend email error:", emailResult.error);

      return res.status(500).json({
        success: false,
        message: "Unable to send password reset email.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Password reset email sent successfully",
    });
  } catch (error: any) {
    console.error("Forgot password error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

// ==========================================
// RESET PASSWORD
// ==========================================
export const resetPassword = async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    const { newPassword } = req.body;

    if (typeof token !== "string" || !token.trim()) {
      return res.status(400).json({
        success: false,
        message: "Reset token is required",
      });
    }

    if (!newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password is required",
      });
    }

    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({
        success: false,
        message: PASSWORD_POLICY_MESSAGE,
      });
    }

    const resetTokenHash = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const user = await User.findOne({
      resetPasswordToken: { $in: [resetTokenHash, token] },
      resetPasswordExpires: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired reset token",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    user.password = hashedPassword;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    user.adminTokenVersion = (user.adminTokenVersion ?? 0) + 1;
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;

    await user.save();

    if (user.role === "admin" || user.role === "super_admin") {
      try {
        await writeAdminAuditLog({
          actor: user,
          action: "ADMIN_PASSWORD_RESET",
          resource: "/api/auth/reset-password",
          method: "POST",
          statusCode: 200,
          req,
        });
      } catch (auditError) {
        console.error(
          "Admin password-reset audit write failed:",
          auditError
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: "Password reset successfully",
    });
  } catch (error: any) {
    console.error("Reset password error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ==========================================
// CHANGE PASSWORD
// ==========================================
export const changePassword = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Not authorized. Please login.",
      });
    }

    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message:
          "Current password and new password are required.",
      });
    }

    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({
        success: false,
        message: PASSWORD_POLICY_MESSAGE,
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const isMatch = await bcrypt.compare(
      currentPassword,
      user.password
    );

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    const samePassword = await bcrypt.compare(
      newPassword,
      user.password
    );

    if (samePassword) {
      return res.status(400).json({
        success: false,
        message:
          "New password must be different from your current password.",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    user.password = hashedPassword;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    user.adminTokenVersion = (user.adminTokenVersion ?? 0) + 1;

    await user.save();

    res.clearCookie("token", { ...cookieOptions });
    res.clearCookie("adminToken", { ...cookieOptions });

    if (user.role === "admin" || user.role === "super_admin") {
      try {
        await writeAdminAuditLog({
          actor: user,
          action: "ADMIN_PASSWORD_CHANGED",
          resource: req.originalUrl.split("?")[0],
          method: "POST",
          statusCode: 200,
          req,
        });
      } catch (auditError) {
        console.error(
          "Admin password-change audit write failed:",
          auditError
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: "Password changed successfully. Please login again.",
    });
  } catch (error: any) {
    console.error("Change password error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error.",
    });
  }
};


// ==========================================
// EMAIL VERIFICATION
// ==========================================
export const verifyEmail = async (req: Request, res: Response) => {
  try {
    const { token } = req.body;

    if (
      typeof token !== "string" ||
      !/^[a-f0-9]{64}$/i.test(token)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired verification link.",
      });
    }

    const tokenHash = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const verifiedUser = await User.findOneAndUpdate(
      {
        verificationToken: tokenHash,
        verificationTokenExpires: { $gt: new Date() },
        isVerified: false,
        role: "user",
      },
      {
        $set: {
          isVerified: true,
          verificationToken: null,
          verificationTokenExpires: null,
          verificationEmailLastSentAt: null,
        },
      },
      { new: true }
    );

    if (!verifiedUser) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired verification link.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Your email address has been verified successfully.",
    });
  } catch (error) {
    console.error("Email verification error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to verify your email address. Please try again.",
    });
  }
};

// ==========================================
// RESEND EMAIL VERIFICATION
// ==========================================
export const resendVerificationEmail = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!req.user || req.user.role !== "user") {
      return res.status(401).json({
        success: false,
        message: "Customer authentication is required.",
      });
    }

    if (!transporter || !env.EMAIL_FROM) {
      return res.status(503).json({
        success: false,
        message: 'Verification email service is not configured. Please try again later.',
      });
    }

    const cutoff = new Date(Date.now() - 60 * 1000);

    const user = await User.findOneAndUpdate(
      {
        _id: req.user._id,
        role: "user",
        isVerified: false,
        $or: [
          { verificationEmailLastSentAt: null },
          { verificationEmailLastSentAt: { $exists: false } },
          { verificationEmailLastSentAt: { $lte: cutoff } },
        ],
      },
      {
        $set: {
          verificationEmailLastSentAt: new Date(),
        },
      },
      { new: true }
    );

    if (!user) {
      const currentUser = await User.findById(req.user._id);

      if (!currentUser || currentUser.role !== "user") {
        return res.status(401).json({
          success: false,
          message: "Customer account not found.",
        });
      }

      if (currentUser.isVerified) {
        return res.status(200).json({
          success: true,
          message: "Your email address is already verified.",
        });
      }

      return res.status(429).json({
        success: false,
        message: "Please wait 60 seconds before requesting another verification email.",
      });
    }

    const emailSent = await sendVerificationEmail(user);

    if (!emailSent) {
      return res.status(503).json({
        success: false,
        message: 'Unable to confirm email delivery. Please check your inbox before requesting another email.',
      });
    }

    return res.status(200).json({
      success: true,
      message: "A new verification email has been sent. Please check your inbox.",
    });
  } catch (error) {
    console.error("Resend verification email error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to resend the verification email. Please try again.",
    });
  }
};