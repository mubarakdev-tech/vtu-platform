
import { Request, Response, NextFunction } from "express";
import AppError from "../utils/AppError";
import * as dataService from "../services/data.service";
import Provider from "../models/provider.model";
import DataPlan from "../models/dataPlan.model";

export const getDataPlans = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const network = String(req.params.network || "")
      .toLowerCase()
      .trim();

    if (!network) {
      return next(
        new AppError("Network is required", 400)
      );
    }

    const activeDataProviders = await Provider.find({
      active: true,
      supportsData: true,
      activeForData: true,
    })
      .select("_id")
      .limit(2)
      .lean();

    if (activeDataProviders.length !== 1) {
      return res.status(200).json({
        success: true,
        data: [],
      });
    }

    const activeProviderId = activeDataProviders[0]._id;

    const plans = await DataPlan.find({
      network: {
        $regex: "^" + network + "$",
        $options: "i",
      },
      active: true,
      $or: [
        {
          provider: activeProviderId,
          providerPlan: { $exists: true, $ne: null },
        },
        {
          providerMappings: {
            $elemMatch: {
              provider: activeProviderId,
              providerPlan: { $exists: true, $ne: null },
            },
          },
        },
      ],
    })
      .populate({
        path: "providerPlan",
        match: {
          active: true,
          provider: activeProviderId,
        },
        select: "_id",
      })
      .populate({
        path: "providerMappings.providerPlan",
        match: {
          active: true,
          provider: activeProviderId,
        },
        select: "_id",
      })
      .sort({ sortOrder: 1, name: 1 })
      .select("_id name amount validity provider providerPlan providerMappings")
      .lean();

    const availablePlans = plans.filter((plan: any) => {
      const legacyProviderId = String(
        plan.provider?._id || plan.provider || ""
      );

      const hasLegacyMapping =
        legacyProviderId === String(activeProviderId) &&
        Boolean(plan.providerPlan);

      const hasSelectedMapping = Array.isArray(plan.providerMappings) &&
        plan.providerMappings.some((mapping: any) =>
          String(mapping.provider?._id || mapping.provider || "") ===
            String(activeProviderId) &&
          Boolean(mapping.providerPlan)
        );

      return hasLegacyMapping || hasSelectedMapping;
    });
    const data = availablePlans.map((plan: any) => ({
      id: String(plan._id),
      name: plan.name,
      variation_code: String(plan._id),
      amount: Number(plan.amount),
      validity: plan.validity || "",
    }));

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error: any) {
    console.error(
      "GET DATA PLANS ERROR:",
      error?.message || error
    );

    return next(
      new AppError(
        error?.message || "Failed to fetch data plans",
        500
      )
    );
  }
};

export const buyData = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId =
      (req as any).user?.id ||
      (req as any).user?._id;

    if (!userId) {
      return next(new AppError("Unauthorized", 401));
    }

    const {
      network,
      phone,
      plan,
      amount,
      requestId,
    } = req.body;

    if (
      !network ||
      !phone ||
      !plan ||
      amount === undefined ||
      amount === null
    ) {
      return next(
        new AppError(
          "network, phone, plan and amount are required",
          400
        )
      );
    }

    if (
      typeof requestId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        requestId
      )
    ) {
      return next(
        new AppError(
          "A valid purchase request ID is required",
          400
        )
      );
    }

    const value = Number(amount);

    if (!Number.isFinite(value) || value <= 0) {
      return next(
        new AppError("Invalid amount", 400)
      );
    }


    const result = await dataService.buyData({
      userId: String(userId),
      network: String(network)
        .toLowerCase()
        .trim(),
      phone: String(phone).trim(),
      plan: String(plan),
      amount: value,
      requestId: requestId.toLowerCase(),
    });

    return res
      .status(
        result.status === "PENDING"
          ? 202
          : result.success
            ? 200
            : 400
      )
      .json(result);
  } catch (error: any) {
    console.error(
      "BUY DATA CONTROLLER ERROR:",
      error?.response?.data ||
        error?.message ||
        error
    );

    if (error instanceof AppError) {
      return next(error);
    }

    return next(
      new AppError(
        error?.message || "Data purchase failed",
        500
      )
    );
  }
};
