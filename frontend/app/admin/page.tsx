"use client";

import { FormEvent, useEffect, useState } from "react";
import { formatMoney as formatNaira } from "@/lib/format-money";

interface User {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role?: string;
}

interface DataPricingProviderMapping {
  provider: { key?: string; displayName?: string } | null;
  providerPlan: { id: string; name: string; code: string; active: boolean } | null;
  providerCost: number | null;
  expectedProfit: number | null;
  costStatus: string;
}

interface DataPricingPlan {
  id: string;
  network: string;
  dataType: string;
  name: string;
  validity: string;
  provider: { key?: string; displayName?: string } | null;
  providerPlan: { id: string; name: string; code: string; active: boolean } | null;
  providerCost: number | null;
  sellingPrice: number;
  expectedProfit: number | null;
  active: boolean;
  costStatus: string;
  providerMappings?: DataPricingProviderMapping[];
}
interface DataPricingProvider {
  key: string;
  displayName: string;
}

interface AdminProvider {
  key: string;
  displayName: string;
  active: boolean;
  sortOrder: number;
  supportsAirtime: boolean;
  supportsData: boolean;
  activeForAirtime: boolean;
  activeForData: boolean;
}
type AirtimeNetwork = "mtn" | "airtel" | "glo" | "9mobile";

interface AdminAirtimePricingProvider {
  key: string;
  displayName: string;
  active: boolean;
  supportsAirtime: boolean;
  discountRates: Record<AirtimeNetwork, number | null>;
  configured: boolean;
}

type AirtimePricingDraft = Record<AirtimeNetwork, string>;

interface ProviderWalletBalance {
  key: string;
  displayName: string;
  active: boolean;
  available: boolean;
  balance: number | null;
  isTest: boolean;
  message?: string;
}

interface ProviderWalletFunds {
  providers: ProviderWalletBalance[];
  complete: boolean;
  productionTotal: number | null;
}

interface ProviderCataloguePlan {
  name: string;
  code: string;
  catalogueAmount: number | null;
  providerCost: number | null;
  validity: string;
}

interface FinancialData {
  customerWalletFunds: {
    total: number;
    testAccountsExcluded: boolean;
  };
  revenue: { total: number; transactions: number };
  expenses: { total: number; transactions: number };
  grossProfit: number | null;
  financialResult: number | null;
  recordedFinancialResult: number;
  reconciliationComplete?: boolean;
  profitStatus?: "COMPLETE" | "RECORDED_COSTS_COMPLETE" | "PROVISIONAL";
  providerCostsComplete?: boolean;
  airtime: {
    revenue: number;
    transactions: number;
    missingSalesTransactions: number;
    providerCost: number;
    knownCostTransactions: number;
    unknownCostTransactions: number;
    recordedGrossProfit: number;
    grossProfit: number | null;
    providerCostsComplete: boolean;
    reconciliationComplete: boolean;
  };
  data: {
    revenue: number;
    transactions: number;
    providerCost: number;
    knownCostTransactions: number;
    unknownCostTransactions: number;
    recordedGrossProfit: number;
    grossProfit: number | null;
    providerCostsComplete: boolean;
    reconciliationComplete: boolean;
  };
  providerCosts: { total: number; transactions: number };
  paystackFees: { total: number; transactions: number };
}

type AnnouncementType = "INFO" | "SUCCESS" | "WARNING" | "URGENT";

interface Announcement {
  _id: string;
  title: string;
  message: string;
  type: AnnouncementType;
  isActive: boolean;
  startDate?: string | null;
  endDate?: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy?: { name?: string; email?: string; role?: string } | null;
}

interface AdminTransaction {
  _id: string;
  user?: {
    _id?: string;
    id?: string;
    name?: string;
    email?: string;
    phone?: string | null;
  } | string | null;
  type: string;
  category: string;
  amount: number;
  status: string;
  reference: string;
  gatewayReference?: string | null;
  description?: string | null;
  createdAt: string;
  gateway?: string;
  metadata?: {
    purchaseStatus?: string;
    providerResponse?: { success?: boolean };
    refundProcessed?: boolean;
    isTest?: boolean;
  };
}

interface AdminTransactionsResponse {
  success?: boolean;
  transactions?: AdminTransaction[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  message?: string;
}


interface AdminLedgerEntry {
  _id: string;
  type: string;
  category: string;
  amount: number;
  reference?: string | null;
  description?: string | null;
  provider?: string | null;
  service?: string | null;
  createdAt: string;
  user?: {
    name?: string;
    email?: string;
    phone?: string;
  } | string | null;
  transaction?: {
    _id?: string;
    category?: string;
    status?: string;
    reference?: string;
    createdAt?: string;
  } | string | null;
}

interface AdminLedgerResponse {
  success?: boolean;
  entries?: AdminLedgerEntry[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  message?: string;
}
interface AdminCustomer {
  _id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  isVerified: boolean;
  referralCode?: string | null;
  referralCount: number;
  createdAt: string;
  updatedAt: string;
  wallet: {
    balance: number;
    exists: boolean;
  };
}

interface AdminCustomersResponse {
  success?: boolean;
  customers?: AdminCustomer[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  message?: string;
}
const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

const formatMoney = (amount: number) =>
  formatNaira(amount, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDate = (date?: string | null) => {
  if (!date) return "No date";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "Invalid date";

  return parsed.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const formatDateTime = (date?: string | null) => {
  if (!date) return "No date";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "Invalid date";

  return parsed.toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const normalizeFinancialData = (
  data: Partial<FinancialData> | null | undefined
): FinancialData | null => {
  if (!data) return null;

  return {
    customerWalletFunds: {
      total: Number(data.customerWalletFunds?.total ?? 0),
      testAccountsExcluded:
        data.customerWalletFunds?.testAccountsExcluded === true,
    },
    revenue: {
      total: Number(data.revenue?.total ?? 0),
      transactions: Number(data.revenue?.transactions ?? 0),
    },
    expenses: {
      total: Number(data.expenses?.total ?? 0),
      transactions: Number(data.expenses?.transactions ?? 0),
    },
    grossProfit:
      typeof data.grossProfit === "number" ? data.grossProfit : null,
    financialResult:
      typeof data.financialResult === "number" ? data.financialResult : null,
    recordedFinancialResult: Number(
      data.recordedFinancialResult ?? data.financialResult ?? 0
    ),
    reconciliationComplete: data.reconciliationComplete === true,
    profitStatus:
      data.profitStatus === "COMPLETE" ||
      data.profitStatus === "RECORDED_COSTS_COMPLETE"
        ? "RECORDED_COSTS_COMPLETE"
        : "PROVISIONAL",
    providerCostsComplete: data.providerCostsComplete === true,
    airtime: {
      revenue: Number(data.airtime?.revenue ?? 0),
      transactions: Number(data.airtime?.transactions ?? 0),
      missingSalesTransactions: Number(data.airtime?.missingSalesTransactions ?? 0),
      providerCost: Number(data.airtime?.providerCost ?? 0),
      knownCostTransactions: Number(
        data.airtime?.knownCostTransactions ?? 0
      ),
      unknownCostTransactions: Number(
        data.airtime?.unknownCostTransactions ?? 0
      ),
      recordedGrossProfit: Number(
        data.airtime?.recordedGrossProfit ?? 0
      ),
      grossProfit:
        typeof data.airtime?.grossProfit === "number"
          ? data.airtime.grossProfit
          : null,
      providerCostsComplete:
        data.airtime?.providerCostsComplete === true,
      reconciliationComplete:
        data.airtime?.reconciliationComplete === true,
    },
    data: {
      revenue: Number(data.data?.revenue ?? 0),
      transactions: Number(data.data?.transactions ?? 0),
      providerCost: Number(data.data?.providerCost ?? 0),
      knownCostTransactions: Number(
        data.data?.knownCostTransactions ?? 0
      ),
      unknownCostTransactions: Number(
        data.data?.unknownCostTransactions ?? 0
      ),
      recordedGrossProfit: Number(
        data.data?.recordedGrossProfit ?? 0
      ),
      grossProfit:
        typeof data.data?.grossProfit === "number"
          ? data.data.grossProfit
          : null,
      providerCostsComplete:
        data.data?.providerCostsComplete === true,
      reconciliationComplete:
        data.data?.reconciliationComplete === true,
    },
    providerCosts: {
      total: Number(data.providerCosts?.total ?? 0),
      transactions: Number(data.providerCosts?.transactions ?? 0),
    },
    paystackFees: {
      total: Number(data.paystackFees?.total ?? 0),
      transactions: Number(data.paystackFees?.transactions ?? 0),
    },
  };
};

const statusClass = (status: string) => {
  const value = status.toUpperCase();

  if (["SUCCESS", "SUCCESSFUL", "COMPLETED"].includes(value)) {
    return "bg-emerald-100 text-emerald-700";
  }

  if (["PENDING", "PROCESSING"].includes(value)) {
    return "bg-amber-100 text-amber-700";
  }

  if (["FAILED", "CANCELLED", "REVERSED"].includes(value)) {
    return "bg-red-100 text-red-700";
  }

  return "bg-slate-100 text-slate-700";
};

export default function Home() {
  const [activeSection, setActiveSection] = useState("admin-financial-overview");
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [financialData, setFinancialData] = useState<FinancialData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [error, setError] = useState("");

  // Password management
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changePasswordLoading, setChangePasswordLoading] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  // Data plan pricing
  const [pricingPlans, setPricingPlans] = useState<DataPricingPlan[]>([]);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingError, setPricingError] = useState("");
  const [pricingMessage, setPricingMessage] = useState("");
  const [pricingDrafts, setPricingDrafts] = useState<
    Record<string, { sellingPrice: string; providerCost: string }>
  >({});
  const [providerCostDrafts, setProviderCostDrafts] = useState<
    Record<string, Record<string, string>>
  >({});
  const [pricingSaving, setPricingSaving] = useState<string | null>(null);

  // Providers & Integrations
  const [adminProviders, setAdminProviders] = useState<AdminProvider[]>([]);
  const [providerWalletFunds, setProviderWalletFunds] =
    useState<ProviderWalletFunds | null>(null);
  const [adminProvidersLoading, setAdminProvidersLoading] = useState(false);
  const [adminProvidersSaving, setAdminProvidersSaving] = useState<string | null>(null);
  const [adminProvidersError, setAdminProvidersError] = useState("");
  const [adminProvidersMessage, setAdminProvidersMessage] = useState("");
// Airtime provider discount configuration
const [airtimePricingProviders, setAirtimePricingProviders] =
  useState<AdminAirtimePricingProvider[]>([]);
const [airtimePricingDrafts, setAirtimePricingDrafts] =
  useState<Record<string, AirtimePricingDraft>>({});
const [airtimePricingLoading, setAirtimePricingLoading] = useState(false);
const [airtimePricingSaving, setAirtimePricingSaving] = useState<string | null>(null);
const [airtimePricingError, setAirtimePricingError] = useState("");
const [airtimePricingMessage, setAirtimePricingMessage] = useState("");

  // Provider mapping
  const [pricingProviders, setPricingProviders] = useState<DataPricingProvider[]>([]);
  const [mappingProviderDrafts, setMappingProviderDrafts] = useState<Record<string, string>>({});
  const [mappingCatalogues, setMappingCatalogues] = useState<Record<string, ProviderCataloguePlan[]>>({});
  const [mappingSelectedCodes, setMappingSelectedCodes] = useState<Record<string, string>>({});
  const [mappingCosts, setMappingCosts] = useState<Record<string, string>>({});
  const [mappingCostConfirmed, setMappingCostConfirmed] = useState<Record<string, boolean>>({});
  const [mappingLoading, setMappingLoading] = useState<string | null>(null);
  const [mappingSaving, setMappingSaving] = useState<string | null>(null);
  const [mappingError, setMappingError] = useState("");
  const [mappingMessage, setMappingMessage] = useState("");

  // Bulk provider catalogue mapping
  const [bulkProvider, setBulkProvider] = useState("");
  const [bulkNetwork, setBulkNetwork] = useState("mtn");
  const [bulkCatalogue, setBulkCatalogue] = useState<ProviderCataloguePlan[]>([]);
  const [bulkSelectedCodes, setBulkSelectedCodes] = useState<Record<string, boolean>>({});
  const [bulkCosts, setBulkCosts] = useState<Record<string, string>>({});
  const [bulkSellingPrices, setBulkSellingPrices] = useState<Record<string, string>>({});
  const [bulkDataPlanIds, setBulkDataPlanIds] = useState<Record<string, string>>({});
  const [bulkCostConfirmed, setBulkCostConfirmed] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const [bulkMessage, setBulkMessage] = useState("");

  // Announcements
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [announcementsLoading, setAnnouncementsLoading] = useState(false);
  const [announcementError, setAnnouncementError] = useState("");
  const [showAnnouncementForm, setShowAnnouncementForm] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [announcementType, setAnnouncementType] = useState<AnnouncementType>("INFO");
  const [announcementActive, setAnnouncementActive] = useState(true);
  const [announcementStartDate, setAnnouncementStartDate] = useState("");
  const [announcementEndDate, setAnnouncementEndDate] = useState("");
  const [announcementSaving, setAnnouncementSaving] = useState(false);

  // Customers & Wallets
  const [adminCustomers, setAdminCustomers] = useState<AdminCustomer[]>([]);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [customersError, setCustomersError] = useState("");
  const [customersPage, setCustomersPage] = useState(1);
  const [customersTotal, setCustomersTotal] = useState(0);
  const [customersTotalPages, setCustomersTotalPages] = useState(1);
  const [customerSearch, setCustomerSearch] = useState("");
  // Admin transactions
  const [adminTransactions, setAdminTransactions] = useState<AdminTransaction[]>([]);
  const [transactionsLoading, setTransactionsLoading] = useState(false);
  const [transactionsError, setTransactionsError] = useState("");
  const [transactionsPage, setTransactionsPage] = useState(1);
  const [transactionsTotal, setTransactionsTotal] = useState(0);
  const [transactionsTotalPages, setTransactionsTotalPages] = useState(1);
  const [transactionSearch, setTransactionSearch] = useState("");
  const [transactionStatus, setTransactionStatus] = useState("");
  const [transactionCategory, setTransactionCategory] = useState("");
  const [transactionType, setTransactionType] = useState("");
  const [transactionFrom, setTransactionFrom] = useState("");
  const [transactionTo, setTransactionTo] = useState("");

  // Phase 3: Reports and Analytics
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");
  const [reportFinancialData, setReportFinancialData] = useState<FinancialData | null>(null);
  const [reportTransactions, setReportTransactions] = useState<AdminTransaction[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState("");
  const [refundingTransactionId, setRefundingTransactionId] = useState("");

  // Financial Ledger
  const [ledgerEntries, setLedgerEntries] = useState<AdminLedgerEntry[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState("");
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerTotal, setLedgerTotal] = useState(0);
  const [ledgerTotalPages, setLedgerTotalPages] = useState(1);
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [ledgerType, setLedgerType] = useState("");
  const [ledgerCategory, setLedgerCategory] = useState("");
  const [ledgerFrom, setLedgerFrom] = useState("");
  const [ledgerTo, setLedgerTo] = useState("");

  // Load provider wallet balances for financial control.
  const loadProviderWalletFunds = async () => {
    try {
      const response = await fetch(`${API_URL}/admin/providers/balances`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to load provider wallet balances."
        );
      }

      setProviderWalletFunds({
        providers: Array.isArray(result.data?.providers)
          ? result.data.providers
          : [],
        complete: result.data?.complete === true,
        productionTotal:
          result.data?.complete === true &&
          result.data?.productionTotal !== null &&
          result.data?.productionTotal !== undefined &&
          Number.isFinite(Number(result.data.productionTotal))
            ? Number(result.data.productionTotal)
            : null,
      });
    } catch (err) {
      console.error("Provider wallet balances error:", err);
      setProviderWalletFunds(null);
    }
  };

  // Load providers and current Airtime/Data routing selections.
  const loadAdminProviders = async () => {
    try {
      setAdminProvidersLoading(true);
      setAdminProvidersError("");

      const response = await fetch(`${API_URL}/admin/providers`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load providers.");
      }

      setAdminProviders(
        Array.isArray(result.data) ? result.data : []
      );
    } catch (err) {
      console.error("Admin providers error:", err);
      setAdminProvidersError(
        err instanceof Error ? err.message : "Unable to load providers."
      );
    } finally {
      setAdminProvidersLoading(false);
    }
  };

// Load saved Airtime discounts for every configured provider.
const loadAdminAirtimePricing = async () => {
  try {
    setAirtimePricingLoading(true);
    setAirtimePricingError("");

    const response = await fetch(`${API_URL}/admin/airtime-pricing`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Unable to load Airtime pricing.");
    }

    const providers: AdminAirtimePricingProvider[] =
      Array.isArray(result.data) ? result.data : [];

    const drafts: Record<string, AirtimePricingDraft> = {};

    providers.forEach((provider) => {
      drafts[provider.key] = {
        mtn: provider.discountRates?.mtn == null
          ? ""
          : String(provider.discountRates.mtn),
        airtel: provider.discountRates?.airtel == null
          ? ""
          : String(provider.discountRates.airtel),
        glo: provider.discountRates?.glo == null
          ? ""
          : String(provider.discountRates.glo),
        "9mobile": provider.discountRates?.["9mobile"] == null
          ? ""
          : String(provider.discountRates["9mobile"]),
      };
    });

    setAirtimePricingProviders(providers);
    setAirtimePricingDrafts(drafts);
  } catch (err) {
    console.error("Airtime pricing load error:", err);
    setAirtimePricingError(
      err instanceof Error ? err.message : "Unable to load Airtime pricing."
    );
  } finally {
    setAirtimePricingLoading(false);
  }
};

// Save discount settings independently for the selected provider.
const saveAdminAirtimePricing = async (providerKey: string) => {
  try {
    const draft = airtimePricingDrafts[providerKey];

    if (!draft) {
      throw new Error("No Airtime pricing values are available to save.");
    }

    const networks: AirtimeNetwork[] = [
      "mtn",
      "airtel",
      "glo",
      "9mobile",
    ];

    const discountRates: Record<string, number | null> = {};

    for (const network of networks) {
      const rawValue = draft[network].trim();

      if (rawValue === "") {
        discountRates[network] = null;
        continue;
      }

      const value = Number(rawValue);

      if (!Number.isFinite(value) || value < 0 || value > 100) {
        throw new Error(
          `${network.toUpperCase()} discount must be between 0 and 100.`
        );
      }

      discountRates[network] = value;
    }

    setAirtimePricingSaving(providerKey);
    setAirtimePricingError("");
    setAirtimePricingMessage("");

    const response = await fetch(
      `${API_URL}/admin/airtime-pricing/${encodeURIComponent(providerKey)}`,
      {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ discountRates }),
      }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Unable to save Airtime pricing.");
    }

    setAirtimePricingMessage(
      `${providerKey} Airtime discount settings saved successfully.`
    );

    await loadAdminAirtimePricing();
  } catch (err) {
    console.error("Airtime pricing save error:", err);
    setAirtimePricingError(
      err instanceof Error ? err.message : "Unable to save Airtime pricing."
    );
  } finally {
    setAirtimePricingSaving(null);
  }
};
  // Change the active provider route for Airtime or Data.
  const setActiveAdminProvider = async (
    providerKey: string,
    service: "airtime" | "data"
  ) => {
    try {
      setAdminProvidersSaving(`${providerKey}:${service}`);
      setAdminProvidersError("");
      setAdminProvidersMessage("");

      const response = await fetch(
        `${API_URL}/admin/providers/${encodeURIComponent(providerKey)}/${service}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || `Unable to change ${service} provider.`
        );
      }

      setAdminProvidersMessage(
        result.message || `Active ${service} provider updated.`
      );

      await loadAdminProviders();
    } catch (err) {
      console.error("Provider route update error:", err);
      setAdminProvidersError(
        err instanceof Error
          ? err.message
          : "Unable to update provider route."
      );
    } finally {
      setAdminProvidersSaving(null);
    }
  };

  // Load registered customers and their wallet balances.
  const loadAdminCustomers = async (
    requestedPage = 1,
    searchOverride?: string
  ) => {
    try {
      setCustomersLoading(true);
      setCustomersError("");

      const search = searchOverride ?? customerSearch;

      const params = new URLSearchParams({
        page: String(requestedPage),
        limit: "20",
      });

      if (search.trim()) {
        params.set("search", search.trim());
      }

      const response = await fetch(
        `${API_URL}/admin/customers?${params.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result: AdminCustomersResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to load customers."
        );
      }

      setAdminCustomers(
        Array.isArray(result.customers) ? result.customers : []
      );
      setCustomersTotal(Number(result.total ?? 0));
      setCustomersPage(Number(result.page ?? requestedPage));
      setCustomersTotalPages(
        Math.max(1, Number(result.totalPages ?? 1))
      );
    } catch (err) {
      console.error("Admin customers error:", err);
      setCustomersError(
        err instanceof Error
          ? err.message
          : "Unable to load customers."
      );
    } finally {
      setCustomersLoading(false);
    }
  };
  // Load all customer transactions through the admin-only endpoint.
  const loadAdminTransactions = async (
    requestedPage = 1,
    overrides?: {
      search?: string;
      status?: string;
      category?: string;
      type?: string;
      from?: string;
      to?: string;
    }
  ) => {
    try {
      setTransactionsLoading(true);
      setTransactionsError("");

      const filters = {
        search: overrides?.search ?? transactionSearch,
        status: overrides?.status ?? transactionStatus,
        category: overrides?.category ?? transactionCategory,
        type: overrides?.type ?? transactionType,
        from: overrides?.from ?? transactionFrom,
        to: overrides?.to ?? transactionTo,
      };

      const params = new URLSearchParams({
        page: String(requestedPage),
        limit: "20",
      });

      if (filters.search.trim()) params.set("search", filters.search.trim());
      if (filters.status) params.set("status", filters.status);
      if (filters.category) params.set("category", filters.category);
      if (filters.type) params.set("type", filters.type);
      if (filters.from) params.set("from", filters.from);
      if (filters.to) params.set("to", filters.to);

      const response = await fetch(
        `${API_URL}/admin/transactions?${params.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result: AdminTransactionsResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load transactions.");
      }

      setAdminTransactions(
        Array.isArray(result.transactions) ? result.transactions : []
      );
      setTransactionsTotal(Number(result.total ?? 0));
      setTransactionsPage(Number(result.page ?? requestedPage));
      setTransactionsTotalPages(
        Math.max(1, Number(result.totalPages ?? 1))
      );
    } catch (err) {
      console.error("Admin transactions error:", err);
      setTransactionsError(
        err instanceof Error ? err.message : "Unable to load transactions."
      );
    } finally {
      setTransactionsLoading(false);
    }
  };

  const canAdminRefund = (transaction: AdminTransaction) => {
    const metadata = transaction.metadata;

    return (
      transaction.type === "DEBIT" &&
      transaction.status === "FAILED" &&
      ["AIRTIME", "DATA"].includes(transaction.category) &&
      metadata?.providerResponse?.success === false &&
      metadata?.refundProcessed === false
    );
  };

  const handleAdminRefund = async (transaction: AdminTransaction) => {
    if (!canAdminRefund(transaction)) return;

    const confirmed = window.confirm(
      `Confirm refund of ${formatMoney(Number(transaction.amount))} to this customer's wallet? This action cannot be reversed.`
    );

    if (!confirmed) return;

    setRefundingTransactionId(transaction._id);

    try {
      const response = await fetch(
        `${API_URL}/admin/transactions/${encodeURIComponent(transaction._id)}/refund`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Refund could not be processed.");
      }

      window.alert(
        `Refund processed successfully. Amount: ${formatMoney(Number(result.amount ?? transaction.amount))}`
      );

      await Promise.all([
        loadAdminTransactions(transactionsPage),
        loadFinancialData(),
        loadFinancialEntries(ledgerPage),
      ]);
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Refund failed."
      );
    } finally {
      setRefundingTransactionId("");
    }
  };

  // Phase 3: Load date-filtered financial reports and all transaction pages
  const loadReports = async () => {
    setReportsLoading(true);
    setReportsError("");

    try {
      const dateParams = new URLSearchParams();

      if (reportFrom) dateParams.set("from", reportFrom);
      if (reportTo) dateParams.set("to", reportTo);

      const financialUrl =
        `${API_URL}/financial-ledger/summary` +
        (dateParams.toString() ? `?${dateParams.toString()}` : "");

      const financialResponse = await fetch(financialUrl, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const financialResult = await financialResponse.json();

      if (!financialResponse.ok || !financialResult.success) {
        throw new Error(
          financialResult.message || "Unable to load financial report."
        );
      }

      setReportFinancialData(normalizeFinancialData(financialResult.data));

      const allTransactions: AdminTransaction[] = [];
      let pageNumber = 1;
      let totalPages = 1;

      do {
        const params = new URLSearchParams({
          page: String(pageNumber),
          limit: "100",
        });

        if (reportFrom) params.set("from", reportFrom);
        if (reportTo) params.set("to", reportTo);

        const response = await fetch(
          `${API_URL}/admin/transactions?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        const result: AdminTransactionsResponse = await response.json();

        if (!response.ok || !result.transactions) {
          throw new Error(
            result.message || "Unable to load transaction analytics."
          );
        }

        allTransactions.push(...result.transactions);
        totalPages = Math.max(1, Number(result.totalPages || 1));
        pageNumber += 1;
      } while (pageNumber <= totalPages);

      setReportTransactions(allTransactions);
    } catch (err) {
      console.error("Reports loading error:", err);
      setReportsError(
        err instanceof Error ? err.message : "Unable to load reports."
      );
    } finally {
      setReportsLoading(false);
    }
  };
  // Phase 3: Exclude test records and historical Airtime test purchases
  const reportTransactionsForAnalytics = reportTransactions.filter(
    (transaction) =>
      transaction.category !== "AIRTIME" &&
      transaction.metadata?.isTest !== true
  );

  const reportStats = reportTransactionsForAnalytics.reduce(
    (stats, transaction) => {
      const status = String(transaction.status || "").toUpperCase();
      const isRefunded =
        status === "REFUNDED" ||
        transaction.category === "REFUND" ||
        transaction.metadata?.refundProcessed === true;

      if (isRefunded) {
        stats.refunded += 1;
      } else if (status === "SUCCESS") {
        stats.successful += 1;
      } else if (status === "PENDING" || status === "PROCESSING") {
        stats.pending += 1;
      } else if (status === "FAILED") {
        stats.failed += 1;
      }

      return stats;
    },
    { successful: 0, failed: 0, pending: 0, refunded: 0 }
  );

  const exportReportsCsv = () => {
    const financial = reportFinancialData;

    if (!financial) {
      setReportsError("Load the report before exporting.");
      return;
    }

    const csvCell = (value: unknown) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const rows: unknown[][] = [
      ["AbuPay Reports & Analytics"],
      ["Period", reportFrom || "All available dates", reportTo || "Present"],
      [],
      ["Financial Summary", "Amount (NGN)"],
      ["Airtime Revenue", financial.airtime.revenue],
      ["Data Revenue", financial.data.revenue],
      ["Total Revenue", financial.revenue.total],
      ["Provider Costs", financial.providerCosts.total],
      ["Paystack Fees", financial.paystackFees.total],
      ["Total Expenses", financial.expenses.total],
      ["Recorded Financial Result", financial.recordedFinancialResult],
      [
        "Confirmed Gross Profit",
        financial.grossProfit === null
          ? "Not fully verified"
          : financial.grossProfit,
      ],
      [],
      ["Transaction Status", "Count"],
      ["Successful", reportStats.successful],
      ["Failed", reportStats.failed],
      ["Pending / Processing", reportStats.pending],
      ["Refunded", reportStats.refunded],
      [],
      [
        "Date",
        "Reference",
        "Category",
        "Type",
        "Status",
        "Amount (NGN)",
        "Gateway",
      ],
    ];

    reportTransactionsForAnalytics.forEach((transaction) => {
      rows.push([
        transaction.createdAt,
        transaction.reference,
        transaction.category,
        transaction.type,
        transaction.status,
        transaction.amount,
        transaction.gateway || "",
      ]);
    });

    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `abupay-report-${reportFrom || "all"}-${reportTo || "present"}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };
  // Financial data
  const loadFinancialData = async () => {
    try {
      const response = await fetch(`${API_URL}/financial-ledger/summary`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load financial data.");
      }

      setFinancialData(normalizeFinancialData(result.data));
      setError("");
    } catch (err) {
      console.error("Financial dashboard error:", err);
      setError(err instanceof Error ? err.message : "Unable to load financial data.");
    }
  };

  // Load actual financial ledger entries. Read-only endpoint.
  const loadFinancialEntries = async (
    requestedPage = 1,
    overrides?: {
      search?: string;
      type?: string;
      category?: string;
      from?: string;
      to?: string;
    }
  ) => {
    try {
      setLedgerLoading(true);
      setLedgerError("");

      const filters = {
        search: overrides?.search ?? ledgerSearch,
        type: overrides?.type ?? ledgerType,
        category: overrides?.category ?? ledgerCategory,
        from: overrides?.from ?? ledgerFrom,
        to: overrides?.to ?? ledgerTo,
      };

      const params = new URLSearchParams({
        page: String(requestedPage),
        limit: "20",
      });

      if (filters.search.trim()) params.set("search", filters.search.trim());
      if (filters.type) params.set("type", filters.type);
      if (filters.category) params.set("category", filters.category);
      if (filters.from) params.set("from", filters.from);
      if (filters.to) params.set("to", filters.to);

      const response = await fetch(
        `${API_URL}/financial-ledger/entries?${params.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result: AdminLedgerResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load financial ledger.");
      }

      setLedgerEntries(Array.isArray(result.entries) ? result.entries : []);
      setLedgerTotal(Number(result.total ?? 0));
      setLedgerPage(Number(result.page ?? requestedPage));
      setLedgerTotalPages(Math.max(1, Number(result.totalPages ?? 1)));
    } catch (err) {
      console.error("Financial ledger error:", err);
      setLedgerError(
        err instanceof Error ? err.message : "Unable to load financial ledger."
      );
    } finally {
      setLedgerLoading(false);
    }
  };
  // Provider list and mapping drafts
  const loadMappingProviders = async (plans: DataPricingPlan[]) => {
    try {
      const response = await fetch(`${API_URL}/data-pricing/providers`, {
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not load providers.");
      }

      const providers: DataPricingProvider[] = Array.isArray(result.data)
        ? result.data
        : [];

      setPricingProviders(providers);

      setMappingProviderDrafts((previous) => {
        const next = { ...previous };
        for (const plan of plans) {
          if (next[plan.id] === undefined || next[plan.id] === "") {
            next[plan.id] =
              providers.find((p) => p.key === plan.provider?.key)?.key ||
              providers[0]?.key ||
              "";
          }
        }
        return next;
      });

      setMappingCosts((previous) => {
        const next = { ...previous };
        for (const plan of plans) {
          if (next[plan.id] === undefined) {
            next[plan.id] =
              plan.providerCost == null ? "" : String(plan.providerCost);
          }
        }
        return next;
      });

      setMappingSelectedCodes((previous) => {
        const next = { ...previous };
        for (const plan of plans) {
          if (next[plan.id] === undefined && plan.providerPlan?.code) {
            next[plan.id] = plan.providerPlan.code;
          }
        }
        return next;
      });
    } catch (err) {
      setMappingError(err instanceof Error ? err.message : "Could not load providers.");
    }
  };

  // Load the selected provider's live catalogue
  const loadProviderCatalogue = async (plan: DataPricingPlan) => {
    const providerKey = mappingProviderDrafts[plan.id];

    if (!providerKey) {
      setMappingError("Select a provider first.");
      return;
    }

    setMappingLoading(plan.id);
    setMappingError("");
    setMappingMessage("");

    try {
      const response = await fetch(
        `${API_URL}/data-pricing/providers/${encodeURIComponent(providerKey)}/catalogue?network=${encodeURIComponent(plan.network)}`,
        { credentials: "include", cache: "no-store" }
      );
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not load provider catalogue.");
      }

      const catalogue: ProviderCataloguePlan[] = Array.isArray(result.data?.plans)
        ? result.data.plans
        : [];

      setMappingCatalogues((previous) => ({
        ...previous,
        [plan.id]: catalogue,
      }));

      const currentCode =
        plan.provider?.key === providerKey ? plan.providerPlan?.code : "";

      setMappingSelectedCodes((previous) => ({
        ...previous,
        [plan.id]:
          currentCode && catalogue.some((item) => item.code === currentCode)
            ? currentCode
            : "",
      }));

      setMappingMessage(
        catalogue.length
          ? `Loaded ${catalogue.length} catalogue plan(s).`
          : "The provider returned no plans for this network."
      );
    } catch (err) {
      setMappingError(err instanceof Error ? err.message : "Could not load catalogue.");
    } finally {
      setMappingLoading(null);
    }
  };

  // Save mapping; do not change the customer selling price.
  const saveProviderMapping = async (plan: DataPricingPlan) => {
    const providerKey = mappingProviderDrafts[plan.id];
    const providerPlanCode = mappingSelectedCodes[plan.id];
    const rawCost = mappingCosts[plan.id];
    const providerCost = Number(rawCost);

    if (!providerKey || !providerPlanCode) {
      setMappingError("Select a provider and a catalogue plan.");
      return;
    }

    if (
      rawCost === undefined ||
      rawCost.trim() === "" ||
      !Number.isFinite(providerCost) ||
      providerCost < 0
    ) {
      setMappingError("Enter a valid provider buying cost.");
      return;
    }

    if (mappingCostConfirmed[plan.id] !== true) {
      setMappingError("Confirm that you have verified the actual buying cost.");
      return;
    }

    setMappingSaving(plan.id);
    setMappingError("");
    setMappingMessage("");

    try {
      const response = await fetch(
        `${API_URL}/data-pricing/plans/${encodeURIComponent(plan.id)}/mapping`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            providerKey,
            providerPlanCode,
            providerCost,
            costConfirmed: true,
          }),
        }
      );
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not save provider mapping.");
      }

      setMappingCostConfirmed((previous) => ({
        ...previous,
        [plan.id]: false,
      }));

      setMappingMessage(
        "Provider mapping saved. The customer selling price was not changed."
      );

      await loadDataPricing();
    } catch (err) {
      setMappingError(err instanceof Error ? err.message : "Could not save mapping.");
    } finally {
      setMappingSaving(null);
    }
  };

  // Load a live provider catalogue for bulk mapping/import.
  const loadBulkProviderCatalogue = async () => {
    if (!bulkProvider) {
      setBulkError("Select a provider first.");
      return;
    }

    if (!bulkNetwork) {
      setBulkError("Select a network first.");
      return;
    }

    setBulkLoading(true);
    setBulkError("");
    setBulkMessage("");
    setBulkCatalogue([]);
    setBulkSelectedCodes({});
    setBulkCosts({});
    setBulkSellingPrices({});
    setBulkDataPlanIds({});
    setBulkCostConfirmed(false);

    try {
      const response = await fetch(
        `${API_URL}/data-pricing/providers/${encodeURIComponent(bulkProvider)}/catalogue?network=${encodeURIComponent(bulkNetwork)}`,
        { credentials: "include", cache: "no-store" }
      );
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not load provider catalogue.");
      }

      const catalogue: ProviderCataloguePlan[] = Array.isArray(result.data?.plans)
        ? result.data.plans
        : [];

      setBulkCatalogue(catalogue);
      // Prefill buying costs from the provider's verified live cost.
      setBulkCosts(
        Object.fromEntries(
          catalogue
            .filter(
              (item) =>
                item.providerCost != null &&
                Number.isFinite(Number(item.providerCost)) &&
                Number(item.providerCost) > 0
            )
            .map((item) => [item.code, String(item.providerCost)])
        )
      );

      setBulkMessage(
        catalogue.length
          ? `Loaded ${catalogue.length} live catalogue plan(s). Select the plans you want to add or map.`
          : "The provider returned no plans for this network."
      );
    } catch (err) {
      setBulkError(
        err instanceof Error ? err.message : "Could not load bulk catalogue."
      );
    } finally {
      setBulkLoading(false);
    }
  };

  // Save all selected catalogue plans in one bulk request.
  const saveBulkProviderMappings = async () => {
    const selectedPlans = bulkCatalogue.filter(
      (item) => bulkSelectedCodes[item.code] === true
    );

    if (!bulkProvider || !bulkNetwork) {
      setBulkError("Select a provider and network.");
      return;
    }

    if (selectedPlans.length === 0) {
      setBulkError("Select at least one catalogue plan.");
      return;
    }

    const items = [];

    for (const item of selectedPlans) {
      const rawCost = bulkCosts[item.code];
      const rawSellingPrice = bulkSellingPrices[item.code];
      const dataPlanId = (bulkDataPlanIds[item.code] || "").trim();

      const providerCost = Number(rawCost);
      const sellingPrice = Number(rawSellingPrice);

      if (
        rawCost === undefined ||
        rawCost.trim() === "" ||
        !Number.isFinite(providerCost) ||
        providerCost < 0
      ) {
        setBulkError(
          `Enter a valid verified provider buying cost for ${item.name}.`
        );
        return;
      }

      if (
        !dataPlanId &&
        (
          rawSellingPrice === undefined ||
          rawSellingPrice.trim() === "" ||
          !Number.isFinite(sellingPrice) ||
          sellingPrice <= 0
        )
      ) {
        setBulkError(
          `Enter a valid AbuPay selling price for new plan ${item.name}.`
        );
        return;
      }

      items.push({
        providerPlanCode: item.code,
        providerCost,
        ...(dataPlanId ? { dataPlanId } : { sellingPrice }),
      });
    }

    const selectedExistingIds = selectedPlans
      .map((item) => (bulkDataPlanIds[item.code] || "").trim())
      .filter(Boolean);

    if (new Set(selectedExistingIds).size !== selectedExistingIds.length) {
      setBulkError(
        "The same existing AbuPay product cannot be assigned to more than one provider plan in the same bulk save."
      );
      return;
    }

    if (!bulkCostConfirmed) {
      setBulkError(
        "Confirm that you have verified the provider buying costs for all selected plans."
      );
      return;
    }

    setBulkSaving(true);
    setBulkError("");
    setBulkMessage("");

    try {
      const response = await fetch(
        `${API_URL}/data-pricing/plans/bulk-mapping`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            providerKey: bulkProvider,
            network: bulkNetwork,
            dataType: "DATA",
            items,
            costConfirmed: true,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not save bulk mappings.");
      }

      const results = Array.isArray(result.data)
        ? result.data
        : [];

      const createdCount = results.filter(
        (item: { created?: boolean }) => item.created === true
      ).length;

      const preservedCount = results.filter(
        (item: { sellingPricePreserved?: boolean }) =>
          item.sellingPricePreserved === true
      ).length;

      setBulkCostConfirmed(false);

      setBulkMessage(
        `Bulk mapping saved for ${results.length} plan(s). ${createdCount} new AbuPay plan(s) created. ${preservedCount} existing selling price(s) preserved.`
      );

      await loadDataPricing();
    } catch (err) {
      setBulkError(
        err instanceof Error ? err.message : "Could not save bulk mappings."
      );
    } finally {
      setBulkSaving(false);
    }
  };

  // Load pricing plans
  const loadDataPricing = async () => {
    try {
      setPricingLoading(true);
      setPricingError("");
      setMappingError("");
      setMappingMessage("");

      const response = await fetch(`${API_URL}/data-pricing/plans`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load data pricing.");
      }

      const rawPlans: DataPricingPlan[] = Array.isArray(result.data) ? result.data : [];
      const plans = rawPlans.map((plan) => {
        if (plan.providerMappings?.length || !plan.provider?.key || !plan.providerPlan) {
          return plan;
        }

        return {
          ...plan,
          providerMappings: [{
            provider: plan.provider,
            providerPlan: plan.providerPlan,
            providerCost: plan.providerCost,
            expectedProfit: plan.expectedProfit,
            costStatus: plan.costStatus,
          }],
        };
      });
      setPricingPlans(plans);
      await loadMappingProviders(plans);

      setPricingDrafts((previous) => {
        const next = { ...previous };
        for (const plan of plans) {
          if (next[plan.id] === undefined) {
            next[plan.id] = {
              sellingPrice: String(plan.sellingPrice),
              providerCost:
                plan.providerCost === null ? "" : String(plan.providerCost),
            };
          }
        }
        return next;
      });
      setProviderCostDrafts((previous) => {
        const next = { ...previous };

        for (const plan of plans) {
          const planDrafts = { ...(next[plan.id] || {}) };

          for (const mapping of plan.providerMappings || []) {
            const providerKey = mapping.provider?.key;
            if (!providerKey) continue;

            if (planDrafts[providerKey] === undefined) {
              planDrafts[providerKey] =
                mapping.providerCost === null
                  ? ""
                  : String(mapping.providerCost);
            }
          }

          next[plan.id] = planDrafts;
        }

        return next;
      });
    } catch (err) {
      setPricingError(err instanceof Error ? err.message : "Unable to load data pricing.");
    } finally {
      setPricingLoading(false);
    }
  };

  // Save customer selling price independently
  const saveDataPricing = async (plan: DataPricingPlan) => {
    const draft = pricingDrafts[plan.id];
    if (!draft) return;

    const sellingPrice = Number(draft.sellingPrice);

    if (
      draft.sellingPrice.trim() === "" ||
      !Number.isFinite(sellingPrice) ||
      sellingPrice <= 0
    ) {
      setPricingError("Enter a selling price greater than zero.");
      return;
    }

    try {
      setPricingSaving(`${plan.id}-selling`);
      setPricingError("");
      setPricingMessage("");

      const response = await fetch(
        `${API_URL}/data-pricing/plans/${encodeURIComponent(plan.id)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sellingPrice }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to save selling price.");
      }

      setPricingDrafts((previous) => ({
        ...previous,
        [plan.id]: {
          ...previous[plan.id],
          sellingPrice: String(sellingPrice),
        },
      }));

      setPricingMessage(`Customer selling price saved for ${plan.name}.`);
      await loadDataPricing();
    } catch (err) {
      setPricingError(
        err instanceof Error ? err.message : "Unable to save selling price."
      );
    } finally {
      setPricingSaving(null);
    }
  };

  // Save provider buying cost independently, with explicit confirmation
  const saveProviderCost = async (
    plan: DataPricingPlan,
    providerKey: string
  ) => {
    const mapping = (plan.providerMappings || []).find(
      (item) => item.provider?.key === providerKey
    );

    if (!mapping?.providerPlan) {
      setPricingError("This provider has no mapped plan. Map it before updating its cost.");
      return;
    }

    const rawCost = providerCostDrafts[plan.id]?.[providerKey];

    if (rawCost === undefined || rawCost.trim() === "") {
      setPricingError("Enter a valid non-negative provider cost.");
      return;
    }

    const providerCost = Number(rawCost);

    if (!Number.isFinite(providerCost) || providerCost < 0) {
      setPricingError("Enter a valid non-negative provider cost.");
      return;
    }

    const providerName = mapping.provider?.displayName || providerKey;

    const confirmed = window.confirm(
      `Confirm ${providerName} buying cost update for ${plan.name}?\n\nProvider plan: ${mapping.providerPlan.name} (${mapping.providerPlan.code})\nNew provider cost: ${formatMoney(providerCost)}\n\nOnly this provider's mapped cost will be updated. The customer selling price and other provider mappings will not change.`
    );

    if (!confirmed) return;

    try {
      setPricingSaving(`${plan.id}-${providerKey}-cost`);
      setPricingError("");
      setPricingMessage("");

      const response = await fetch(
        `${API_URL}/data-pricing/plans/${encodeURIComponent(plan.id)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            providerCost,
            costConfirmed: true,
            providerKey,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to save provider cost.");
      }

      setProviderCostDrafts((previous) => ({
        ...previous,
        [plan.id]: {
          ...(previous[plan.id] || {}),
          [providerKey]: String(providerCost),
        },
      }));

      setPricingMessage(`${providerName} buying cost saved for ${plan.name}.`);
      await loadDataPricing();
    } catch (err) {
      setPricingError(
        err instanceof Error ? err.message : "Unable to save provider cost."
      );
    } finally {
      setPricingSaving(null);
    }
  };
  // Enable or disable a data plan
  const toggleDataPlan = async (plan: DataPricingPlan) => {
    try {
      setPricingSaving(plan.id);
      setPricingError("");
      setPricingMessage("");

      const response = await fetch(
        `${API_URL}/data-pricing/plans/${encodeURIComponent(plan.id)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active: !plan.active }),
        }
      );
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to update plan availability.");
      }

      setPricingMessage(`${plan.name} is now ${plan.active ? "disabled" : "enabled"}.`);
      await loadDataPricing();
    } catch (err) {
      setPricingError(err instanceof Error ? err.message : "Unable to update plan availability.");
    } finally {
      setPricingSaving(null);
    }
  };

  // Announcements
  const loadAnnouncements = async () => {
    try {
      setAnnouncementsLoading(true);
      setAnnouncementError("");

      const response = await fetch(`${API_URL}/announcements/admin/all`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load announcements.");
      }

      setAnnouncements(result.announcements || []);
    } catch (err) {
      console.error("Announcements error:", err);
      setAnnouncementError(err instanceof Error ? err.message : "Unable to load announcements.");
    } finally {
      setAnnouncementsLoading(false);
    }
  };

  const resetAnnouncementForm = () => {
    setAnnouncementTitle("");
    setAnnouncementMessage("");
    setAnnouncementType("INFO");
    setAnnouncementActive(true);
    setAnnouncementStartDate("");
    setAnnouncementEndDate("");
    setEditingAnnouncement(null);
    setShowAnnouncementForm(false);
    setAnnouncementError("");
  };

  const handleAnnouncementSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (!announcementTitle.trim()) {
      setAnnouncementError("Please enter an announcement title.");
      return;
    }

    if (!announcementMessage.trim()) {
      setAnnouncementError("Please enter an announcement message.");
      return;
    }

    if (
      announcementStartDate &&
      announcementEndDate &&
      announcementEndDate < announcementStartDate
    ) {
      setAnnouncementError("End date cannot be earlier than start date.");
      return;
    }

    try {
      setAnnouncementSaving(true);
      setAnnouncementError("");

      const isEditing = Boolean(editingAnnouncement);
      const url = isEditing
        ? `${API_URL}/announcements/${editingAnnouncement?._id}`
        : `${API_URL}/announcements`;

      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: announcementTitle.trim(),
          message: announcementMessage.trim(),
          type: announcementType,
          isActive: announcementActive,
          startDate: announcementStartDate || null,
          endDate: announcementEndDate || null,
        }),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to save announcement.");
      }

      resetAnnouncementForm();
      await loadAnnouncements();
    } catch (err) {
      setAnnouncementError(err instanceof Error ? err.message : "Unable to save announcement.");
    } finally {
      setAnnouncementSaving(false);
    }
  };

  const handleEditAnnouncement = (announcement: Announcement) => {
    setEditingAnnouncement(announcement);
    setAnnouncementTitle(announcement.title);
    setAnnouncementMessage(announcement.message);
    setAnnouncementType(announcement.type);
    setAnnouncementActive(announcement.isActive);
    setAnnouncementStartDate(announcement.startDate?.slice(0, 10) || "");
    setAnnouncementEndDate(announcement.endDate?.slice(0, 10) || "");
    setShowAnnouncementForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleAnnouncement = async (announcement: Announcement) => {
    try {
      setAnnouncementError("");

      const response = await fetch(
        `${API_URL}/announcements/${announcement._id}/status`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !announcement.isActive }),
        }
      );
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to update announcement.");
      }

      await loadAnnouncements();
    } catch (err) {
      setAnnouncementError(err instanceof Error ? err.message : "Unable to update announcement.");
    }
  };

  const handleDeleteAnnouncement = async (announcement: Announcement) => {
    const confirmed = window.confirm(
      `Delete "${announcement.title}"?\n\nThis action cannot be undone.`
    );
    if (!confirmed) return;

    try {
      setAnnouncementError("");

      const response = await fetch(`${API_URL}/announcements/${announcement._id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to delete announcement.");
      }

      await loadAnnouncements();
    } catch (err) {
      setAnnouncementError(err instanceof Error ? err.message : "Unable to delete announcement.");
    }
  };

  // Change password
  const handleChangePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordMessage("");
    setPasswordError("");

    if (
      newPassword.length < 12 ||
      newPassword.length > 72 ||
      !/[a-z]/.test(newPassword) ||
      !/[A-Z]/.test(newPassword) ||
      !/\d/.test(newPassword) ||
      !/[^A-Za-z0-9\s]/.test(newPassword)
    ) {
      setPasswordError("Use at least 12 characters with uppercase, lowercase, a number and a special character.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    try {
      setChangePasswordLoading(true);

      const response = await fetch(`${API_URL}/auth/admin-change-password`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to change password.");
      }

      setUser(null);
      setError("Password changed successfully. Please sign in again with your new password.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : "Unable to change password.");
    } finally {
      setChangePasswordLoading(false);
    }
  };

  // Login/session check
  const checkLogin = async () => {
    try {
      const response = await fetch(`${API_URL}/auth/admin-me`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      if (!response.ok) {
        setUser(null);
        return;
      }

      const result = await response.json();

      if (
        result.success &&
        result.user &&
        ["admin", "super_admin"].includes(
          String(result.user.role || "").toLowerCase()
        )
      ) {
        setUser(result.user);
        await Promise.all([
          loadFinancialData(),
          loadFinancialEntries(1),
          loadAnnouncements(),
          loadDataPricing(),
          loadAdminProviders(),
          loadAdminAirtimePricing(),
          loadProviderWalletFunds(),
          loadAdminCustomers(1),
          loadAdminTransactions(1),
        ]);
      } else {
        setUser(null);
      }
    } catch (err) {
      console.error("Login check error:", err);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();

    try {
      setLoginLoading(true);
      setError("");

      const response = await fetch(`${API_URL}/auth/admin-login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Login failed.");
      }

      setUser(result.user);

      await Promise.all([
        loadFinancialData(),
        loadFinancialEntries(1),
        loadAnnouncements(),
        loadDataPricing(),
        loadAdminProviders(),
        loadAdminAirtimePricing(),
        loadProviderWalletFunds(),
        loadAdminCustomers(1),
        loadAdminTransactions(1),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to login.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch(`${API_URL}/auth/admin-logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch (err) {
      console.error("Logout error:", err);
    }

    setUser(null);
    setFinancialData(null);
    setAnnouncements([]);
    setAdminTransactions([]);
    setError("");
  };

  useEffect(() => {
    checkLogin();
  }, []);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950">
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-slate-700 border-t-blue-500" />
          <p className="text-sm font-medium text-slate-300">Loading AbuPay Admin...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-6">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-indigo-600/20 blur-3xl" />

        <div className="relative w-full max-w-md">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-xl shadow-blue-900/30">
              <span className="text-2xl font-black text-white">A</span>
            </div>
            <p className="text-sm font-bold tracking-widest text-blue-400">ABUPAY</p>
            <h1 className="mt-3 text-3xl font-bold text-white">Admin Portal</h1>
            <p className="mt-2 text-sm text-slate-400">
              Secure access to your financial dashboard
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-8 shadow-2xl backdrop-blur-xl">
            {error && (
              <div className="mb-6 rounded-xl border border-red-500/20 bg-red-500/10 p-4">
                <p className="text-sm font-medium text-red-400">{error}</p>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Email address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  placeholder="admin@example.com"
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 text-white outline-none placeholder:text-slate-600 focus:border-blue-500 focus:bg-white/10"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 text-white outline-none placeholder:text-slate-600 focus:border-blue-500 focus:bg-white/10"
                />
              </div>

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-3.5 font-semibold text-white shadow-lg transition hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50"
              >
                {loginLoading ? "Signing in..." : "Sign in to Admin"}
              </button>
            </form>
          </div>

          <p className="mt-6 text-center text-xs text-slate-600">
            AbuPay secure administration portal
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900">
      {/* DESKTOP SIDEBAR */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-20 items-center gap-3 border-b border-slate-200 px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 shadow-lg shadow-blue-200">
            <span className="font-black text-white">A</span>
          </div>
          <div>
            <p className="text-sm font-bold tracking-wide text-blue-600">ABUPAY</p>
            <p className="text-xs text-slate-500">Admin Dashboard</p>
          </div>
        </div>
        <nav aria-label="Admin sections" className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          {[
            ["admin-financial-overview", "Financial Overview"],
            ["admin-reports", "Reports & Analytics"],
            ["admin-financial-ledger", "Financial Ledger"],
            ["admin-transactions", "Transactions"],
            ["customers-wallets", "Customers & Wallets"],
            ["admin-providers", "Providers & Integrations"],
            ["admin-airtime-pricing", "Airtime Pricing"],
            ["admin-data-pricing", "Data Plan Pricing"],
            ["admin-data-plan-mapping", "Data Plan Mapping & Catalogue"],
            ["admin-announcements", "Announcements"],
            ["admin-audit-logs", "Audit Logs"],
            ["admin-support", "Support & Complaints"],
            ["settings", "Settings"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === "admin-data-plan-mapping") {
                  window.location.href = "/admin/data-plan-mapping";
                  return;
                }
                if (id === "admin-support") {
                  window.location.href = "/admin/support";
                  return;
                }
                if (id === "admin-audit-logs") {
                  window.location.href = "/admin/audit-logs";
                  return;
                }
                setActiveSection(id);
                if (id === "settings") setShowChangePassword(true);
              }}
              className={`w-full rounded-xl px-4 py-3 text-left text-sm font-semibold transition ${activeSection === id ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="border-t border-slate-200 px-5 py-4 text-xs text-slate-500">
          Pay Smart, Live Easy
        </div>
      </aside>

      <div className="min-h-screen lg:pl-64">
      {/* HEADER */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 shadow-lg shadow-blue-200">
              <span className="font-black text-white">A</span>
            </div>
            <div>
              <p className="text-sm font-bold tracking-wide text-blue-600">ABUPAY</p>
              <h1 className="text-xl font-bold">Admin Dashboard</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold">{user.name}</p>
              <p className="text-xs text-slate-500">Administrator</p>
            </div>

            <button
              onClick={() => {
                setActiveSection("settings");
                setShowChangePassword(true);
                setPasswordMessage("");
                setPasswordError("");
              }}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Change Password
            </button>

            <button
              onClick={() => {
                loadFinancialData();
                loadFinancialEntries(1);
                loadAnnouncements();
                loadDataPricing();
                loadAdminTransactions(1);
              }}
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
            >
              Refresh
            </button>

            <button
              onClick={handleLogout}
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-100"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* MOBILE NAVIGATION */}
      <nav aria-label="Admin sections" className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur lg:hidden">
        <div className="flex gap-2 overflow-x-auto px-4 py-3">
          {[
            ["admin-financial-overview", "Overview"],
            ["admin-reports", "Reports"],
            ["admin-financial-ledger", "Ledger"],
            ["admin-transactions", "Transactions"],
            ["customers-wallets", "Customers & Wallets"],
            ["admin-providers", "Providers"],
            ["admin-airtime-pricing", "Airtime Pricing"],
            ["admin-data-pricing", "Data Pricing"],
            ["admin-data-plan-mapping", "Mapping & Catalogue"],
            ["admin-announcements", "Announcements"],
            ["admin-audit-logs", "Audit Logs"],
            ["admin-support", "Support & Complaints"],
            ["settings", "Settings"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === "admin-data-plan-mapping") {
                  window.location.href = "/admin/data-plan-mapping";
                  return;
                }
                if (id === "admin-support") {
                  window.location.href = "/admin/support";
                  return;
                }
                if (id === "admin-audit-logs") {
                  window.location.href = "/admin/audit-logs";
                  return;
                }
                setActiveSection(id);
                if (id === "settings") setShowChangePassword(true);
              }}
              className={`shrink-0 rounded-lg px-4 py-2 text-sm font-semibold ${activeSection === id ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </nav>

      {/* CHANGE PASSWORD */}
      {activeSection === "settings" && showChangePassword && (
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-6 py-8">
            <div className="max-w-2xl rounded-2xl border border-slate-200 bg-slate-50 p-6">
              <h2 className="text-xl font-bold">Change Password</h2>
              <p className="mt-1 text-sm text-slate-500">
                Update the password for your AbuPay administrator account.
              </p>

              {passwordMessage && (
                <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">
                  {passwordMessage}
                </p>
              )}
              {passwordError && (
                <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
                  {passwordError}
                </p>
              )}

              <form onSubmit={handleChangePassword} className="mt-5 space-y-5">
                <label className="block text-sm font-semibold">
                  Current Password
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    required
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3"
                  />
                </label>
                <label className="block text-sm font-semibold">
                  New Password
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    required
                    minLength={12}
                    maxLength={72}
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3"
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Confirm New Password
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3"
                  />
                </label>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={changePasswordLoading}
                    className="rounded-xl bg-slate-900 px-6 py-3 font-semibold text-white disabled:opacity-50"
                  >
                    {changePasswordLoading ? "Changing..." : "Change Password"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowChangePassword(false); setActiveSection("admin-financial-overview"); }}
                    className="rounded-xl border border-slate-300 bg-white px-6 py-3 font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl space-y-12 px-6 py-8">
        {/* FINANCIAL OVERVIEW */}
        <div id="admin-financial-overview" className={`scroll-mt-24 ${activeSection === "admin-financial-overview" ? "" : "hidden"}`}>
          <div className="mb-8">
            <p className="text-sm font-semibold text-blue-600">Dashboard / Financial Overview</p>
            <h2 className="mt-2 text-3xl font-bold">Financial Overview</h2>
            <p className="mt-2 text-slate-500">
              Monitor AbuPay revenue, expenses, provider costs and transaction activity.
            </p>
          </div>

          {error && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-medium text-red-700">{error}</p>
              <button
                onClick={loadFinancialData}
                className="mt-3 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700"
              >
                Retry financial data
              </button>
            </div>
          )}

          {!financialData && !error && (
            <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
              <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
              <p className="text-slate-500">Loading financial data...</p>
            </div>
          )}

          {financialData && (
            <>
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <p className="text-sm font-medium text-slate-500">Recorded Revenue</p>
                  <p className="mt-3 text-3xl font-bold">{formatMoney(financialData.revenue.total)}</p>
                  <p className="mt-2 text-xs text-slate-500">{financialData.revenue.transactions} revenue transactions</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <p className="text-sm font-medium text-slate-500">Recorded Expenses</p>
                  <p className="mt-3 text-3xl font-bold">{formatMoney(financialData.expenses.total)}</p>
                  <p className="mt-2 text-xs text-slate-500">{financialData.expenses.transactions} expense transactions</p>
                </div>
<div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
  <p className="text-sm font-medium text-slate-500">
    {financialData.reconciliationComplete
      ? "Recorded Result (Service Costs Reconciled)"
      : "Recorded Result (Provisional)"}
  </p>

  <p className="mt-3 text-3xl font-bold">
    {formatMoney(financialData.recordedFinancialResult)}
  </p>

  <p className={`mt-2 text-xs ${
    financialData.reconciliationComplete
      ? "text-slate-500"
      : "text-amber-700"
  }`}>
    {financialData.reconciliationComplete
      ? "Service sales and provider costs are reconciled. Paystack fee recovery remains unreconciled. This is not necessarily confirmed net profit."
      : "This is the result from currently recorded revenue and expenses. Some service sales or provider costs remain unreconciled. It is not confirmed net profit."}
  </p>
</div>
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <p className="text-sm font-medium text-slate-500">Paystack Fees</p>
                  <p className="mt-3 text-3xl font-bold">
                    {formatMoney(financialData.paystackFees.total)}
</p>
                  <p className="mt-2 text-xs text-slate-500">{financialData.paystackFees.transactions} recorded fees</p>
                </div>
              </div>

              <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-sm font-medium text-slate-500">
                  Customer Wallet Funds
                </p>
                <p className="mt-3 text-3xl font-bold">
                  {formatMoney(financialData.customerWalletFunds.total)}
                </p>
                <p className="mt-2 text-sm text-slate-500">
                  Current balance held in production customer wallets. This is a wallet liability/control figure, not AbuPay revenue or profit.
                </p>
                {financialData.customerWalletFunds.testAccountsExcluded && (
                  <p className="mt-2 text-xs font-medium text-emerald-700">
                    Test accounts excluded
                  </p>
                )}
              </div>
              <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-sm font-medium text-slate-500">
                  Provider Wallet Funds
                </p>

                <p className="mt-3 text-3xl font-bold">
                  {providerWalletFunds
                    ? providerWalletFunds.complete &&
                      providerWalletFunds.productionTotal !== null
                      ? formatMoney(providerWalletFunds.productionTotal)
                      : "Not fully verified"
                    : "Loading..."}
                </p>

                <p className="mt-2 text-sm text-slate-500">
                  Verified production funds currently held with service providers. Test and sandbox balances are excluded.
                </p>

                {providerWalletFunds &&
                  providerWalletFunds.providers.some(
                    (provider) =>
                      provider.active &&
                      !provider.isTest &&
                      !provider.available
                  ) && (
                    <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                      Incomplete - one or more active production provider balances cannot currently be retrieved automatically.
                    </p>
                  )}

                {providerWalletFunds &&
                  providerWalletFunds.providers.some(
                    (provider) => provider.isTest
                  ) && (
                    <p className="mt-2 text-xs font-medium text-emerald-700">
                      Sandbox/test provider balances excluded from the production total.
                    </p>
                  )}

                {providerWalletFunds &&
                  providerWalletFunds.providers.length > 0 && (
                    <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
                      <p className="text-sm font-semibold text-slate-700">
                        Individual Provider Balances
                      </p>

                      {providerWalletFunds.providers.map((provider) => (
                        <div
                          key={provider.key}
                          className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-800">
                              {provider.displayName || provider.key}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                              {!provider.active
                                ? "Inactive"
                                : provider.isTest
                                  ? "Test / sandbox provider"
                                  : provider.available
                                    ? "Balance retrieved"
                                    : "Balance unavailable"}
                            </p>
                          </div>

                          <p className="shrink-0 text-sm font-bold text-slate-900">
                            {provider.isTest
                              ? "Excluded (test/sandbox)"
                              : provider.available &&
                                typeof provider.balance === "number"
                                ? formatMoney(provider.balance)
                                : "-"}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
              </div>

              <div className="mt-8">
                <h3 className="text-xl font-bold">Service Revenue</h3>
                <p className="mt-1 text-sm text-slate-500">Revenue generated from AbuPay services.</p>
                <div className="mt-4 grid gap-5 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <p className="text-sm font-medium text-slate-500">Airtime</p>
                    <p className="mt-2 text-2xl font-bold">{formatMoney(financialData.airtime.revenue)}</p>
                    <p className="mt-2 text-sm text-slate-500">{financialData.airtime.transactions} transactions</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <p className="text-sm font-medium text-slate-500">Data</p>
                    <p className="mt-2 text-2xl font-bold">{formatMoney(financialData.data.revenue)}</p>
                    <p className="mt-2 text-sm text-slate-500">{financialData.data.transactions} transactions</p>
                  </div>
                </div>
              </div>

              <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-xl font-bold">Provider Costs</h3>
                <p className="mt-1 text-sm text-slate-500">Costs recorded from service providers.</p>
                <p className="mt-4 text-3xl font-bold">{formatMoney(financialData.providerCosts.total)}</p>
                <p className="mt-2 text-sm text-slate-500">
                  {financialData.providerCosts.transactions} recorded provider-cost transactions
                </p>
                {!financialData.providerCostsComplete && (
                  <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    Provider-cost records are not confirmed complete. This figure may not represent all service costs.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        {/* PHASE 3: REPORTS & ANALYTICS */}
        <div
          id="admin-reports"
          className={`scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7 ${activeSection === "admin-reports" ? "" : "hidden"}`}
        >
          <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div>
              <p className="text-sm font-semibold text-blue-600">
                Dashboard / Reports
              </p>
              <h2 className="mt-2 text-2xl font-bold text-slate-900">
                Reports & Analytics
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                Review service revenue, operating expenses, profitability and transaction activity.
              </p>
            </div>

            <button
              type="button"
              onClick={exportReportsCsv}
              disabled={!reportFinancialData || reportsLoading}
              className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Export CSV
            </button>
          </div>

          <div className="mb-6 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-3">
            <label className="text-sm font-medium text-slate-700">
              From
              <input
                type="date"
                value={reportFrom}
                max={reportTo || undefined}
                onChange={(event) => setReportFrom(event.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              To
              <input
                type="date"
                value={reportTo}
                min={reportFrom || undefined}
                onChange={(event) => setReportTo(event.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              />
            </label>

            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={loadReports}
                disabled={reportsLoading}
                className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {reportsLoading ? "Loading..." : "Apply Filters"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setReportFrom("");
                  setReportTo("");
                }}
                disabled={reportsLoading}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Clear
              </button>
            </div>
          </div>

          {reportsError && (
            <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {reportsError}
            </div>
          )}

          {reportsLoading && (
            <p className="mb-4 text-sm text-slate-500">
              Loading financial figures and transaction records...
            </p>
          )}

          {!reportFinancialData && !reportsLoading && (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <p className="font-semibold text-slate-700">
                No report loaded yet
              </p>
              <p className="mt-2 text-sm text-slate-500">
                Select a date range, or leave the dates blank for all available dates, then apply filters.
              </p>
              <button
                type="button"
                onClick={loadReports}
                className="mt-4 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
              >
                Load Reports
              </button>
            </div>
          )}

          {reportFinancialData && (
            <>
              <div className="mb-5">
                <h3 className="text-lg font-bold text-slate-900">
                  Financial Summary
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {reportFrom || "All available dates"} to {reportTo || "Present"}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  {
                    label: "Airtime Revenue",
                    value: formatMoney(reportFinancialData.airtime.revenue),
                  },
                  {
                    label: "Data Revenue",
                    value: formatMoney(reportFinancialData.data.revenue),
                  },
                  {
                    label: "Total Revenue",
                    value: formatMoney(reportFinancialData.revenue.total),
                  },
                  {
                    label: "Provider Costs",
                    value: formatMoney(reportFinancialData.providerCosts.total),
                  },
                  {
                    label: "Paystack Fees",
                    value: formatMoney(reportFinancialData.paystackFees.total),
                  },
                  {
                    label: "Total Expenses",
                    value: formatMoney(reportFinancialData.expenses.total),
                  },
                  {
                    label: "Recorded Financial Result",
                    value: formatMoney(reportFinancialData.recordedFinancialResult),
                  },
                  {
                    label: "Confirmed Gross Profit",
                    value:
                      reportFinancialData.grossProfit === null
                        ? "Not verified"
                        : formatMoney(reportFinancialData.grossProfit),
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <p className="text-xs font-medium text-slate-500">
                      {item.label}
                    </p>
                    <p className="mt-2 break-words text-xl font-bold text-slate-900">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-7 grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-5">
                  <h3 className="font-bold text-slate-900">
                    Airtime Cost Reconciliation
                  </h3>
                  <p className="mt-3 text-sm text-slate-600">
                    Known-cost transactions:{" "}
                    <strong>{reportFinancialData.airtime.knownCostTransactions}</strong>
                  </p>
                  <p className="mt-2 text-sm text-slate-600">
                    Unknown-cost transactions:{" "}
                    <strong>{reportFinancialData.airtime.unknownCostTransactions}</strong>
                  </p>
                  <p className="mt-2 text-sm text-slate-600">
                    Reconciliation:{" "}
                    <strong>
                      {reportFinancialData.airtime.reconciliationComplete
                        ? "Complete"
                        : "Incomplete"}
                    </strong>
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 p-5">
                  <h3 className="font-bold text-slate-900">
                    Data Cost Reconciliation
                  </h3>
                  <p className="mt-3 text-sm text-slate-600">
                    Known-cost transactions:{" "}
                    <strong>{reportFinancialData.data.knownCostTransactions}</strong>
                  </p>
                  <p className="mt-2 text-sm text-slate-600">
                    Unknown-cost transactions:{" "}
                    <strong>{reportFinancialData.data.unknownCostTransactions}</strong>
                  </p>
                  <p className="mt-2 text-sm text-slate-600">
                    Reconciliation:{" "}
                    <strong>
                      {reportFinancialData.data.reconciliationComplete
                        ? "Complete"
                        : "Incomplete"}
                    </strong>
                  </p>
                </div>
              </div>

              <div className="mt-7">
                <h3 className="mb-4 text-lg font-bold text-slate-900">
                  Transaction Analytics
                </h3>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {[
                    { label: "Successful", value: reportStats.successful },
                    { label: "Failed", value: reportStats.failed },
                    { label: "Pending / Processing", value: reportStats.pending },
                    { label: "Refunded", value: reportStats.refunded },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-200 p-4"
                    >
                      <p className="text-xs text-slate-500">{item.label}</p>
                      <p className="mt-2 text-2xl font-bold text-slate-900">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  Status counts exclude historical Airtime test purchases and transactions explicitly marked as tests. Wallet funding is not included in service revenue.
                </p>
              </div>

              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm font-semibold text-amber-900">
                  Reporting notes
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-900">
                  <li>Customer wallet funding is not treated as Airtime or Data sales revenue.</li>
                  <li>Unknown provider costs are not assumed to be zero.</li>
                  <li>Confirmed gross profit is displayed only when the financial summary verifies it.</li>
                  <li>Network and provider-level profitability breakdowns are not shown until the ledger supplies verified cost attribution.</li>
                </ul>
              </div>
            </>
          )}
        </div>
        {/* FINANCIAL LEDGER */}
        <div
          id="admin-financial-ledger"
          className={`scroll-mt-24 rounded-2xl border border-slate-200 bg-white shadow-sm ${activeSection === "admin-financial-ledger" ? "" : "hidden"}`}
        >
          <div className="border-b border-slate-200 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-blue-600">Administration / Finance</p>
                <h2 className="mt-1 text-2xl font-bold">Financial Ledger</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Actual recorded financial entries, including sales, wallet funding, provider costs, fees and refunds.
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Entry date means when the ledger record was created, not necessarily the date of its linked transaction.
                </p>
              </div>
              <button
                onClick={() => loadFinancialEntries(ledgerPage)}
                disabled={ledgerLoading}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
              >
                {ledgerLoading ? "Loading..." : "Refresh ledger"}
              </button>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-sm font-medium text-slate-700">
                Search
                <input
                  type="search"
                  value={ledgerSearch}
                  onChange={(event) => setLedgerSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") loadFinancialEntries(1);
                  }}
                  placeholder="Reference, description, customer or provider"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <label className="text-sm font-medium text-slate-700">
                Entry type
                <select
                  value={ledgerType}
                  onChange={(event) => setLedgerType(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">All types</option>
                  <option value="REVENUE">Revenue</option>
                  <option value="EXPENSE">Expense</option>
                </select>
              </label>

              <label className="text-sm font-medium text-slate-700">
                Category
                <select
                  value={ledgerCategory}
                  onChange={(event) => setLedgerCategory(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">All categories</option>
                  <option value="AIRTIME_SALE">Airtime Sale</option>
                  <option value="DATA_SALE">Data Sale</option>
                  <option value="WALLET_FUNDING">Wallet Funding</option>
                  <option value="PAYSTACK_FEE">Paystack Fee</option>
                  <option value="PROVIDER_COST">Provider Cost</option>
                  <option value="REFUND">Refund</option>
                  <option value="OTHER_REVENUE">Other Revenue</option>
                  <option value="OTHER_EXPENSE">Other Expense</option>
                </select>
              </label>

              <label className="text-sm font-medium text-slate-700">
                Entry date from
                <input
                  type="date"
                  value={ledgerFrom}
                  onChange={(event) => setLedgerFrom(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <label className="text-sm font-medium text-slate-700">
                Entry date to
                <input
                  type="date"
                  value={ledgerTo}
                  onChange={(event) => setLedgerTo(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
            </div>

            {ledgerFrom && ledgerTo && ledgerFrom > ledgerTo && (
              <p className="mt-3 text-sm text-red-600">
                The start date cannot be later than the end date.
              </p>
            )}

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                onClick={() => loadFinancialEntries(1)}
                disabled={ledgerLoading || Boolean(ledgerFrom && ledgerTo && ledgerFrom > ledgerTo)}
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Apply filters
              </button>

              <button
                onClick={() => {
                  const emptyFilters = {
                    search: "",
                    type: "",
                    category: "",
                    from: "",
                    to: "",
                  };
                  setLedgerSearch("");
                  setLedgerType("");
                  setLedgerCategory("");
                  setLedgerFrom("");
                  setLedgerTo("");
                  loadFinancialEntries(1, emptyFilters);
                }}
                disabled={ledgerLoading}
                className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
              >
                Clear filters
              </button>
            </div>
          </div>

          {ledgerError && (
            <div className="m-6 rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-semibold text-red-700">{ledgerError}</p>
              <button
                onClick={() => loadFinancialEntries(ledgerPage)}
                className="mt-2 text-sm font-semibold text-red-700 underline"
              >
                Try again
              </button>
            </div>
          )}

          <div className="border-b border-slate-200 px-6 py-4">
            <p className="text-sm text-slate-500">
              {ledgerTotal.toLocaleString("en-NG")} total ledger record(s)
              {" | "}Page {ledgerPage} of {ledgerTotalPages}
            </p>
          </div>

          {ledgerLoading ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Loading financial ledger...
            </div>
          ) : ledgerEntries.length === 0 ? (
            <div className="p-10 text-center">
              <h3 className="font-semibold">No ledger entries found</h3>
              <p className="mt-1 text-sm text-slate-500">
                Try changing your filters, or refresh to check again.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[1200px] w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Entry date</th>
                    <th className="px-5 py-4 font-semibold">Type</th>
                    <th className="px-5 py-4 font-semibold">Category</th>
                    <th className="px-5 py-4 font-semibold">Description</th>
                    <th className="px-5 py-4 font-semibold">Reference</th>
                    <th className="px-5 py-4 font-semibold">Customer</th>
                    <th className="px-5 py-4 font-semibold">Provider</th>
                    <th className="px-5 py-4 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerEntries.map((entry) => {
                    const customer =
                      typeof entry.user === "object" && entry.user
                        ? entry.user
                        : null;
                    const linkedTransaction =
                      typeof entry.transaction === "object" && entry.transaction
                        ? entry.transaction
                        : null;

                    return (
                      <tr key={entry._id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                          {entry.createdAt
                            ? new Date(entry.createdAt).toLocaleString("en-NG")
                            : "-"}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={
                              entry.type === "REVENUE"
                                ? "rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700"
                                : "rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700"
                            }
                          >
                            {entry.type || "-"}
                          </span>
                        </td>
                        <td className="px-5 py-4 font-medium text-slate-700">
                          {entry.category?.replace(/_/g, " ") || "-"}
                        </td>
                        <td className="max-w-xs px-5 py-4 text-slate-600">
                          <p className="break-words">
                            {entry.description || entry.service || "-"}
                          </p>
                          {linkedTransaction?.reference && (
                            <p className="mt-1 text-xs text-slate-400">
                              Transaction: {linkedTransaction.reference}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-4 font-mono text-xs text-slate-600">
                          {entry.reference || "-"}
                        </td>
                        <td className="px-5 py-4 text-slate-600">
                          {customer
                            ? customer.name || customer.email || customer.phone || "-"
                            : typeof entry.user === "string"
                              ? entry.user
                              : "-"}
                        </td>
                        <td className="px-5 py-4 text-slate-600">
                          {entry.provider || "-"}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-slate-800">
                          {formatMoney(Number(entry.amount ?? 0))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
            <p className="text-sm text-slate-500">
              Showing {ledgerEntries.length} record(s) on this page
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => loadFinancialEntries(ledgerPage - 1)}
                disabled={ledgerLoading || ledgerPage <= 1}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <button
                onClick={() => loadFinancialEntries(ledgerPage + 1)}
                disabled={ledgerLoading || ledgerPage >= ledgerTotalPages}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {/* ALL TRANSACTIONS */}        {/* ALL TRANSACTIONS */}
        <div id="admin-transactions" className={`scroll-mt-24 rounded-2xl border border-slate-200 bg-white shadow-sm ${activeSection === "admin-transactions" ? "" : "hidden"}`}>
          <div className="border-b border-slate-200 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-blue-600">Administration / Records</p>
                <h2 className="mt-1 text-2xl font-bold">All Transactions</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Search customer transactions and review their references, amounts and statuses.
                </p>
              </div>
              <button
                onClick={() => loadAdminTransactions(1)}
                disabled={transactionsLoading}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
              >
                {transactionsLoading ? "Loading..." : "Refresh transactions"}
              </button>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-sm font-medium text-slate-700">
                Search
                <input
                  type="search"
                  value={transactionSearch}
                  onChange={(event) => setTransactionSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") loadAdminTransactions(1);
                  }}
                  placeholder="Reference, customer, email or phone"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <label className="text-sm font-medium text-slate-700">
                Status
                <select
                  value={transactionStatus}
                  onChange={(event) => setTransactionStatus(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">Any status</option>
                  <option value="SUCCESS">Success</option>
                  <option value="PENDING">Pending</option>
                  <option value="FAILED">Failed</option>
                </select>
              </label>

              <label className="text-sm font-medium text-slate-700">
                Category
                <select
                  value={transactionCategory}
                  onChange={(event) => setTransactionCategory(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">Any category</option>
                  <option value="WALLET_FUNDING">Wallet Funding</option>
                  <option value="AIRTIME">Airtime</option>
                  <option value="DATA">Data</option>
                  <option value="CABLE">Cable TV</option>
                  <option value="ELECTRICITY">Electricity</option>
                  <option value="REFUND">Refund</option>
                  <option value="TRANSFER">Transfer</option>
                </select>
              </label>

              <label className="text-sm font-medium text-slate-700">
                Transaction type
                <select
                  value={transactionType}
                  onChange={(event) => setTransactionType(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">Any type</option>
                  <option value="CREDIT">Credit</option>
                  <option value="DEBIT">Debit</option>
                </select>
              </label>

              <label className="text-sm font-medium text-slate-700">
                From date
                <input
                  type="date"
                  value={transactionFrom}
                  onChange={(event) => setTransactionFrom(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <label className="text-sm font-medium text-slate-700">
                To date
                <input
                  type="date"
                  value={transactionTo}
                  onChange={(event) => setTransactionTo(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
            </div>

            {transactionFrom && transactionTo && transactionFrom > transactionTo && (
              <p className="mt-3 text-sm text-red-600">
                The start date cannot be later than the end date.
              </p>
            )}

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                onClick={() => loadAdminTransactions(1)}
                disabled={transactionsLoading || Boolean(transactionFrom && transactionTo && transactionFrom > transactionTo)}
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Apply filters
              </button>
              <button
                onClick={() => {
                  const emptyFilters = {
                    search: "",
                    status: "",
                    category: "",
                    type: "",
                    from: "",
                    to: "",
                  };
                  setTransactionSearch("");
                  setTransactionStatus("");
                  setTransactionCategory("");
                  setTransactionType("");
                  setTransactionFrom("");
                  setTransactionTo("");
                  loadAdminTransactions(1, emptyFilters);
                }}
                disabled={transactionsLoading}
                className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
              >
                Clear filters
              </button>
            </div>
          </div>

          {transactionsError && (
            <div className="m-6 rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-semibold text-red-700">{transactionsError}</p>
              <button
                onClick={() => loadAdminTransactions(transactionsPage)}
                className="mt-2 text-sm font-semibold text-red-700 underline"
              >
                Try again
              </button>
            </div>
          )}

          <div className="border-b border-slate-200 px-6 py-4">
            <p className="text-sm text-slate-500">
              {transactionsTotal.toLocaleString("en-NG")} total record(s)
              {" | "}Page {transactionsPage} of {transactionsTotalPages}
            </p>
          </div>

          {transactionsLoading ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Loading transactions...
            </div>
          ) : adminTransactions.length === 0 ? (
            <div className="p-10 text-center">
              <h3 className="font-semibold">No transactions found</h3>
              <p className="mt-1 text-sm text-slate-500">
                Try changing your filters, or refresh to check again.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[1100px] w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Date</th>
                    <th className="px-5 py-4 font-semibold">Customer</th>
                    <th className="px-5 py-4 font-semibold">Reference</th>
                    <th className="px-5 py-4 font-semibold">Category</th>
                    <th className="px-5 py-4 font-semibold">Type</th>
                    <th className="px-5 py-4 font-semibold">Amount</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 font-semibold">Description</th>
                    <th className="px-5 py-4 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {adminTransactions.map((transaction) => {
                    const customer =
                      typeof transaction.user === "object" && transaction.user
                        ? transaction.user
                        : null;

                    return (
                      <tr key={transaction._id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                          {formatDateTime(transaction.createdAt)}
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900">
                            {customer?.name || "Customer"}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {customer?.email || ""}
                          </p>
                          {customer?.phone && (
                            <p className="mt-1 text-xs text-slate-500">{customer.phone}</p>
                          )}
                          {typeof transaction.user === "string" && (
                            <p className="mt-1 text-xs text-slate-500">
                              Customer ID: {transaction.user}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-mono text-xs text-slate-700">
                            {transaction.reference || "-"}
                          </p>
                          {transaction.gatewayReference && (
                            <p className="mt-1 text-xs text-slate-400">
                              Gateway: {transaction.gatewayReference}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          {String(transaction.category || "-").replaceAll("_", " ")}
                        </td>
                        <td className="px-5 py-4">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            transaction.type?.toUpperCase() === "CREDIT"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-slate-100 text-slate-700"
                          }`}>
                            {transaction.type || "-"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 font-semibold">
                          {formatMoney(Number(transaction.amount || 0))}
                        </td>
                        <td className="px-5 py-4">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(transaction.status || "")}`}>
                            {transaction.status || "UNKNOWN"}
                          </span>
                        </td>
                        <td className="max-w-xs px-5 py-4 text-slate-600">
                          <p className="line-clamp-2">
                            {transaction.description || transaction.gateway || "-"}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          {transaction.metadata?.refundProcessed === true ? (
                            <span className="text-xs font-medium text-emerald-700">
                              Refunded
                            </span>
                          ) : canAdminRefund(transaction) ? (
                            <button
                              type="button"
                              onClick={() => handleAdminRefund(transaction)}
                              disabled={Boolean(refundingTransactionId)}
                              className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {refundingTransactionId === transaction._id
                                ? "Processing..."
                                : "Refund"}
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">-
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
            <p className="text-sm text-slate-500">
              Showing {adminTransactions.length} record(s) on this page
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => loadAdminTransactions(transactionsPage - 1)}
                disabled={transactionsLoading || transactionsPage <= 1}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <button
                onClick={() => loadAdminTransactions(transactionsPage + 1)}
                disabled={transactionsLoading || transactionsPage >= transactionsTotalPages}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {/* CUSTOMERS & WALLETS */}
        <div
          id="customers-wallets"
          className={`scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm ${activeSection === "customers-wallets" ? "" : "hidden"}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-blue-600">
                Operations / Customer Management
              </p>
              <h2 className="mt-2 text-2xl font-bold">
                Customers & Wallets
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                View registered AbuPay customers and their current wallet balances.
              </p>
            </div>

            <button
              type="button"
              onClick={() => loadAdminCustomers(customersPage)}
              disabled={customersLoading}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              {customersLoading ? "Refreshing..." : "Refresh Customers"}
            </button>
          </div>

          <div className="mt-6 flex flex-wrap items-end gap-3">
            <div className="min-w-[280px] flex-1">
              <label className="text-sm font-medium text-slate-700">
                Search customers
              </label>
              <input
                type="text"
                value={customerSearch}
                onChange={(event) => setCustomerSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") loadAdminCustomers(1);
                }}
                placeholder="Name, email or phone"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <button
              type="button"
              onClick={() => loadAdminCustomers(1)}
              disabled={customersLoading}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Search
            </button>

            <button
              type="button"
              onClick={() => {
                setCustomerSearch("");
                loadAdminCustomers(1, "");
              }}
              disabled={customersLoading}
              className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              Clear
            </button>
          </div>

          <div className="mt-5">
            <div className="w-full max-w-xs rounded-xl border border-slate-200 bg-slate-50 p-5">
              <p className="text-sm font-semibold text-slate-500">
                Total Customers
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {customersTotal}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Registered AbuPay customer accounts
              </p>
            </div>
          </div>

          {customersError && (
            <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {customersError}
            </div>
          )}

          <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold text-slate-600">
                    Customer
                  </th>
                  <th className="px-5 py-3 text-left font-semibold text-slate-600">
                    Phone
                  </th>
                  <th className="px-5 py-3 text-left font-semibold text-slate-600">
                    Verification
                  </th>
                  <th className="px-5 py-3 text-right font-semibold text-slate-600">
                    Wallet Balance
                  </th>
                  <th className="px-5 py-3 text-left font-semibold text-slate-600">
                    Wallet
                  </th>
                  <th className="px-5 py-3 text-left font-semibold text-slate-600">
                    Registered
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 bg-white">
                {customersLoading && adminCustomers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-slate-500"
                    >
                      Loading customers...
                    </td>
                  </tr>
                ) : adminCustomers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-slate-500"
                    >
                      No customers found.
                    </td>
                  </tr>
                ) : (
                  adminCustomers.map((customer) => (
                    <tr key={customer._id} className="hover:bg-slate-50">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">
                          {customer.name}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {customer.email}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-slate-700">
                        {customer.phone || "-"}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            customer.isVerified
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {customer.isVerified ? "Verified" : "Unverified"}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right font-bold text-slate-900">
                        {formatMoney(customer.wallet.balance)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            customer.wallet.exists
                              ? "bg-blue-100 text-blue-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {customer.wallet.exists ? "Active" : "No wallet"}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {new Date(customer.createdAt).toLocaleDateString("en-NG")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">
              Showing {adminCustomers.length} customer(s) on this page
              {customersTotal > 0 ? ` of ${customersTotal}` : ""}
            </p>

            <div className="flex items-center gap-3">
              <span className="text-sm text-slate-500">
                Page {customersPage} of {customersTotalPages}
              </span>

              <button
                type="button"
                onClick={() => loadAdminCustomers(customersPage - 1)}
                disabled={customersLoading || customersPage <= 1}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>

              <button
                type="button"
                onClick={() => loadAdminCustomers(customersPage + 1)}
                disabled={
                  customersLoading || customersPage >= customersTotalPages
                }
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
        {/* ABUPAY DATA PLAN PRICING */}
        {/* PROVIDERS & INTEGRATIONS */}
        <div
          id="admin-providers"
          className={`scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm ${activeSection === "admin-providers" ? "" : "hidden"}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-blue-600">
                Admin / Service Routing
              </p>
              <h2 className="mt-2 text-2xl font-bold">
                Providers & Integrations
              </h2>
              <p className="mt-2 max-w-3xl text-sm text-slate-500">
                Control which enabled provider processes AbuPay Airtime and Data
                services. Provider routing is internal and is not shown to customers.
              </p>
            </div>

            <button
              type="button"
              onClick={() => loadAdminProviders()}
              disabled={adminProvidersLoading}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {adminProvidersLoading ? "Refreshing..." : "Refresh Providers"}
            </button>
          </div>

          {adminProvidersError && (
            <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {adminProvidersError}
            </div>
          )}

          {adminProvidersMessage && (
            <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              {adminProvidersMessage}
            </div>
          )}

          {adminProvidersLoading && adminProviders.length === 0 ? (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-500">
              Loading providers...
            </div>
          ) : adminProviders.length === 0 ? (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-500">
              No providers are currently configured.
            </div>
          ) : (
            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              {adminProviders.map((provider) => {
                const airtimeSaving =
                  adminProvidersSaving === `${provider.key}:airtime`;

                const dataSaving =
                  adminProvidersSaving === `${provider.key}:data`;

                return (
                  <div
                    key={provider.key}
                    className="rounded-xl border border-slate-200 p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900">
                          {provider.displayName}
                        </h3>
                        <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-400">
                          {provider.key}
                        </p>
                      </div>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          provider.active
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {provider.active ? "Enabled" : "Disabled"}
                      </span>
                    </div>

                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg bg-slate-50 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-700">
                            Airtime
                          </span>

                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                              provider.activeForAirtime
                                ? "bg-blue-100 text-blue-700"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {provider.activeForAirtime
                              ? "ACTIVE"
                              : provider.supportsAirtime
                                ? "Available"
                                : "Not Supported"}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setActiveAdminProvider(provider.key, "airtime")
                          }
                          disabled={
                            !provider.active ||
                            !provider.supportsAirtime ||
                            provider.activeForAirtime ||
                            adminProvidersSaving !== null
                          }
                          className="mt-4 w-full rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                        >
                          {airtimeSaving
                            ? "Switching..."
                            : provider.activeForAirtime
                              ? "Active Airtime Provider"
                              : "Use for Airtime"}
                        </button>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-700">
                            Data
                          </span>

                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                              provider.activeForData
                                ? "bg-blue-100 text-blue-700"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {provider.activeForData
                              ? "ACTIVE"
                              : provider.supportsData
                                ? "Available"
                                : "Not Supported"}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setActiveAdminProvider(provider.key, "data")
                          }
                          disabled={
                            !provider.active ||
                            !provider.supportsData ||
                            provider.activeForData ||
                            adminProvidersSaving !== null
                          }
                          className="mt-4 w-full rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                        >
                          {dataSaving
                            ? "Switching..."
                            : provider.activeForData
                              ? "Active Data Provider"
                              : "Use for Data"}
                        </button>
                      </div>
                    </div>

                    {!provider.active && (
                      <p className="mt-4 text-xs text-slate-500">
                        This integration is currently disabled and cannot be selected
                        until it has been configured and verified.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div
          id="admin-airtime-pricing"
          className={`scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm ${
            activeSection === "admin-airtime-pricing" ? "" : "hidden"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-blue-600">
                Admin / Finance & Control
              </p>
              <h2 className="mt-2 text-2xl font-bold">
                AbuPay Airtime Pricing
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                Read-only view of recorded Airtime revenue, provider costs
                and gross profit. Missing provider costs are never treated
                as zero.
              </p>
            </div>
            <button
              type="button"
              onClick={loadFinancialData}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50"
            >
              Refresh Airtime Figures
            </button>
          </div>

          {/* Provider-specific Airtime discount configuration */}
          <div className="mt-8 rounded-2xl border border-blue-200 bg-blue-50/40 p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Provider Discount Configuration
                </h3>
                <p className="mt-1 max-w-3xl text-sm text-slate-600">
                  Configure the expected discount independently for each
                  Airtime provider and network. These rates estimate provider
                  cost and gross profit; they do not increase or change the
                  customer's Airtime face value.
                </p>
              </div>

              <button
                type="button"
                onClick={loadAdminAirtimePricing}
                disabled={airtimePricingLoading}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {airtimePricingLoading ? "Refreshing..." : "Refresh Discounts"}
              </button>
            </div>

            {airtimePricingError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {airtimePricingError}
              </div>
            )}

            {airtimePricingMessage && (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                {airtimePricingMessage}
              </div>
            )}

            {airtimePricingLoading && airtimePricingProviders.length === 0 ? (
              <p className="mt-5 text-sm text-slate-500">
                Loading configured Airtime providers...
              </p>
            ) : airtimePricingProviders.length === 0 ? (
              <p className="mt-5 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
                No providers supporting Airtime were returned. Refresh or check
                the provider configuration.
              </p>
            ) : (
              <div className="mt-5 grid gap-4 xl:grid-cols-2">
                {airtimePricingProviders.map((provider) => (
                  <div
                    key={provider.key}
                    className="rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-slate-900">
                          {provider.displayName}
                        </h4>
                        <p className="mt-1 text-xs text-slate-500">
                          Provider key: {provider.key}
                        </p>
                      </div>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          provider.configured
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {provider.configured ? "Settings saved" : "Not configured"}
                      </span>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {(["mtn", "airtel", "glo", "9mobile"] as AirtimeNetwork[]).map(
                        (network) => (
                          <label
                            key={network}
                            className="block"
                          >
                            <span className="mb-1.5 block text-sm font-medium text-slate-700">
                              {network.toUpperCase()} discount (%)
                            </span>

                            <div className="relative">
                              <input
                                type="number"
                                min="0"
                                max="100"
                                step="0.01"
                                inputMode="decimal"
                                placeholder="Not configured"
                                value={
                                  airtimePricingDrafts[provider.key]?.[network] ?? ""
                                }
                                onChange={(event) =>
                                  setAirtimePricingDrafts((current) => ({
                                    ...current,
                                    [provider.key]: {
                                      ...(current[provider.key] || {
                                        mtn: "",
                                        airtel: "",
                                        glo: "",
                                        "9mobile": "",
                                      }),
                                      [network]: event.target.value,
                                    },
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-9 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                              />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                                %
                              </span>
                            </div>
                          </label>
                        )
                      )}
                    </div>

                    <p className="mt-4 text-xs leading-5 text-slate-500">
                      Leave a network blank if its discount is unknown.
                      Enter 0 if the provider gives no discount for that network.
                    </p>

                    <button
                      type="button"
                      onClick={() => saveAdminAirtimePricing(provider.key)}
                      disabled={
                        airtimePricingSaving !== null ||
                        airtimePricingLoading
                      }
                      className="mt-5 w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {airtimePricingSaving === provider.key
                        ? "Saving..."
                        : `Save ${provider.displayName} Discounts`}
                    </button>
                  </div>
                ))}
              </div>
            )}

            <p className="mt-5 rounded-lg bg-white p-3 text-xs leading-5 text-slate-500">
              Important: configured discounts are estimates, not confirmed
              provider charges. Actual gross profit must be calculated from
              the verified provider debit after a completed transaction.
              Saving these settings does not change customer purchase prices,
              provider selection, or existing transactions.
            </p>
          </div>
          {!financialData ? (
            <p className="mt-6 text-sm text-slate-500">
              Financial data is not available. Refresh the dashboard to load
              the latest figures.
            </p>
          ) : (
            <>
              <div className="mt-6 grid gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                  <p className="text-sm font-medium text-slate-500">
                    Airtime Revenue
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
{formatMoney(financialData.airtime.revenue)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {financialData.airtime.transactions} recorded sales
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                  <p className="text-sm font-medium text-slate-500">
                    Recorded Provider Costs
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
{formatMoney(financialData.airtime.providerCost)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {financialData.airtime.knownCostTransactions} sales with
                    recorded costs
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                  <p className="text-sm font-medium text-slate-500">
                    {financialData.airtime.grossProfit !== null
                      ? "Confirmed Gross Profit"
                      : "Recorded Gross Profit (Provisional)"}
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
{formatMoney(financialData.airtime.grossProfit ?? financialData.airtime.recordedGrossProfit)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Revenue less recorded Airtime provider costs
                  </p>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-slate-200 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-semibold text-slate-900">
                    Airtime Cost Reconciliation
                  </h3>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      financialData.airtime.reconciliationComplete
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {financialData.airtime.reconciliationComplete
                      ? "Reconciled"
                      : "Provisional"}
                  </span>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-sm text-slate-500">
                      Transactions with known provider costs
                    </p>
                    <p className="mt-1 text-xl font-bold">
                      {financialData.airtime.knownCostTransactions}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-slate-500">
                      Transactions with unavailable provider costs
                    </p>
                    <p className="mt-1 text-xl font-bold">
                      {financialData.airtime.unknownCostTransactions}
                    </p>
                  </div>
                </div>

                                {financialData.airtime.missingSalesTransactions > 0 && (
                  <p className="mt-4 text-sm text-amber-700">
                    {financialData.airtime.missingSalesTransactions} successful
                    Airtime transaction(s) have no matching Airtime sales ledger
                    entry.
                  </p>
                )}

                {financialData.airtime.unknownCostTransactions > 0 && (
                  <p className="mt-4 text-sm text-amber-700">
                    {financialData.airtime.unknownCostTransactions} Airtime
                    sale(s) have no recorded provider cost.
                  </p>
                )}

                {!financialData.airtime.reconciliationComplete &&
                  financialData.airtime.missingSalesTransactions === 0 &&
                  financialData.airtime.unknownCostTransactions === 0 && (
                    <p className="mt-4 text-sm text-amber-700">
                      Airtime reconciliation is incomplete. Check the backend
                      reconciliation records before treating gross profit as confirmed.
                    </p>
                  )}

                {financialData.airtime.reconciliationComplete && (
                  <p className="mt-4 text-sm text-emerald-700">
                    Airtime sales and recorded provider costs are reconciled
                    for the selected reporting period.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <div id="admin-data-pricing" className={`scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm ${activeSection === "admin-data-pricing" ? "" : "hidden"}`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-blue-600">Admin / Service Configuration</p>
              <h2 className="mt-2 text-2xl font-bold">AbuPay Data Plan Pricing</h2>
              <p className="mt-2 text-sm text-slate-500">
                Provider buying costs and customer selling prices are separate. Provider buying costs are informational and do not automatically change customer prices.
              </p>
            </div>
            <button
              onClick={loadDataPricing}
              disabled={pricingLoading}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              {pricingLoading ? "Loading..." : "Refresh plans"}
            </button>
          </div>

          {pricingError && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {pricingError}
            </p>
          )}
          {pricingMessage && (
            <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              {pricingMessage}
            </p>
          )}
          {mappingError && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {mappingError}
            </p>
          )}
          {mappingMessage && (
            <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              {mappingMessage}
            </p>
          )}

          {pricingLoading && pricingPlans.length === 0 && (
            <p className="mt-6 text-sm text-slate-500">Loading mapped plans...</p>
          )}

          {!pricingLoading && pricingPlans.length === 0 && !pricingError && (
            <p className="mt-6 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              No mapped data plans were returned. No plans have been created automatically. Check the provider catalogue and plan mappings before setting prices.
            </p>
          )}

          <details className="mt-6 rounded-xl border border-blue-200 bg-blue-50/40">
            <summary className="cursor-pointer px-5 py-4 font-bold text-slate-900">
              Bulk Catalogue Manager - expand to manage provider catalogues
            </summary>
            <div className="border-t border-blue-200 p-5">
          <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50/40 p-5">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Bulk Catalogue Manager
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Load a live VTpass or BigiSub catalogue, select multiple plans, and either create new AbuPay products or switch existing AbuPay products to the selected provider.
              </p>
            </div>

            {bulkError && (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {bulkError}
              </p>
            )}

            {bulkMessage && (
              <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                {bulkMessage}
              </p>
            )}

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <label className="text-sm font-medium text-slate-700">
                Provider
                <select
                  value={bulkProvider}
                  onChange={(event) => {
                    setBulkProvider(event.target.value);
                    setBulkCatalogue([]);
                    setBulkSelectedCodes({});
                    setBulkCosts({});
                    setBulkSellingPrices({});
                    setBulkDataPlanIds({});
                    setBulkCostConfirmed(false);
                    setBulkError("");
                    setBulkMessage("");
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2"
                >
                  <option value="">Select provider</option>
                  {pricingProviders.map((provider) => (
                    <option key={provider.key} value={provider.key}>
                      {provider.displayName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-medium text-slate-700">
                Network
                <select
                  value={bulkNetwork}
                  onChange={(event) => {
                    setBulkNetwork(event.target.value);
                    setBulkCatalogue([]);
                    setBulkSelectedCodes({});
                    setBulkCosts({});
                    setBulkSellingPrices({});
                    setBulkDataPlanIds({});
                    setBulkCostConfirmed(false);
                    setBulkError("");
                    setBulkMessage("");
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2"
                >
                  <option value="mtn">MTN</option>
                  <option value="airtel">Airtel</option>
                  <option value="glo">Glo</option>
                  <option value="9mobile">9mobile</option>
                </select>
              </label>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={loadBulkProviderCatalogue}
                  disabled={bulkLoading || !bulkProvider}
                  className="w-full rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {bulkLoading ? "Loading catalogue..." : "Load live catalogue"}
                </button>
              </div>
            </div>

            {bulkCatalogue.length > 0 && (
              <div className="mt-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-800">
                    Live catalogue - {bulkCatalogue.length} plan(s)
                  </p>
                  <p className="text-xs text-slate-500">
                    Select only the plans you want AbuPay to offer.
                  </p>
                </div>

                <div className="max-h-[620px] space-y-3 overflow-y-auto pr-1">
                  {bulkCatalogue.map((item) => {
                    const selected = bulkSelectedCodes[item.code] === true;
                    const existingDataPlanId = bulkDataPlanIds[item.code] || "";
                    const matchingPlans = pricingPlans.filter(
                      (plan) =>
                        plan.network.toLowerCase() === bulkNetwork.toLowerCase()
                    );

                    return (
                      <div
                        key={item.code}
                        className="rounded-xl border border-slate-200 bg-white p-4"
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={(event) =>
                              setBulkSelectedCodes((previous) => ({
                                ...previous,
                                [item.code]: event.target.checked,
                              }))
                            }
                            className="mt-1 h-4 w-4"
                          />

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="font-semibold text-slate-900">
                                  {item.name}
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  Provider code: {item.code}
                                  {item.validity ? ` - ${item.validity}` : ""}
                                </p>
                              </div>

                              <div className="text-right">
  <p className="text-xs text-slate-500">
    Provider buying cost
  </p>
  <p className="font-semibold text-emerald-700">
    {item.providerCost != null
      ? `${formatMoney(item.providerCost)}`
      : "Not supplied"}
  </p>
  <p className="mt-2 text-xs text-slate-500">
    Catalogue retail amount (informational only)
  </p>
  <p className="font-semibold text-slate-800">
    {item.catalogueAmount != null
      ? `${formatMoney(item.catalogueAmount)}`
      : "Not supplied"}
  </p>
</div>
                            </div>

                            {selected && (
                              <div className="mt-4 grid gap-4 lg:grid-cols-3">
                                <label className="text-sm font-medium text-slate-700">
                                  AbuPay product
                                  <select
                                    value={existingDataPlanId}
                                    onChange={(event) =>
                                      setBulkDataPlanIds((previous) => ({
                                        ...previous,
                                        [item.code]: event.target.value,
                                      }))
                                    }
                                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2"
                                  >
                                    <option value="">
                                      Create new: {item.name} {item.validity ? ` - ${item.validity}` : ""}
                                    </option>
                                    {matchingPlans.map((plan) => (
                                      <option key={plan.id} value={plan.id}>
                                        {plan.name} - {formatMoney(plan.sellingPrice)}
                                        {plan.validity
                                          ? ` - ${plan.validity}`
                                          : ""}
                                      </option>
                                    ))}
                                  </select>
                                </label>

                                <label className="text-sm font-medium text-slate-700">
                                  Verified provider buying cost
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={bulkCosts[item.code] || ""}
                                    onChange={(event) =>
                                      setBulkCosts((previous) => ({
                                        ...previous,
                                        [item.code]: event.target.value,
                                      }))
                                    }
                                    placeholder={
                                      item.providerCost != null
                                        ? `Live cost: ${formatMoney(item.providerCost)}`
                                        : "Enter verified buying cost"
                                    }
                                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2"
                                  />
                                </label>

                                {existingDataPlanId ? (
  <div className="text-sm font-medium text-slate-700">
    Existing Customer selling price (NGN)
    <p className="mt-1 rounded-lg border border-slate-200 bg-slate-50 p-2 font-semibold text-slate-900">
      {formatMoney(pricingPlans.find((plan) => plan.id === existingDataPlanId)?.sellingPrice || 0)}
    </p>
  </div>
) : (
  <label className="text-sm font-medium text-slate-700">
    AbuPay selling price
    <input
      type="number"
      min="0.01"
      step="0.01"
      value={bulkSellingPrices[item.code] || ""}
      onChange={(event) =>
        setBulkSellingPrices((previous) => ({
          ...previous,
          [item.code]: event.target.value,
        }))
      }
      placeholder="Enter customer price"
      className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2"
    />
  </label>
)}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <label className="mt-5 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <input
                    type="checkbox"
                    checked={bulkCostConfirmed}
                    onChange={(event) =>
                      setBulkCostConfirmed(event.target.checked)
                    }
                    className="mt-1 h-4 w-4"
                  />
                  <span>
                    I confirm that the provider buying costs entered above have been verified. Provider buying costs are reference values only and are not automatically treated as AbuPay buying costs or customer selling prices.
                  </span>
                </label>

                <button
                  type="button"
                  onClick={saveBulkProviderMappings}
                  disabled={
                    bulkSaving ||
                    !bulkCostConfirmed ||
                    !Object.values(bulkSelectedCodes).some(Boolean)
                  }
                  className="mt-4 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {bulkSaving
                    ? "Saving selected plans..."
                    : "Save selected plans"}
                </button>
              </div>
            )}
          </div>

            </div>
          </details>
          {pricingPlans.length > 0 && (
            <div className="mt-6 space-y-4">
              {pricingPlans.map((plan) => {
                const draft = pricingDrafts[plan.id];
                const selling = Number(draft?.sellingPrice);
                const sellingValid = Boolean(
                  draft &&
                  draft.sellingPrice.trim() !== "" &&
                  Number.isFinite(selling) &&
                  selling > 0
                );

                const providerMappings = (plan.providerMappings || []).filter(
                  (mapping) => Boolean(mapping.provider?.key && mapping.providerPlan)
                );

                const providerCostRows = providerMappings.map((mapping) => {
                  const providerKey = mapping.provider!.key!;
                  const rawCost =
                    providerCostDrafts[plan.id]?.[providerKey] ??
                    (mapping.providerCost === null
                      ? ""
                      : String(mapping.providerCost));
                  const cost = Number(rawCost);
                  const costValid =
                    rawCost.trim() !== "" &&
                    Number.isFinite(cost) &&
                    cost >= 0;
                  const profit =
                    sellingValid && costValid ? selling - cost : null;
                  const grossMargin =
                    profit !== null && selling > 0
                      ? (profit / selling) * 100
                      : null;
                  const markup =
                    profit !== null && cost > 0
                      ? (profit / cost) * 100
                      : null;

                  return {
                    mapping,
                    providerKey,
                    rawCost,
                    cost,
                    costValid,
                    profit,
                    grossMargin,
                    markup,
                    belowCost: profit !== null && profit <= 0,
                  };
                });

                return (
                  <details key={plan.id} className="rounded-xl border border-slate-200 bg-white p-4">
                    <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-slate-900">{plan.name}</h3>
                        <p className="mt-1 text-sm text-slate-500">
                          {plan.network.toUpperCase()}  |  {plan.dataType}
                          {plan.validity ? `  |  ${plan.validity}` : ""}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Mapped providers: {providerMappings.length}
                          {" | "}Customer selling price:{" "}
                          <strong>
                            {sellingValid ? formatMoney(selling) : "Not set"}
                          </strong>
                        </p>
                      </div>
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        plan.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                      }`}>
                        {plan.active ? "Enabled" : "Disabled"}
                      </span>
                    </summary>

                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <label className="block text-sm">
                        <span className="mb-1 block font-medium text-slate-700">
                          Shared customer selling price (NGN)
                        </span>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={draft?.sellingPrice ?? String(plan.sellingPrice)}
                          onChange={(event) =>
                            setPricingDrafts((previous) => ({
                              ...previous,
                              [plan.id]: {
                                sellingPrice: event.target.value,
                                providerCost:
                                  previous[plan.id]?.providerCost ??
                                  (plan.providerCost === null
                                    ? ""
                                    : String(plan.providerCost)),
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2"
                        />
                        <span className="mt-1 block text-xs text-slate-500">
                          One AbuPay customer price shared by all mapped providers.
                        </span>
                      </label>

                      <div className="rounded-lg bg-slate-50 p-3">
                        <span className="block text-sm text-slate-600">
                          Provider mappings
                        </span>
                        <p className="mt-1 text-lg font-bold">
                          {providerMappings.length}
                        </p>
                        <span className="text-xs text-slate-500">
                          Each provider retains its own plan and buying cost.
                        </span>
                      </div>
                    </div>

                    <div className="mt-5 space-y-3">
                      <h4 className="text-sm font-bold text-slate-900">
                        Provider-specific buying costs and profitability
                      </h4>

                      {providerCostRows.length === 0 && (
                        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                          No provider mapping is configured for this AbuPay plan. Add a provider mapping below before updating a provider cost.
                        </p>
                      )}

                      {providerCostRows.map((row) => (
                        <div
                          key={row.providerKey}
                          className="rounded-xl border border-slate-200 p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h5 className="font-semibold text-slate-900">
                                {row.mapping.provider?.displayName || row.providerKey}
                              </h5>
                              <p className="mt-1 text-xs text-slate-500">
                                {row.mapping.providerPlan?.name}{" "}
                                | Code: {row.mapping.providerPlan?.code}
                              </p>
                            </div>
                            <span className={`rounded-full px-2 py-1 text-xs font-semibold ${
                              row.mapping.providerPlan?.active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}>
                              {row.mapping.providerPlan?.active ? "Provider plan active" : "Provider plan inactive"}
                            </span>
                          </div>

                          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <label className="block text-sm">
                              <span className="mb-1 block text-slate-600">
                                Buying cost (NGN)
                              </span>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={row.rawCost}
                                onChange={(event) =>
                                  setProviderCostDrafts((previous) => ({
                                    ...previous,
                                    [plan.id]: {
                                      ...(previous[plan.id] || {}),
                                      [row.providerKey]: event.target.value,
                                    },
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                              />
                            </label>

                            <div className="rounded-lg bg-slate-50 p-3">
                              <span className="block text-xs text-slate-500">
                                Expected profit per sale
                              </span>
                              <p className="mt-1 font-bold">
                                {row.profit !== null
                                  ? formatMoney(row.profit)
                                  : "Unavailable"}
                              </p>
                            </div>

                            <div className="rounded-lg bg-slate-50 p-3">
                              <span className="block text-xs text-slate-500">
                                Gross margin
                              </span>
                              <p className="mt-1 font-bold">
                                {row.grossMargin !== null
                                  ? `${row.grossMargin.toFixed(2)}%`
                                  : "Unavailable"}
                              </p>
                              <span className="text-xs text-slate-500">
                                Markup: {row.markup !== null
                                  ? `${row.markup.toFixed(2)}%`
                                  : "N/A"}
                              </span>
                            </div>

                            <div className="flex items-end">
                              <button
                                type="button"
                                onClick={() => saveProviderCost(plan, row.providerKey)}
                                disabled={
                                  pricingSaving !== null ||
                                  !row.costValid
                                }
                                className="w-full rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                              >
                                {pricingSaving === `${plan.id}-${row.providerKey}-cost`
                                  ? "Saving cost..."
                                  : "Save this provider cost"}
                              </button>
                            </div>
                          </div>

                          {row.belowCost && (
                            <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                              Warning: The shared customer selling price is at or below this provider's buying cost. Purchases through this mapping will remain restricted by the existing backend profit check.
                            </p>
                          )}

                          {!row.costValid && (
                            <p className="mt-2 text-xs text-amber-700">
                              Enter a valid buying cost to calculate profitability for this provider.
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="mt-4">
                      {!sellingValid && (
                        <p className="text-xs text-amber-700">
                          Enter a valid customer selling price before saving.
                        </p>
                      )}
                    </div>
                    {/* Provider mapping */}
                    <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                      <h3 className="text-sm font-bold text-slate-900">Provider mapping</h3>
                      <p className="mt-1 text-xs text-slate-600">
                        Select a provider, load its catalogue, choose the exact plan and confirm the actual buying cost.
                      </p>

                      <div className="mt-3 flex flex-col gap-3">
                        <label className="text-sm font-medium text-slate-700">
                          Provider
                          <select
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2"
                            value={mappingProviderDrafts[plan.id] ?? ""}
                            onChange={(event) => {
                              const nextProvider = event.target.value;
                              setMappingProviderDrafts((previous) => ({
                                ...previous,
                                [plan.id]: nextProvider,
                              }));
                              setMappingCatalogues((previous) => ({
                                ...previous,
                                [plan.id]: [],
                              }));
                              setMappingSelectedCodes((previous) => ({
                                ...previous,
                                [plan.id]: "",
                              }));
                              setMappingCosts((previous) => ({
                                ...previous,
                                [plan.id]: "",
                              }));
                              setMappingCostConfirmed((previous) => ({
                                ...previous,
                                [plan.id]: false,
                              }));
                              setMappingError("");
                              setMappingMessage("");
                            }}
                          >
                            <option value="">Select provider</option>
                            {pricingProviders.map((provider) => (
                              <option key={provider.key} value={provider.key}>
                                {provider.displayName}
                              </option>
                            ))}
                          </select>
                        </label>

                        <button
                          type="button"
                          onClick={() => loadProviderCatalogue(plan)}
                          disabled={!mappingProviderDrafts[plan.id] || mappingLoading !== null}
                          className="self-start rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm font-semibold text-blue-700 disabled:opacity-50"
                        >
                          {mappingLoading === plan.id ? "Loading catalogue..." : "Load live catalogue"}
                        </button>

                        {mappingCatalogues[plan.id] !== undefined && (
                          <label className="text-sm font-medium text-slate-700">
                            Provider plan
                            <select
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2"
                              value={mappingSelectedCodes[plan.id] ?? ""}
                              onChange={(event) =>
                                setMappingSelectedCodes((previous) => ({
                                  ...previous,
                                  [plan.id]: event.target.value,
                                }))
                              }
                            >
                              <option value="">Select exact catalogue plan</option>
                              {mappingCatalogues[plan.id].map((item) => (
                                <option key={item.code} value={item.code}>
                                  {item.name}  |  {item.code}
                                  {item.validity ? `  |  ${item.validity}` : ""}
                                  {item.catalogueAmount != null
                                    ? `catalogue amount ${formatMoney(item.catalogueAmount)}`
                                    : ""}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}

                        <label className="text-sm font-medium text-slate-700">
                          Verified Provider buying cost (NGN)
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={mappingCosts[plan.id] ?? ""}
                            onChange={(event) => {
                              setMappingCosts((previous) => ({
                                ...previous,
                                [plan.id]: event.target.value,
                              }));
                              setMappingCostConfirmed((previous) => ({
                                ...previous,
                                [plan.id]: false,
                              }));
                            }}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2"
                            placeholder="Enter actual provider cost"
                          />
                        </label>

                        <label className="flex items-start gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={mappingCostConfirmed[plan.id] === true}
                            onChange={(event) =>
                              setMappingCostConfirmed((previous) => ({
                                ...previous,
                                [plan.id]: event.target.checked,
                              }))
                            }
                          />
                          I have verified this buying cost against the selected provider account.
                        </label>

                        <button
                          type="button"
                          onClick={() => saveProviderMapping(plan)}
                          disabled={
                            mappingSaving !== null ||
                            !mappingSelectedCodes[plan.id] ||
                            !mappingCosts[plan.id]?.trim() ||
                            !Number.isFinite(Number(mappingCosts[plan.id])) ||
                            Number(mappingCosts[plan.id]) < 0 ||
                            mappingCostConfirmed[plan.id] !== true
                          }
                          className="self-start rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                        >
                          {mappingSaving === plan.id ? "Saving mapping..." : "Save provider mapping"}
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">


                      <button
                        type="button"
                        onClick={() => saveDataPricing(plan)}
                        disabled={pricingSaving !== null || !sellingValid}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {pricingSaving === `${plan.id}-selling`
                          ? "Saving selling price..."
                          : "Save selling price"}
                      </button>

                      <button
                        onClick={() => toggleDataPlan(plan)}
                        disabled={pricingSaving !== null}
                        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
                      >
                        {plan.active ? "Disable plan" : "Enable plan"}
                      </button>
                    </div>
                  </details>
                );
              })}
            </div>
          )}
        </div>

        {/* ANNOUNCEMENTS */}
        <div id="admin-announcements" className={`scroll-mt-24 ${activeSection === "admin-announcements" ? "" : "hidden"}`}>
          <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-blue-600">Communications</p>
              <h2 className="mt-1 text-2xl font-bold">Announcements</h2>
              <p className="mt-1 text-sm text-slate-500">
                Create and manage messages displayed to AbuPay customers.
              </p>
            </div>
            <button
              onClick={() => {
                if (showAnnouncementForm) resetAnnouncementForm();
                else {
                  setShowAnnouncementForm(true);
                  setAnnouncementError("");
                }
              }}
              className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
            >
              {showAnnouncementForm ? "Cancel" : "+ New Announcement"}
            </button>
          </div>

          {showAnnouncementForm && (
            <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-xl font-bold">
                {editingAnnouncement ? "Edit Announcement" : "Create Announcement"}
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                This announcement can be displayed to AbuPay customers.
              </p>

              {announcementError && (
                <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
                  {announcementError}
                </p>
              )}

              <form onSubmit={handleAnnouncementSubmit} className="mt-5 space-y-5">
                <label className="block text-sm font-semibold">
                  Title
                  <input
                    type="text"
                    value={announcementTitle}
                    onChange={(event) => setAnnouncementTitle(event.target.value)}
                    placeholder="e.g. Welcome to AbuPay"
                    maxLength={150}
                    required
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3"
                  />
                </label>

                <label className="block text-sm font-semibold">
                  Message
                  <textarea
                    value={announcementMessage}
                    onChange={(event) => setAnnouncementMessage(event.target.value)}
                    placeholder="Enter the announcement message..."
                    maxLength={2000}
                    rows={5}
                    required
                    className="mt-2 w-full resize-none rounded-xl border border-slate-300 bg-white px-4 py-3"
                  />
                  <span className="mt-1 block text-xs text-slate-400">
                    {announcementMessage.length} / 2000 characters
                  </span>
                </label>

                <div className="grid gap-5 md:grid-cols-3">
                  <label className="block text-sm font-semibold">
                    Announcement Type
                    <select
                      value={announcementType}
                      onChange={(event) => setAnnouncementType(event.target.value as AnnouncementType)}
                      className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3"
                    >
                      <option value="INFO">Info</option>
                      <option value="SUCCESS">Success</option>
                      <option value="WARNING">Warning</option>
                      <option value="URGENT">Urgent</option>
                    </select>
                  </label>

                  <label className="block text-sm font-semibold">
                    Start Date
                    <input
                      type="date"
                      value={announcementStartDate}
                      onChange={(event) => setAnnouncementStartDate(event.target.value)}
                      className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3"
                    />
                  </label>

                  <label className="block text-sm font-semibold">
                    End Date
                    <input
                      type="date"
                      value={announcementEndDate}
                      onChange={(event) => setAnnouncementEndDate(event.target.value)}
                      className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3"
                    />
                  </label>
                </div>

                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <input
                    type="checkbox"
                    checked={announcementActive}
                    onChange={(event) => setAnnouncementActive(event.target.checked)}
                    className="h-5 w-5 rounded border-slate-300 text-blue-600"
                  />
                  <span>
                    <span className="block font-semibold">Publish announcement</span>
                    <span className="block text-sm text-slate-500">
                      Active announcements can be displayed to customers.
                    </span>
                  </span>
                </label>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={announcementSaving}
                    className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {announcementSaving
                      ? "Saving..."
                      : editingAnnouncement
                      ? "Update Announcement"
                      : "Publish Announcement"}
                  </button>
                  <button
                    type="button"
                    onClick={resetAnnouncementForm}
                    className="rounded-xl border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 p-6">
              <div>
                <h3 className="text-lg font-bold">All Announcements</h3>
                <p className="mt-1 text-sm text-slate-500">
                  {announcements.length} announcement{announcements.length === 1 ? "" : "s"}
                </p>
              </div>
              <button
                onClick={loadAnnouncements}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50"
              >
                Refresh
              </button>
            </div>

            {announcementError && (
              <p className="m-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
                {announcementError}
              </p>
            )}

            {announcementsLoading ? (
              <div className="p-10 text-center text-sm text-slate-500">Loading announcements...</div>
            ) : announcements.length === 0 ? (
              <div className="p-12 text-center">
                <h4 className="font-semibold">No announcements yet</h4>
                <p className="mt-1 text-sm text-slate-500">
                  Create your first AbuPay announcement.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {announcements.map((announcement) => (
                  <div key={announcement._id} className="p-6">
                    <div className="flex flex-col justify-between gap-5 lg:flex-row">
                      <div className="min-w-0 flex-1">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                            announcement.type === "INFO"
                              ? "bg-blue-100 text-blue-700"
                              : announcement.type === "SUCCESS"
                              ? "bg-emerald-100 text-emerald-700"
                              : announcement.type === "WARNING"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-red-100 text-red-700"
                          }`}>
                            {announcement.type}
                          </span>
                          <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                            announcement.isActive
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}>
                            {announcement.isActive ? "ACTIVE" : "INACTIVE"}
                          </span>
                        </div>

                        <h4 className="text-lg font-bold">{announcement.title}</h4>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                          {announcement.message}
                        </p>
                        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
                          <span>Created: {formatDate(announcement.createdAt)}</span>
                          {announcement.startDate && <span>Starts: {formatDate(announcement.startDate)}</span>}
                          {announcement.endDate && <span>Ends: {formatDate(announcement.endDate)}</span>}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-start gap-2">
                        <button
                          onClick={() => handleEditAnnouncement(announcement)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleToggleAnnouncement(announcement)}
                          className={`rounded-lg px-3 py-2 text-sm font-semibold ${
                            announcement.isActive
                              ? "border border-amber-200 bg-amber-50 text-amber-700"
                              : "border border-emerald-200 bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {announcement.isActive ? "Deactivate" : "Activate"}
                        </button>
                        <button
                          onClick={() => handleDeleteAnnouncement(announcement)}
                          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-100"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
      </div>
    </main>
  );
}
