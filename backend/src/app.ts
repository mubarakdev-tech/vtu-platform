
import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import cookieParser from "cookie-parser";

import authRoutes from "./routes/auth.routes";
import userRoutes from "./routes/user.routes";
import walletRoutes from "./routes/wallet.routes";
import airtimeRoutes from "./routes/airtime.routes";
import transactionRoutes from "./routes/transaction.routes";
import adminTransactionRoutes from "./routes/admin-transaction.routes";
import adminProviderRoutes from "./routes/admin-provider.routes";
import adminAirtimePricingRoutes from "./routes/admin-airtime-pricing.routes";
import adminCustomerRoutes from "./routes/admin-customer.routes";
import dataRoutes from "./routes/data.routes";
import bulkPurchaseRoutes from "./routes/bulk-purchase.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import financialLedgerRoutes from "./routes/financial-ledger.routes";
import dataPricingRoutes from "./routes/data-pricing.routes";
import announcementRoutes from "./routes/announcement.routes";
import adminAuditRoutes from "./routes/admin-audit.routes";
import supportRoutes from "./routes/support.routes";
import adminSupportRoutes from "./routes/admin-support.routes";

import { errorHandler } from "./middleware/error.middleware";
import logger from "./utils/logger";
import { allowedOrigins } from "./config/allowedOrigins";

const app = express();

// =====================================================
// RENDER / REVERSE PROXY CONFIGURATION
// =====================================================

app.set("trust proxy", 1);

// =====================================================
// SECURITY
// =====================================================

app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: "cross-origin",
    },
  })
);

// =====================================================
// CORS
// =====================================================


app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      console.log("CORS BLOCKED ORIGIN:", origin);
      callback(new Error("Not allowed by CORS"));
    },

    credentials: true,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
    ],
  })
);

// =====================================================
// COMPRESSION
// =====================================================

app.use(compression());

// =====================================================
// BODY PARSING
// =====================================================

app.use(
  express.json({
    limit: "10mb",
    verify: (req, _res, buffer) => {
      const request = req as typeof req & {
        originalUrl?: string;
        rawBody?: Buffer;
      };

      if (
        request.originalUrl?.split("?")[0] ===
        "/api/wallet/fund/webhook"
      ) {
        request.rawBody = Buffer.from(buffer);
      }
    },
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "10mb",
  })
);

// =====================================================
// COOKIE PARSER
// =====================================================

app.use(cookieParser());

// =====================================================
// RATE LIMITING
// =====================================================

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

app.use("/api", limiter);

// =====================================================
// HTTP LOGGING
// =====================================================

app.use(
  morgan("combined", {
    stream: {
      write: (message) => {
        logger.info(message.trim());
      },
    },
  })
);

// =====================================================
// HEALTH CHECKS
// =====================================================

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "VTU Platform API is running 🚀",
  });
});

app.get("/api", (req, res) => {
  res.status(200).json({
    success: true,
    message: "AbuPay API is running 🚀",
  });
});

// =====================================================
// AUTH ROUTES
// =====================================================

app.use("/api/auth", authRoutes);

// =====================================================
// USER ROUTES
// =====================================================

app.use("/api/user", userRoutes);

// =====================================================
// WALLET ROUTES
// =====================================================

app.use("/api/wallet", walletRoutes);

// =====================================================
// AIRTIME ROUTES
// =====================================================

app.use("/api/airtime", airtimeRoutes);

// =====================================================
// DATA ROUTES
// Customer data-plan loading and purchase endpoints.
// =====================================================

app.use("/api/data", dataRoutes);

// =====================================================
// BULK PURCHASE ROUTES
// Reuses existing Airtime/Data purchase services.
// =====================================================

app.use("/api/bulk", bulkPurchaseRoutes);

// =====================================================
// CUSTOMER TRANSACTION ROUTES
// Existing customer-scoped endpoint remains unchanged.
// =====================================================

app.use("/api/transactions", transactionRoutes);

// =====================================================
// ADMIN TRANSACTION ROUTES
// Protected by protect + adminOnly in the route file.
// =====================================================

app.use("/api/admin/transactions", adminTransactionRoutes);
app.use("/api/admin/providers", adminProviderRoutes);
app.use("/api/admin/airtime-pricing", adminAirtimePricingRoutes);
app.use("/api/admin/customers", adminCustomerRoutes);
app.use("/api/admin/audit-logs", adminAuditRoutes);

// =====================================================
// DASHBOARD ROUTES
// =====================================================

app.use("/api/dashboard", dashboardRoutes);

// =====================================================
// FINANCIAL LEDGER ROUTES
// =====================================================

app.use("/api/financial-ledger", financialLedgerRoutes);

// =====================================================
// DATA PRICING ROUTES
// =====================================================

app.use("/api/data-pricing", dataPricingRoutes);

// =====================================================
// ANNOUNCEMENT ROUTES
// =====================================================

app.use("/api/announcements", announcementRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/admin/support", adminSupportRoutes);

// =====================================================
// 404 HANDLER
// =====================================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
    path: req.originalUrl,
  });
});

// =====================================================
// GLOBAL ERROR HANDLER
// =====================================================

app.use(errorHandler);

// =====================================================
// EXPORT
// =====================================================

export default app;
