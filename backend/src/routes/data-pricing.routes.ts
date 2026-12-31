import { Router } from "express";
import { protectAdmin } from "../middleware/auth.middleware";
import { adminOnly } from "../middleware/admin.middleware";
import { auditAdminActivity } from "../middleware/adminAudit.middleware";

import {
  listDataPricingPlans,
  updateDataPricingPlan,
  listDataPricingProviders,
  getDataProviderCatalogue,
  mapDataPricingPlan,
  bulkMapDataPricingPlans,
  compareLiveDataCataloguesController,
} from "../controllers/data-pricing.controller";

import {
  previewBigiSubCatalogueSyncController,
} from "../controllers/provider-catalogue-sync.controller";

const router = Router();
router.use(protectAdmin, adminOnly, auditAdminActivity);

router.get(
  "/plans",
  listDataPricingPlans
);

router.patch(
  "/plans/:id",
  updateDataPricingPlan
);

router.get(
  "/providers",
  listDataPricingProviders
);

router.get(
  "/providers/:providerKey/catalogue",
  getDataProviderCatalogue
);

// Read-only live catalogue comparison across enabled data providers.
router.get(
  "/catalogue-comparison",
  compareLiveDataCataloguesController
);

router.patch(
  "/plans/:id/mapping",
  mapDataPricingPlan
);

router.post(
  "/plans/bulk-mapping",
  bulkMapDataPricingPlans
);

// Read-only BigiSub catalogue sync preview
router.post(
  "/providers/bigisub/sync-preview",
  previewBigiSubCatalogueSyncController
);

export default router;
