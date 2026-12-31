
import { Request, Response, NextFunction } from "express";
import DataPlan from "../models/dataPlan.model";
import ProviderPlan from "../models/providerPlan.model";
import Provider from "../models/provider.model";
import AppError from "../utils/AppError";
import { registeredProviders } from "../providers/provider.registry";
import { compareLiveDataCatalogues } from "../services/data-catalogue-comparison.service";
/**
 * Keep exactly one mapping per provider while preserving other providers.
 * The legacy provider/providerPlan pair remains compatible.
 */
const upsertDataPlanProviderMapping = (
  dataPlan: any,
  providerId: any,
  providerPlanId: any
) => {
  const selectedProviderId = String(providerId);
  const mappings = Array.isArray(dataPlan.providerMappings)
    ? [...dataPlan.providerMappings]
    : [];

  const byProvider = new Map<string, any>();

  // Preserve existing mappings, collapsing duplicate provider entries.
  for (const mapping of mappings) {
    const key = String(mapping.provider?._id || mapping.provider || "");
    if (key) {
      byProvider.set(key, mapping);
    }
  }

  const legacyProviderId = dataPlan.provider?._id || dataPlan.provider;
  const legacyProviderPlanId =
    dataPlan.providerPlan?._id || dataPlan.providerPlan;

  if (legacyProviderId && legacyProviderPlanId) {
    const legacyKey = String(legacyProviderId);

    if (!byProvider.has(legacyKey)) {
      byProvider.set(legacyKey, {
        provider: legacyProviderId,
        providerPlan: legacyProviderPlanId,
      });
    }
  }

  // Update only the selected provider's mapping.
  byProvider.set(selectedProviderId, {
    provider: providerId,
    providerPlan: providerPlanId,
  });

  dataPlan.providerMappings = Array.from(byProvider.values());

  // Keep legacy references current when updating their original provider.
  if (
    legacyProviderId &&
    String(legacyProviderId) === selectedProviderId
  ) {
    dataPlan.providerPlan = providerPlanId;
  }
};

export const listDataPricingPlans = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const [plans, activeProviders] = await Promise.all([
      DataPlan.find()
        .sort({ network: 1, sortOrder: 1, name: 1 })
        .populate("provider", "key displayName")
        .populate(
          "providerPlan",
          "name providerCost providerPlanCode validity active"
        )
        .populate("providerMappings.provider", "key displayName")
        .populate(
          "providerMappings.providerPlan",
          "name providerCost providerPlanCode validity active"
        )
        .lean(),
      Provider.find({
        active: true,
        supportsData: true,
        activeForData: true,
      })
        .select("_id key displayName")
        .limit(2)
        .lean(),
    ]);

    // The customer purchase service requires exactly one active data
    // provider. Make the register's primary provider/cost reflect that
    // same mapping instead of always showing the legacy provider fields.
    const activeProvider =
      activeProviders.length === 1 ? activeProviders[0] as any : null;
    const activeProviderId = activeProvider
      ? String(activeProvider._id)
      : null;

    const getValidCost = (rawCost: any): number | null =>
      rawCost !== null &&
      rawCost !== undefined &&
      rawCost !== "" &&
      Number.isFinite(Number(rawCost))
        ? Number(rawCost)
        : null;

    const data = plans.map((plan: any) => {
      const providerMappings = Array.isArray(plan.providerMappings)
        ? plan.providerMappings.map((mapping: any) => {
            const mappedProvider = mapping.provider;
            const mappedPlan = mapping.providerPlan;
            const mappedCost = getValidCost(mappedPlan?.providerCost);

            return {
              provider: mappedProvider
                ? {
                    key: mappedProvider.key,
                    displayName: mappedProvider.displayName,
                  }
                : null,
              providerPlan: mappedPlan
                ? {
                    id: String(mappedPlan._id),
                    name: mappedPlan.name,
                    code: mappedPlan.providerPlanCode,
                    active: Boolean(mappedPlan.active),
                  }
                : null,
              providerCost: mappedCost,
              expectedProfit:
                mappedCost === null
                  ? null
                  : Number((Number(plan.amount) - mappedCost).toFixed(2)),
              costStatus: mappedCost === null ? "UNKNOWN" : "RECORDED",
            };
          })
        : [];

      const activeMapping = activeProviderId
        ? (Array.isArray(plan.providerMappings)
            ? plan.providerMappings.find((mapping: any) =>
                String(mapping.provider?._id || mapping.provider || "") ===
                activeProviderId
              )
            : null)
        : null;

      const legacyProviderId = String(
        plan.provider?._id || plan.provider || ""
      );
      const usesLegacyActiveMapping =
        Boolean(activeProviderId) && legacyProviderId === activeProviderId;

      const selectedProvider = activeMapping
        ? activeMapping.provider
        : usesLegacyActiveMapping
          ? plan.provider
          : activeProvider || plan.provider;

      const selectedProviderPlan = activeMapping
        ? activeMapping.providerPlan
        : usesLegacyActiveMapping || !activeProvider
          ? plan.providerPlan
          : null;

      const providerCost = getValidCost(selectedProviderPlan?.providerCost);

      return {
        id: String(plan._id),
        network: plan.network,
        dataType: plan.dataType,
        name: plan.name,
        validity: plan.validity || selectedProviderPlan?.validity || "",
        provider: selectedProvider
          ? {
              key: selectedProvider.key,
              displayName: selectedProvider.displayName,
            }
          : null,
        providerPlan: selectedProviderPlan
          ? {
              id: String(selectedProviderPlan._id),
              name: selectedProviderPlan.name,
              code: selectedProviderPlan.providerPlanCode,
              active: Boolean(selectedProviderPlan.active),
            }
          : null,
        providerCost,
        sellingPrice: Number(plan.amount),
        expectedProfit:
          providerCost === null
            ? null
            : Number((Number(plan.amount) - providerCost).toFixed(2)),
        active: Boolean(plan.active),
        costStatus: providerCost === null ? "UNKNOWN" : "RECORDED",
        providerMappings,
      };
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
};
export const updateDataPricingPlan = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;
    const { sellingPrice, providerCost, active, costConfirmed, providerKey } = req.body || {};

    if (
      sellingPrice === undefined &&
      providerCost === undefined &&
      active === undefined
    ) {
      return next(
        new AppError("No pricing changes supplied", 400)
      );
    }

    if (
      sellingPrice !== undefined &&
      (
        sellingPrice === null ||
        String(sellingPrice).trim() === "" ||
        !Number.isFinite(Number(sellingPrice)) ||
        Number(sellingPrice) <= 0
      )
    ) {
      return next(
        new AppError(
          "Selling price must be greater than zero",
          400
        )
      );
    }

    if (
      providerCost !== undefined &&
      costConfirmed !== true
    ) {
      return next(
        new AppError(
          "Explicit confirmation is required before updating provider cost",
          400
        )
      );
    }

    if (
      providerCost !== undefined &&
      (
        providerCost === null ||
        String(providerCost).trim() === "" ||
        !Number.isFinite(Number(providerCost)) ||
        Number(providerCost) < 0
      )
    ) {
      return next(
        new AppError(
          "Provider cost must be a valid non-negative amount",
          400
        )
      );
    }

    if (
      active !== undefined &&
      typeof active !== "boolean"
    ) {
      return next(
        new AppError("Active must be true or false", 400)
      );
    }

    const plan = await DataPlan.findById(id);

    if (!plan) {
      return next(new AppError("Data plan not found", 404));
    }

    let linkedProviderPlan: any = null;

    if (providerCost !== undefined) {
      let selectedProviderId: string | null = null;

      if (providerKey !== undefined) {
        const selectedProvider = await Provider.findOne({
          key: String(providerKey).toLowerCase().trim(),
        }).select("_id key");

        if (!selectedProvider) {
          return next(new AppError("Selected provider was not found", 404));
        }

        selectedProviderId = String(selectedProvider._id);

        const mappings: any[] = Array.isArray((plan as any).providerMappings)
          ? (plan as any).providerMappings
          : [];

        const selectedMapping = mappings.find(
          (mapping) =>
            String(mapping.provider?._id || mapping.provider || "") ===
            selectedProviderId
        );

        let selectedProviderPlanId = selectedMapping?.providerPlan || null;

        const legacyProviderId = String(
          (plan as any).provider?._id || (plan as any).provider || ""
        );

        if (
          !selectedProviderPlanId &&
          legacyProviderId === selectedProviderId
        ) {
          selectedProviderPlanId = plan.providerPlan;
        }

        if (!selectedProviderPlanId) {
          return next(
            new AppError(
              "This AbuPay plan has no mapping for the selected provider",
              409
            )
          );
        }

        linkedProviderPlan = await ProviderPlan.findOne({
          _id: selectedProviderPlanId,
          provider: selectedProvider._id,
        });
      } else {
        if (!plan.providerPlan) {
          return next(
            new AppError(
              "Map this AbuPay plan to a provider plan before updating its provider cost",
              409
            )
          );
        }

        linkedProviderPlan = await ProviderPlan.findById(plan.providerPlan);
      }

      if (!linkedProviderPlan) {
        return next(
          new AppError(
            "The selected provider plan was not found or does not belong to that provider",
            409
          )
        );
      }

      linkedProviderPlan.providerCost = Number(providerCost);
    }

    const effectiveSellingPrice =
      sellingPrice !== undefined
        ? Number(sellingPrice)
        : Number(plan.amount);

    // Allow deactivation without requiring a profitable mapping.
    const requiresActiveProviderCheck =
      active === true || sellingPrice !== undefined;

    let responseProviderPlan = linkedProviderPlan;

    if (requiresActiveProviderCheck) {
      const activeProviders = await Provider.find({
        active: true,
        supportsData: true,
        activeForData: true,
      }).limit(2);

      if (activeProviders.length !== 1) {
        return next(
          new AppError(
            "Exactly one active data provider is required before activation or repricing",
            409
          )
        );
      }

      const activeProvider = activeProviders[0];
      const activeProviderId = String(activeProvider._id);

      const mappings: any[] = Array.isArray(plan.providerMappings)
        ? plan.providerMappings
        : [];

      const activeMapping = mappings.find(
        (mapping) =>
          String(mapping.provider?._id || mapping.provider || "") ===
          activeProviderId
      );

      let activeProviderPlanId =
        activeMapping?.providerPlan || null;

      const legacyProviderId = String(
        (plan as any).provider?._id ||
        (plan as any).provider ||
        ""
      );

      if (!activeProviderPlanId && legacyProviderId === activeProviderId) {
        activeProviderPlanId = plan.providerPlan;
      }

      if (!activeProviderPlanId) {
        return next(
          new AppError(
            "This plan has no mapping for the active data provider",
            409
          )
        );
      }

      const activeProviderPlan =
        linkedProviderPlan &&
        String(linkedProviderPlan._id) === String(activeProviderPlanId)
          ? linkedProviderPlan
          : await ProviderPlan.findOne({
              _id: activeProviderPlanId,
              provider: activeProvider._id,
            });

      responseProviderPlan = activeProviderPlan;

      if (!activeProviderPlan || !activeProviderPlan.active) {
        return next(
          new AppError(
            "The active provider plan is unavailable",
            409
          )
        );
      }

      const activeCost = activeProviderPlan.providerCost;

      if (
        activeCost === null ||
        activeCost === undefined ||
        !Number.isFinite(Number(activeCost)) ||
        Number(activeCost) < 0
      ) {
        return next(
          new AppError(
            "A valid active provider cost is required before activation or repricing",
            400
          )
        );
      }

      if (effectiveSellingPrice <= Number(activeCost)) {
        return next(
          new AppError(
            "Selling price must be greater than the active provider cost",
            400
          )
        );
      }
    }

    // Protect the specifically edited provider cost as well.
    if (providerCost !== undefined && linkedProviderPlan) {
      const editedCost = Number(linkedProviderPlan.providerCost);

      if (
        !Number.isFinite(editedCost) ||
        editedCost < 0 ||
        effectiveSellingPrice <= editedCost
      ) {
        return next(
          new AppError(
            "Selling price must be greater than the edited provider cost",
            400
          )
        );
      }

      await linkedProviderPlan.save();
    }
    const planUpdates: Record<string, number | boolean> = {};

    if (sellingPrice !== undefined) {
      plan.amount = Number(sellingPrice);
      planUpdates.amount = Number(sellingPrice);
    }

    if (active !== undefined) {
      plan.active = active;
      planUpdates.active = active;
    }

    if (Object.keys(planUpdates).length > 0) {
      await DataPlan.updateOne(
        { _id: plan._id },
        { $set: planUpdates },
        { runValidators: false }
      );
    }

    if (!responseProviderPlan && plan.providerPlan) {
      responseProviderPlan = await ProviderPlan.findById(
        plan.providerPlan
      );
    }

    const rawCost = responseProviderPlan?.providerCost;

    const cost =
      rawCost !== null &&
      rawCost !== undefined &&
      rawCost !== "" &&
      Number.isFinite(Number(rawCost))
        ? Number(rawCost)
        : null;

    const updatedSellingPrice =
      sellingPrice !== undefined
        ? Number(sellingPrice)
        : Number(plan.amount);

    return res.status(200).json({
      success: true,
      message: "Data pricing updated",
      data: {
        id: String(plan._id),
        network: plan.network,
        name: plan.name,
        sellingPrice: updatedSellingPrice,
        providerCost: cost,
        expectedProfit:
          cost === null
            ? null
            : Number(
                (updatedSellingPrice - cost).toFixed(2)
              ),
        active:
          active !== undefined
            ? active
            : Boolean(plan.active),
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const listDataPricingProviders = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const providers = await Provider.find({
      supportsData: true,
    })
      .sort({ sortOrder: 1, displayName: 1 })
      .select("key displayName")
      .lean();

    const data = providers
      .filter((provider: any) => {
        const adapter = registeredProviders[provider.key];

        return Boolean(
          adapter &&
          typeof adapter.getDataPlans === "function"
        );
      })
      .map((provider: any) => ({
        key: provider.key,
        displayName: provider.displayName,
      }));

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const getDataProviderCatalogue = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const providerKey = String(
      req.params.providerKey || ""
    )
      .trim()
      .toLowerCase();

    const network = String(req.query.network || "")
      .trim()
      .toLowerCase();

    if (!network) {
      return next(
        new AppError("Network is required", 400)
      );
    }

    const provider = await Provider.findOne({
      key: providerKey,
      supportsData: true,
    }).lean();

    if (!provider) {
      return next(
        new AppError(
          "Provider is not active or does not support data",
          404
        )
      );
    }

    const adapter = registeredProviders[providerKey];

    if (
      !adapter ||
      typeof adapter.getDataPlans !== "function"
    ) {
      return next(
        new AppError(
          "No data integration is registered for this provider",
          409
        )
      );
    }

    // Read only the selected provider's catalogue.
    // No purchase or provider fallback is performed.
    const catalogue = await adapter.getDataPlans(network);

    const data = (catalogue || [])
      .map((item: any) => {
        const raw = item.raw || {};
        const amount = Number(item.amount);

        const rawProviderCost =
          item.corporate_amount ?? raw.corporate_amount;

        const parsedProviderCost = Number(rawProviderCost);

        const providerCost =
          providerKey === "vtuagent" &&
          Number.isFinite(amount) &&
          amount >= 0
            ? amount
            : providerKey === "bigisub" &&
                rawProviderCost !== undefined &&
                rawProviderCost !== null &&
                String(rawProviderCost).trim() !== "" &&
                Number.isFinite(parsedProviderCost) &&
                parsedProviderCost > 0
              ? parsedProviderCost
              : null;

        return {
          name: String(
            item.name || item.variation_code || ""
          ),
          code: String(item.variation_code || ""),
          catalogueAmount:
            item.amount !== undefined &&
            item.amount !== null &&
            Number.isFinite(amount)
              ? amount
              : null,
          providerCost,
          validity: String(
            item.validity ||
            raw.validity ||
            raw.duration ||
            ""
          ),
        };
      })
      .filter((item: any) => item.code !== "");

    return res.status(200).json({
      success: true,
      data: {
        provider: {
          key: provider.key,
          displayName: provider.displayName,
        },
        network,
        plans: data,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const mapDataPricingPlan = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;

    const providerKey = String(
      req.body?.providerKey || ""
    )
      .trim()
      .toLowerCase();

    const providerPlanCode = String(
      req.body?.providerPlanCode || ""
    ).trim();

    const rawCost = req.body?.providerCost;
    const providerCost = Number(rawCost);
    const costConfirmed = req.body?.costConfirmed;

    if (!providerKey || !providerPlanCode) {
      return next(
        new AppError(
          "Provider and provider plan code are required",
          400
        )
      );
    }

    if (
      rawCost === undefined ||
      rawCost === null ||
      String(rawCost).trim() === "" ||
      !Number.isFinite(providerCost) ||
      providerCost < 0
    ) {
      return next(
        new AppError(
          "Enter a valid provider buying cost",
          400
        )
      );
    }

    if (costConfirmed !== true) {
      return next(
        new AppError(
          "Confirm that the buying cost has been verified against the provider account",
          400
        )
      );
    }

    const plan = await DataPlan.findById(id);

    if (!plan) {
      return next(
        new AppError("Data plan not found", 404)
      );
    }

    const provider = await Provider.findOne({
      key: providerKey,
      supportsData: true,
    });

    if (!provider) {
      return next(
        new AppError(
          "Provider is not active or does not support data",
          404
        )
      );
    }

    const adapter = registeredProviders[providerKey];

    if (
      !adapter ||
      typeof adapter.getDataPlans !== "function"
    ) {
      return next(
        new AppError(
          "No data integration is registered for this provider",
          409
        )
      );
    }

    // Verify the exact plan code against the selected provider.
    const catalogue = await adapter.getDataPlans(
      plan.network
    );

    const selectedPlan = (catalogue || []).find(
      (item: any) =>
        String(item.variation_code || "") ===
        providerPlanCode
    ) as any;

    if (!selectedPlan) {
      return next(
        new AppError(
          "The selected plan code was not found in the provider's current catalogue for this network",
          409
        )
      );
    }

    const raw = selectedPlan.raw || {};
    const catalogueAmount = Number(selectedPlan.amount);

    let liveProviderCost = providerCost;

    if (providerKey === "vtuagent") {
      if (!Number.isFinite(catalogueAmount) || catalogueAmount < 0) {
        return next(
          new AppError("VTUAgent did not return a valid current buying cost.", 409)
        );
      }
      if (Math.abs(providerCost - catalogueAmount) > 0.01) {
        return next(
          new AppError(
            `VTUAgent buying cost mismatch. The current API price is ${catalogueAmount}. Refresh the catalogue and confirm the current cost.`,
            409
          )
        );
      }
      liveProviderCost = catalogueAmount;
    }

    if (providerKey === "bigisub") {
      const corporateCost = Number(
        selectedPlan.corporate_amount ?? raw.corporate_amount
      );
      if (!Number.isFinite(corporateCost) || corporateCost <= 0) {
        return next(
          new AppError("BigiSub did not return a valid current corporate buying cost.", 409)
        );
      }
      if (Math.abs(providerCost - corporateCost) > 0.01) {
        return next(
          new AppError(
            `BigiSub buying cost mismatch. The current corporate cost is ${corporateCost}. Refresh the catalogue and confirm the current cost.`,
            409
          )
        );
      }
      liveProviderCost = corporateCost;
    }

    const verifiedProviderCost = liveProviderCost;

    const session = await Provider.startSession();
    let transactionResult: any;

    try {
      transactionResult = await session.withTransaction(async () => {
        const currentPlan = await DataPlan.findById(id).session(session);

        if (!currentPlan) {
          throw new AppError("Data plan not found", 404);
        }

        const linkedProviderPlan =
          await ProviderPlan.findOneAndUpdate(
            {
              provider: provider._id,
              network: currentPlan.network,
              dataType: currentPlan.dataType,
              providerPlanCode,
            },
            {
              $set: {
                name: String(
                  selectedPlan.name ||
                  selectedPlan.variation_code
                ),
                validity: String(
                  selectedPlan.validity ||
                  raw.validity ||
                  raw.duration ||
                  ""
                ),
                providerCost: verifiedProviderCost,
                active: true,
                "metadata.catalogueSource": providerKey,
                "metadata.catalogueAmount":
                  Number.isFinite(catalogueAmount)
                    ? catalogueAmount
                    : null,
                "metadata.catalogueCheckedAt": new Date(),
              },
            },
            {
              new: true,
              upsert: true,
              runValidators: true,
              setDefaultsOnInsert: true,
              session,
            }
          );

        // Preserve the customer selling price and other provider mappings.
        upsertDataPlanProviderMapping(
          currentPlan,
          provider._id,
          linkedProviderPlan._id
        );

        await currentPlan.save({ session });

        return {
          linkedProviderPlan,
          plan: currentPlan,
        };
      });

      if (!transactionResult) {
        throw new AppError(
          "Single data-plan mapping transaction did not complete.",
          500
        );
      }
    } finally {
      await session.endSession();
    }

    const { linkedProviderPlan, plan: mappedPlan } = transactionResult;

    return res.status(200).json({
      success: true,
      message: "Provider mapping saved",
      data: {
        id: String(mappedPlan._id),
        provider: {
          key: provider.key,
          displayName: provider.displayName,
        },
        providerPlan: {
          id: String(linkedProviderPlan._id),
          name: linkedProviderPlan.name,
          code: linkedProviderPlan.providerPlanCode,
          providerCost: linkedProviderPlan.providerCost,
        },
        sellingPrice: Number(mappedPlan.amount),
        expectedProfit: Number(
          (Number(mappedPlan.amount) - verifiedProviderCost).toFixed(2)
        ),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Bulk import/map selected live provider catalogue plans.
 *
 * Safety rules:
 * - Provider catalogue is re-fetched server-side.
 * - Only explicitly selected provider plan codes are processed.
 * - Provider buying cost must be explicitly supplied and confirmed.
 * - Customer selling price must be explicitly supplied for new AbuPay plans.
 * - Existing AbuPay selling prices are never overwritten.
 */
export const bulkMapDataPricingPlans = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const {
      providerKey,
      network,
      dataType = "DATA",
      items,
      costConfirmed,
    } = req.body ?? {};

    const normalizedProviderKey = String(providerKey || "")
      .trim()
      .toLowerCase();

    const normalizedNetwork = String(network || "")
      .trim()
      .toLowerCase();

    const normalizedDataType = String(dataType || "DATA")
      .trim()
      .toUpperCase();

    if (!normalizedProviderKey) {
      return next(new AppError("Provider is required.", 400));
    }

    if (!normalizedNetwork) {
      return next(new AppError("Network is required.", 400));
    }

    if (
      !["DATA", "DATA_SHARE", "GIFTING", "AWOOF"].includes(
        normalizedDataType
      )
    ) {
      return next(new AppError("Invalid data type.", 400));
    }

    if (!Array.isArray(items) || items.length === 0) {
      return next(
        new AppError("Select at least one provider plan.", 400)
      );
    }

    if (costConfirmed !== true) {
      return next(
        new AppError(
          "Provider buying costs must be verified before bulk mapping.",
          400
        )
      );
    }

    const provider = await Provider.findOne({
      key: normalizedProviderKey,
      supportsData: true,
    });

    if (!provider) {
      return next(
        new AppError(
          "Selected provider is unavailable for data services.",
          404
        )
      );
    }

    const adapter =
      registeredProviders[
        normalizedProviderKey as keyof typeof registeredProviders
      ];

    if (!adapter || typeof adapter.getDataPlans !== "function") {
      return next(
        new AppError(
          "Selected provider does not expose a data catalogue.",
          400
        )
      );
    }

    // Re-fetch the provider catalogue on the server.
    // Never trust catalogue details supplied by the browser.
    const livePlans = await adapter.getDataPlans(normalizedNetwork);

    const liveCatalogue = new Map<
      string,
      {
        name: string;
        code: string;
        catalogueAmount: number | null;
        providerCost: number | null;
        validity: string;
      }
    >();

    for (const rawPlan of (Array.isArray(livePlans) ? livePlans : []) as any[]) {
      const code = String(
        rawPlan?.variation_code ??
          rawPlan?.code ??
          rawPlan?.plan_id ??
          ""
      ).trim();

      if (!code) continue;

      const rawAmount =
        rawPlan?.amount ??
        rawPlan?.provider_amount ??
        rawPlan?.variation_amount;

      const parsedAmount = Number(rawAmount);

      const rawCorporateAmount = rawPlan?.corporate_amount;
      const parsedCorporateAmount = Number(rawCorporateAmount);

      const liveProviderCost =
        normalizedProviderKey === "vtuagent" &&
        Number.isFinite(parsedAmount) &&
        parsedAmount >= 0
          ? parsedAmount
          : normalizedProviderKey === "bigisub" &&
              rawCorporateAmount !== undefined &&
              rawCorporateAmount !== null &&
              String(rawCorporateAmount).trim() !== "" &&
              Number.isFinite(parsedCorporateAmount) &&
              parsedCorporateAmount > 0
            ? parsedCorporateAmount
            : null;

      liveCatalogue.set(code, {
        name: String(
          rawPlan?.name ??
            rawPlan?.variation_name ??
            "Data Plan"
        ).trim(),
        code,
        catalogueAmount: Number.isFinite(parsedAmount)
          ? parsedAmount
          : null,
        providerCost: liveProviderCost,
        validity: String(rawPlan?.validity ?? "").trim(),
      });
    }

    // Validate the entire batch before making any database writes.
    const validatedCodes = new Set<string>();
    const validatedDataPlanIds = new Set<string>();
    const validatedResolvedDataPlanIds = new Set<string>();

    for (const item of items) {
      const code = String(item?.providerPlanCode || "").trim();
      const rawProviderCost = item?.providerCost;
      const cost = Number(rawProviderCost);
      const sellingPrice = Number(item?.sellingPrice);
      const requestedId = String(item?.dataPlanId || "").trim();

      if (requestedId) {
        if (validatedDataPlanIds.has(requestedId)) {
          throw new AppError(
            "The same AbuPay product cannot be assigned to multiple provider plans in one bulk save.",
            400
          );
        }
        validatedDataPlanIds.add(requestedId);
      }

      if (!code) {
        throw new AppError("Every selected item must include a provider plan code.", 400);
      }

      if (validatedCodes.has(code)) {
        throw new AppError(`Provider plan ${code} was selected more than once.`, 400);
      }
      validatedCodes.add(code);

      if (
        rawProviderCost === undefined ||
        rawProviderCost === null ||
        (typeof rawProviderCost === "string" && rawProviderCost.trim() === "") ||
        !Number.isFinite(cost) ||
        cost < 0
      ) {
        throw new AppError(`Invalid verified provider cost for plan ${code}.`, 400);
      }

      const livePlan = liveCatalogue.get(code);
      if (!livePlan) {
        throw new AppError(`Provider plan ${code} is no longer available in the live catalogue.`, 400);
      }

      if (normalizedProviderKey === "bigisub" || normalizedProviderKey === "vtuagent") {
        if (livePlan.providerCost === null) {
          throw new AppError(`Live provider buying cost is missing for plan ${code}.`, 409);
        }
        if (Math.abs(cost - livePlan.providerCost) > 0.01) {
          throw new AppError(
            `Buying cost mismatch for ${code}. The current ${normalizedProviderKey} API cost is ${livePlan.providerCost}.`,
            409
          );
        }
      }

      let existingDataPlan: any = null;

      if (requestedId) {
        existingDataPlan = await DataPlan.findById(requestedId);

        if (!existingDataPlan) {
          throw new AppError(`AbuPay data plan ${requestedId} was not found.`, 404);
        }

        if (String(existingDataPlan.network || "").toLowerCase() !== normalizedNetwork) {
          throw new AppError(
            `Selected AbuPay plan ${existingDataPlan.name} does not belong to ${normalizedNetwork.toUpperCase()}.`,
            400
          );
        }

        if (String(existingDataPlan.dataType || "DATA").toUpperCase() !== normalizedDataType) {
          throw new AppError(
            `Selected AbuPay plan ${existingDataPlan.name} has a different data type.`,
            400
          );
        }
      } else {
        const existingProviderPlan = await ProviderPlan.findOne({
          provider: provider._id,
          network: normalizedNetwork,
          dataType: normalizedDataType,
          providerPlanCode: code,
        });

        if (existingProviderPlan) {
          existingDataPlan = await DataPlan.findOne({
            $or: [
              {
                provider: provider._id,
                providerPlan: existingProviderPlan._id,
              },
              {
                providerMappings: {
                  $elemMatch: {
                    provider: provider._id,
                    providerPlan: existingProviderPlan._id,
                  },
                },
              },
            ],
          });
        }
      }

      if (existingDataPlan) {
        const resolvedId = String(existingDataPlan._id);

        if (validatedResolvedDataPlanIds.has(resolvedId)) {
          throw new AppError(
            "Multiple provider plans resolve to the same AbuPay product. Select distinct products before saving.",
            400
          );
        }

        validatedResolvedDataPlanIds.add(resolvedId);
      }

      if (!existingDataPlan && (!Number.isFinite(sellingPrice) || sellingPrice <= 0)) {
        throw new AppError(`Enter a valid AbuPay selling price for ${livePlan.name}.`, 400);
      }
    }

    const session = await Provider.startSession();
    let results: any[] = [];

    try {
      const transactionResults = await session.withTransaction(async () => {
        const transactionResults: any[] = [];
        const transactionDataPlanIds = new Set<string>();

    for (const item of items) {
      const providerPlanCode = String(
        item?.providerPlanCode || ""
      ).trim();

      const rawProviderCost = item?.providerCost;
      let providerCost = Number(rawProviderCost);
      const sellingPrice = Number(item?.sellingPrice);

      if (!providerPlanCode) {
        throw new AppError(
          "Every selected item must include a provider plan code.",
          400
        );
      }

      if (
        rawProviderCost === undefined ||
        rawProviderCost === null ||
        (typeof rawProviderCost === "string" && rawProviderCost.trim() === "") ||
        !Number.isFinite(providerCost) ||
        providerCost < 0
      ) {
        throw new AppError(
          `Invalid verified provider cost for plan ${providerPlanCode}.`,
          400
        );
      }

      const livePlan = liveCatalogue.get(providerPlanCode);

      if (!livePlan) {
        throw new AppError(
          `Provider plan ${providerPlanCode} is no longer available in the live catalogue.`,
          400
        );
      }

      if (normalizedProviderKey === "bigisub" || normalizedProviderKey === "vtuagent") {
        if (livePlan.providerCost === null) {
          throw new AppError(
            `Live provider buying cost is missing for plan ${providerPlanCode}.`,
            409
          );
        }

        if (Math.abs(providerCost - livePlan.providerCost) > 0.01) {
          throw new AppError(
            `Buying cost mismatch for ${providerPlanCode}. The current ${normalizedProviderKey} API cost is ${livePlan.providerCost}.`,
            409
          );
        }
      }

      if (normalizedProviderKey === "bigisub" || normalizedProviderKey === "vtuagent") {
        // Persist the exact server-fetched cost, not a browser value that
        // merely passed the one-kobo comparison tolerance.
        providerCost = livePlan.providerCost as number;
      }

      let providerPlan = await ProviderPlan.findOneAndUpdate(
        {
          provider: provider._id,
          network: normalizedNetwork,
          dataType: normalizedDataType,
          providerPlanCode,
        },
        {
          $set: {
            name: livePlan.name,
            validity: livePlan.validity || undefined,
            providerCost,
            active: true,
            "metadata.catalogueSource": normalizedProviderKey,
            "metadata.catalogueAmount": livePlan.catalogueAmount,
            "metadata.catalogueCheckedAt": new Date(),
          },
        },
        {
          new: true,
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
          session,
        }
      );

      /*
       * If Admin supplied an existing AbuPay dataPlanId, this is a
       * provider switch/remap. The existing customer product is reused
       * and its selling price is preserved.
       *
       * If no dataPlanId was supplied, first check whether this exact
       * provider product is already linked. Only create a new AbuPay
       * product when neither case applies.
       */
      const requestedDataPlanId = String(
        item?.dataPlanId || ""
      ).trim();

      let dataPlan = null;

      if (requestedDataPlanId) {
        dataPlan = await DataPlan.findById(requestedDataPlanId).session(session);

        if (!dataPlan) {
          throw new AppError(
            `AbuPay data plan ${requestedDataPlanId} was not found.`,
            404
          );
        }

        if (
          String(dataPlan.network || "").toLowerCase() !==
          normalizedNetwork
        ) {
          throw new AppError(
            `Selected AbuPay plan ${dataPlan.name} does not belong to ${normalizedNetwork.toUpperCase()}.`,
            400
          );
        }

        if (
          String(dataPlan.dataType || "DATA").toUpperCase() !==
          normalizedDataType
        ) {
          throw new AppError(
            `Selected AbuPay plan ${dataPlan.name} has a different data type.`,
            400
          );
        }

        /*
         * Switch the internal provider mapping.
         * Existing customer selling price is ALWAYS preserved.
         * Provider cost/catalogue amount must NEVER determine amount.
         */
        upsertDataPlanProviderMapping(
          dataPlan,
          provider._id,
          providerPlan._id
        );

        await dataPlan.save({ session });
      } else {
        dataPlan = await DataPlan.findOne({
          $or: [
            {
              provider: provider._id,
              providerPlan: providerPlan._id,
            },
            {
              providerMappings: {
                $elemMatch: {
                  provider: provider._id,
                  providerPlan: providerPlan._id,
                },
              },
            },
          ],
        }).session(session);
      }

      let created = false;

      if (!dataPlan) {
        /*
         * This is a genuinely new AbuPay customer product.
         * Its selling price must be entered explicitly by Admin.
         */
        if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
          throw new AppError(
            `Enter a valid AbuPay selling price for ${livePlan.name}.`,
            400
          );
        }

        dataPlan = new DataPlan({
          provider: provider._id,
          providerPlan: providerPlan._id,
          providerMappings: [
            {
              provider: provider._id,
              providerPlan: providerPlan._id,
            },
          ],
          network: normalizedNetwork,
          dataType: normalizedDataType,
          name: livePlan.name,
          validity: livePlan.validity || undefined,
          amount: sellingPrice,
          active: false,
          sortOrder: 0,
        });


        await dataPlan.save({ session });
        created = true;
      }

      const sellingPriceUpdated = false;
      const resolvedDataPlanId = String(dataPlan._id);

      if (transactionDataPlanIds.has(resolvedDataPlanId)) {
        throw new AppError(
          "Multiple provider plans resolve to the same AbuPay product during the transaction. No changes were committed.",
          409
        );
      }

      transactionDataPlanIds.add(resolvedDataPlanId);

      transactionResults.push({
        id: String(dataPlan._id),
        providerPlanId: String(providerPlan._id),
        providerPlanCode,
        name: dataPlan.name,
        providerCost,
        sellingPrice: Number(dataPlan.amount),
        expectedProfit:
          Number(dataPlan.amount) - providerCost,
        created,
        sellingPricePreserved: !created && !sellingPriceUpdated,
        sellingPriceUpdated,
      });
    }

        return transactionResults;
      });

      if (!transactionResults) {
        throw new AppError("Bulk data-plan mapping transaction did not complete.", 500);
      }

      results = transactionResults;
    } finally {
      await session.endSession();
    }
    return res.status(200).json({
      success: true,
      message: `${results.length} plan(s) processed successfully.`,
      data: results,
    });
  } catch (error) {
    next(error);
  }
};


/**
 * Admin-only, read-only comparison of every enabled provider catalogue
 * across MTN, Airtel, Glo and 9mobile. This endpoint never writes mappings,
 * prices, provider settings, customer plans or transaction records.
 */
export const compareLiveDataCataloguesController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const data = await compareLiveDataCatalogues();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};
