import type { Request, RequestHandler } from "express";

import {
  Response,
  NextFunction,
} from "express";

import { getWallet } from "../services/wallet.service";
import paystack from "../config/paystack";
import AppError from "../utils/AppError";
import { processWalletFunding } from "../services/wallet.funding.service";
import {
  calculatePaystackCustomerFee,
} from "../services/paystack-fee.service";

import { AuthRequest } from "../middleware/auth.middleware";
import {
  isValidPaystackWebhookSignature,
  verifyAndProcessPaystackWalletFunding,
} from "../services/paystack-wallet-funding.service";

/**
 * ==========================================
 * GET CURRENT USER WALLET
 * ==========================================
 */
export const getMyWallet = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return next(
        new AppError("Unauthorized", 401)
      );
    }

    const wallet = await getWallet(userId);

    return res.status(200).json({
      success: true,
      data: wallet,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * ==========================================
 * CALCULATE PAYSTACK FUNDING FEE
 * ==========================================
 *
 * Used by the frontend to display the
 * estimated payment processing fee before
 * the customer pays.
 */
export const calculateFundingFee = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return next(
        new AppError(
          "Unauthorized",
          401
        )
      );
    }

    const rawAmount = req.query.amount;
    const fundingAmount = Number(rawAmount);

    console.log(
      "================================="
    );
    console.log("FUNDING FEE CALCULATION");
    console.log("Requested amount:", fundingAmount);

    console.log(
      "================================="
    );

    /**
     * Validate amount.
     */
    if (
      !Number.isFinite(fundingAmount) ||
      fundingAmount <= 0
    ) {
      return next(
        new AppError(
          "Invalid funding amount",
          400
        )
      );
    }

    /**
     * Whole Naira only.
     */
    if (!Number.isSafeInteger(fundingAmount)) {
      return next(
        new AppError(
          "Funding amount must be a whole number",
          400
        )
      );
    }

    /**
     * Minimum funding.
     */
    if (fundingAmount < 100) {
      return next(
        new AppError(
          "Minimum funding amount is â‚¦100",
          400
        )
      );
    }

    /**
     * Calculate estimated Paystack
     * customer fee.
     */
    const result =
      calculatePaystackCustomerFee(fundingAmount);

    console.log(
      "Funding amount:",
      result.fundingAmount
    );
    console.log(
      "Estimated fee:",
      result.estimatedFee
    );
    console.log(
      "Estimated total:",
      result.estimatedTotal
    );

    return res.status(200).json({
      success: true,
      data: {
        fundingAmount: result.fundingAmount,
        estimatedFee: result.estimatedFee,
        estimatedTotal: result.estimatedTotal,
        currency: "NGN",
        isEstimate: true,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * ==========================================
 * INITIALIZE PAYSTACK WALLET FUNDING
 * ==========================================
 */
export const initializeFunding = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id;
    const email = req.user?.email;

    if (!userId || !email) {
      return next(
        new AppError(
          "Unauthorized",
          401
        )
      );
    }

    const rawAmount = req.body.amount;

    console.log(
      "================================="
    );
    console.log("PAYSTACK INITIALIZATION REQUEST");
    console.log("Raw amount:", rawAmount);
    console.log("Raw amount type:", typeof rawAmount);


    console.log(
      "================================="
    );

    /**
     * Convert incoming amount to number.
     */
    const fundingAmount = Number(rawAmount);

    /**
     * Validate amount.
     */
    if (
      !Number.isFinite(fundingAmount) ||
      fundingAmount <= 0
    ) {
      return next(
        new AppError(
          "Amount must be a number greater than zero",
          400
        )
      );
    }

    /**
     * Wallet funding must be whole Naira.
     */
    if (!Number.isSafeInteger(fundingAmount)) {
      return next(
        new AppError(
          "Funding amount must be a whole number with no decimal places",
          400
        )
      );
    }

    /**
     * Minimum funding.
     */
    if (fundingAmount < 100) {
      return next(
        new AppError(
          "Minimum funding amount is â‚¦100",
          400
        )
      );
    }

    /**
     * Convert Naira to Kobo.
     */
    const amountInKobo = fundingAmount * 100;

    /**
     * Ensure Paystack gets an integer.
     */
    if (
      !Number.isSafeInteger(amountInKobo) ||
      amountInKobo <= 0
    ) {
      return next(
        new AppError(
          "Invalid Paystack amount",
          400
        )
      );
    }

    console.log(
      "================================="
    );
    console.log("PAYSTACK AMOUNT CHECK");
    console.log("Funding amount:", fundingAmount);
    console.log("Amount in Kobo:", amountInKobo);
    console.log("Amount type:", typeof amountInKobo);
    console.log(
      "Is integer:",
      Number.isInteger(amountInKobo)
    );
    console.log(
      "================================="
    );

    /**
     * ========================================
     * INITIALIZE PAYSTACK
     * ========================================
     *
     * Continue sending the original wallet
     * funding amount. Paystack is configured
     * to pass transaction fees to the customer.
     */
    const response = await paystack.post(
      "/transaction/initialize",
      {
        email: email.trim(),
        amount: amountInKobo,
        currency: "NGN",
        callback_url:
          `${process.env.FRONTEND_URL}/dashboard/wallet`,
        metadata: {
          userId: String(userId),
          fundingAmount,
          fundingAmountKobo: amountInKobo,
          service: "WALLET_FUNDING",
        },
      }
    );

    console.log(
      "================================="
    );
    console.log("PAYSTACK INITIALIZE RESPONSE");
    console.log("Paystack initialization response received.");
    console.log(
      "================================="
    );

    const data = response.data;

    if (
      !data ||
      data.status !== true ||
      !data.data
    ) {
      return next(
        new AppError(
          data?.message ||
            "Unable to initialize Paystack payment",
          400
        )
      );
    }

    return res.status(200).json({
      success: true,
      message: "Payment initialized successfully",
      data: {
        authorization_url:
          data.data.authorization_url,
        access_code:
          data.data.access_code,
        reference:
          data.data.reference,
        email,
        amount: fundingAmount,
        amountInKobo,
      },
    });
  } catch (error: any) {
    console.error(
      "================================="
    );
    console.error("PAYSTACK INITIALIZATION ERROR");
    console.error("Paystack request failed.");
    console.error(
      "================================="
    );

    return next(
      new AppError(
        error?.response?.data?.message ||
          error?.message ||
          "Payment initialization failed",
        error?.response?.status || 500
      )
    );
  }
};

/**
 * ==========================================
 * VERIFY PAYSTACK FUNDING
 * ==========================================
 */
export const verifyFunding = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id;
    const { reference } = req.body || {};

    if (!userId) {
      return next(new AppError("Unauthorized", 401));
    }
    if (typeof reference !== "string" || !reference.trim()) {
      return next(new AppError("Payment reference is required", 400));
    }

    const verified = await verifyAndProcessPaystackWalletFunding(
      reference,
      String(userId)
    );
    const { result, fundingAmount, paidAmount, feeKobo } = verified;

    return res.status(200).json({
      success: true,
      message: result.alreadyProcessed
        ? "Payment already processed"
        : "Wallet funded successfully",
      data: {
        balance: result.balance,
        walletBalance: result.balance,
        amount: fundingAmount,
        paidAmount,
        fee: feeKobo,
        reference: verified.reference,
        transactionReference: verified.reference,
        alreadyProcessed: result.alreadyProcessed,
        transaction: result.transaction,
      },
    });
  } catch (error: any) {
    if (error?.response?.data) {
      return next(
        new AppError(
          error.response.data.message || "Payment verification failed",
          error.response.status || 502
        )
      );
    }
    return next(error);
  }
};

/**
 * Paystack server-to-server webhook.
 * Signature validation uses the exact raw request body captured in app.ts.
 */
export const paystackFundingWebhook: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    const signatureHeader = req.headers["x-paystack-signature"];
    const signature =
      typeof signatureHeader === "string"
        ? signatureHeader
        : undefined;

    if (!isValidPaystackWebhookSignature(rawBody, signature)) {
      return res.status(401).json({
        success: false,
        message: "Invalid Paystack webhook signature",
      });
    }

    const event = req.body?.event;
    if (event !== "charge.success") {
      return res.status(200).json({
        success: true,
        message: "Event acknowledged",
      });
    }

    const reference = req.body?.data?.reference;
    if (typeof reference !== "string" || !reference.trim()) {
      return res.status(400).json({
        success: false,
        message: "Webhook payment reference is missing",
      });
    }

    await verifyAndProcessPaystackWalletFunding(reference);
    return res.status(200).json({
      success: true,
      message: "Wallet funding webhook processed",
    });
  } catch (error: any) {
    // Return a server error for transient failures so Paystack can retry.
    if (error?.response?.data) {
      return res.status(502).json({
        success: false,
        message: "Unable to verify Paystack transaction",
      });
    }
    return next(error);
  }
};
