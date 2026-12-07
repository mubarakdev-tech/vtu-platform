import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import User from "../models/user.model";
import { isTrustedOrigin } from "../config/allowedOrigins";

export interface AuthRequest extends Request {
  user?: any;
}

interface JwtPayload {
  id: string;
  tokenVersion?: number;
  adminTokenVersion?: number;
  tokenType?: "customer" | "admin";
}

const getJwtSecret = (res: Response): string | null => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    console.error("AUTH ERROR: JWT_SECRET is missing");

    res.status(500).json({
      success: false,
      message: "Authentication configuration error",
    });

    return null;
  }

  return secret;
};

const checkAdminOrigin = (req: Request, res: Response): boolean => {
  const unsafeMethods = ["POST", "PUT", "PATCH", "DELETE"];

  if (!unsafeMethods.includes(req.method.toUpperCase())) {
    return true;
  }

  if (isTrustedOrigin(req.headers.origin)) {
    return true;
  }

  res.status(403).json({
    success: false,
    message: "Untrusted request origin.",
  });

  return false;
};

const hasTrustedCustomerOrigin = (req: Request): boolean => {
  const origin = req.headers.origin;

  if (origin !== undefined) {
    return isTrustedOrigin(origin);
  }

  const referer = req.headers.referer;

  if (!referer) return false;

  try {
    return isTrustedOrigin(new URL(referer).origin);
  } catch {
    return false;
  }
};
// Reject explicitly supplied but untrusted browser origins.
// Requests without Origin and Referer remain compatible.
export const rejectUntrustedOriginIfPresent = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const origin = req.headers.origin;
  const referer = req.headers.referer;

  if (origin === undefined && referer === undefined) {
    return next();
  }

  if (!hasTrustedCustomerOrigin(req)) {
    return res.status(403).json({
      success: false,
      message: "Untrusted request origin.",
    });
  }

  return next();
};

export const requireTrustedOrigin = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!checkAdminOrigin(req, res)) return;

  return next();
};
// CUSTOMER AUTHENTICATION
// Accepts customer Bearer tokens or the customer cookie only.
// Legacy tokens without tokenType are accepted only for role=user.

export const protect = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    let token: string | undefined;

    const authHeader = req.headers.authorization;

    if (authHeader?.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    }

    if (!token) {
      token = req.cookies?.token;

      const unsafeMethods = ["POST", "PUT", "PATCH", "DELETE"];

      if (
        token &&
        unsafeMethods.includes(req.method.toUpperCase()) &&
        !hasTrustedCustomerOrigin(req)
      ) {
        return res.status(403).json({
          success: false,
          message: "Request origin could not be verified.",
        });
      }
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Not authorized. Please login.",
      });
    }

    const secret = getJwtSecret(res);
    if (!secret) return;

    const decoded = jwt.verify(token, secret) as JwtPayload;

    if (!decoded?.id) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token.",
      });
    }

    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found.",
      });
    }

    // Customer endpoints must never accept administrator sessions.
    if (
      decoded.tokenType === "admin" ||
      (decoded.tokenType !== undefined &&
        decoded.tokenType !== "customer") ||
      user.role !== "user"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid customer session. Please login again.",
      });
    }

    if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
      return res.status(401).json({
        success: false,
        message: "Your session is no longer valid. Please login again.",
      });
    }

    req.user = user;
    return next();
  } catch (error: any) {
    console.error("CUSTOMER JWT ERROR:", error?.message);

    return res.status(401).json({
      success: false,
      message: "Session expired. Please login again.",
    });
  }
};

// ADMIN AUTHENTICATION
// Accepts only the HTTP-only adminToken cookie.
// Never accepts Authorization Bearer or the customer token cookie.

export const protectAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!checkAdminOrigin(req, res)) return;

    const token = req.cookies?.adminToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Administrator session required. Please login.",
      });
    }

    const secret = getJwtSecret(res);
    if (!secret) return;

    const decoded = jwt.verify(token, secret) as JwtPayload;

    if (!decoded?.id || decoded.tokenType !== "admin") {
      return res.status(401).json({
        success: false,
        message: "Invalid administrator session.",
      });
    }

    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Administrator account not found.",
      });
    }

    if (user.role !== "admin" && user.role !== "super_admin") {
      return res.status(403).json({
        success: false,
        message: "Administrator privileges required.",
      });
    }

    if (
      (decoded.adminTokenVersion ?? 0) !==
      (user.adminTokenVersion ?? 0)
    ) {
      return res.status(401).json({
        success: false,
        message: "Administrator session is no longer valid. Please login again.",
      });
    }

    req.user = user;
    return next();
  } catch (error: any) {
    console.error("ADMIN JWT ERROR:", error?.message);

    return res.status(401).json({
      success: false,
      message: "Administrator session expired. Please login again.",
    });
  }
};
