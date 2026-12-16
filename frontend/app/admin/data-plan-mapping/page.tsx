
"use client";

import { useEffect, useMemo, useState } from "react";
import { formatMoney } from "@/lib/format-money";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

interface DataPricingPlan {
  id: string;
  network: string;
  dataType: string;
  name: string;
  validity: string;
  provider: {
    key?: string;
    displayName?: string;
  } | null;
  providerPlan: {
    id: string;
    name: string;
    code: string;
    active: boolean;
  } | null;
  providerCost: number | null;
  sellingPrice: number;
  expectedProfit: number | null;
  active: boolean;
  costStatus: string;
}

const money = (value: number | null | undefined) =>
  formatMoney(value, { maximumFractionDigits: 2 });

export default function DataPlanMappingPage() {
  const [plans, setPlans] = useState<DataPricingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [networkFilter, setNetworkFilter] = useState("ALL");
  const [providerFilter, setProviderFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [mappingFilter, setMappingFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const loadPlans = async (refresh = false) => {
    if (refresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const authResponse = await fetch(`${API_URL}/auth/admin-me`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      if (!authResponse.ok) {
        throw new Error(
          "Admin authentication could not be verified. Please sign in again."
        );
      }

      const response = await fetch(`${API_URL}/data-pricing/plans`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success || !Array.isArray(result.data)) {
        throw new Error(result.message || "Unable to load data plan records.");
      }

      setPlans(result.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred while loading data plans."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadPlans();
  }, []);

  const mappedPlans = useMemo(
    () => plans.filter((plan) => Boolean(plan.provider && plan.providerPlan)),
    [plans]
  );

  const unmappedPlans = useMemo(
    () => plans.filter((plan) => !plan.provider || !plan.providerPlan),
    [plans]
  );

  const networks = useMemo(
    () => [...new Set(plans.map((plan) => plan.network).filter(Boolean))].sort(),
    [plans]
  );

  const providers = useMemo(
    () =>
      [
        ...new Set(
          mappedPlans
            .map((plan) => plan.provider?.displayName || plan.provider?.key)
            .filter(Boolean)
        ),
      ].sort(),
    [mappedPlans]
  );

  const dataTypes = useMemo(
    () => [...new Set(plans.map((plan) => plan.dataType).filter(Boolean))].sort(),
    [plans]
  );

  const activeCount = plans.filter((plan) => plan.active).length;
  const inactiveCount = plans.length - activeCount;

  const priceReviewCount = mappedPlans.filter((plan) => {
    if (plan.providerCost === null || plan.providerCost === undefined) {
      return true;
    }

    return Number(plan.sellingPrice) - Number(plan.providerCost) < 0;
  }).length;

  const filteredPlans = useMemo(() => {
    const term = search.trim().toLowerCase();

    return plans.filter((plan) => {
      const isMapped = Boolean(plan.provider && plan.providerPlan);

      const matchesSearch =
        !term ||
        [
          plan.name,
          plan.network,
          plan.dataType,
          plan.validity,
          plan.provider?.displayName,
          plan.provider?.key,
          plan.providerPlan?.name,
          plan.providerPlan?.code,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term));

      const matchesNetwork =
        networkFilter === "ALL" || plan.network === networkFilter;

      const matchesProvider =
        providerFilter === "ALL" ||
        (plan.provider?.displayName || plan.provider?.key) === providerFilter;

      const matchesType =
        typeFilter === "ALL" || plan.dataType === typeFilter;

      const matchesMapping =
        mappingFilter === "ALL" ||
        (mappingFilter === "MAPPED" && isMapped) ||
        (mappingFilter === "UNMAPPED" && !isMapped);

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && plan.active) ||
        (statusFilter === "INACTIVE" && !plan.active);

      return (
        matchesSearch &&
        matchesNetwork &&
        matchesProvider &&
        matchesType &&
        matchesMapping &&
        matchesStatus
      );
    });
  }, [
    plans,
    search,
    networkFilter,
    providerFilter,
    typeFilter,
    mappingFilter,
    statusFilter,
  ]);

  const selectClass =
    "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const metricClass =
    "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

  const clearFilters = () => {
    setSearch("");
    setNetworkFilter("ALL");
    setProviderFilter("ALL");
    setTypeFilter("ALL");
    setMappingFilter("ALL");
    setStatusFilter("ALL");
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1500px] space-y-6">
        <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">
              AbuPay Admin / Products & Integrations
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              Data Plan Mapping & Catalogue
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-500">
              Review all AbuPay data products, provider assignments, recorded
              costs and customer selling prices.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/admin"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Admin Dashboard
            </a>
            <button
              type="button"
              onClick={() => void loadPlans(true)}
              disabled={loading || refreshing}
              className="inline-flex items-center justify-center rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {refreshing ? "Refreshing..." : "Refresh Data"}
            </button>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <div className={metricClass}>
            <p className="text-sm font-medium text-slate-500">Total Plans</p>
            <p className="mt-3 text-3xl font-bold tracking-tight text-slate-950">
              {plans.length}
            </p>
            <p className="mt-1 text-xs text-slate-400">All AbuPay products</p>
          </div>

          <div className={metricClass}>
            <p className="text-sm font-medium text-slate-500">Mapped Plans</p>
            <p className="mt-3 text-3xl font-bold tracking-tight text-emerald-700">
              {mappedPlans.length}
            </p>
            <p className="mt-1 text-xs text-slate-400">Linked to provider products</p>
          </div>

          <div className={metricClass}>
            <p className="text-sm font-medium text-slate-500">Unmapped Plans</p>
            <p className="mt-3 text-3xl font-bold tracking-tight text-amber-700">
              {unmappedPlans.length}
            </p>
            <p className="mt-1 text-xs text-slate-400">Awaiting provider mapping</p>
          </div>

          <div className={metricClass}>
            <p className="text-sm font-medium text-slate-500">Active Plans</p>
            <p className="mt-3 text-3xl font-bold tracking-tight text-emerald-700">
              {activeCount}
            </p>
            <p className="mt-1 text-xs text-slate-400">Enabled AbuPay plans</p>
          </div>

          <div className={metricClass}>
            <p className="text-sm font-medium text-slate-500">Inactive Plans</p>
            <p className="mt-3 text-3xl font-bold tracking-tight text-slate-600">
              {inactiveCount}
            </p>
            <p className="mt-1 text-xs text-slate-400">Currently disabled</p>
          </div>

          <div className={metricClass}>
            <p className="text-sm font-medium text-slate-500">Price Reviews</p>
            <p className="mt-3 text-3xl font-bold tracking-tight text-amber-700">
              {priceReviewCount}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Mapped plans with missing cost or negative margin
            </p>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-5 sm:px-6">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-base font-bold text-slate-950">
                  Data Plan Register
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Review mapped and unmapped products, provider assignments,
                  recorded costs and selling prices.
                </p>
              </div>
              <span className="w-fit rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
                {filteredPlans.length} of {plans.length} plans
              </span>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setNetworkFilter("ALL")}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                  networkFilter === "ALL"
                    ? "bg-slate-950 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                All Networks
              </button>
              {networks.map((network) => (
                <button
                  key={network}
                  type="button"
                  onClick={() => setNetworkFilter(network)}
                  className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                    networkFilter === network
                      ? "bg-slate-950 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {network}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/70 p-5 sm:grid-cols-2 lg:grid-cols-5">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search plan, provider or code..."
              className={selectClass}
            />

            <select
              value={providerFilter}
              onChange={(event) => setProviderFilter(event.target.value)}
              className={selectClass}
            >
              <option value="ALL">All Providers</option>
              {providers.map((provider) => (
                <option key={provider} value={provider}>
                  {provider}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              className={selectClass}
            >
              <option value="ALL">All Data Types</option>
              {dataTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>

            <select
              value={mappingFilter}
              onChange={(event) => setMappingFilter(event.target.value)}
              className={selectClass}
            >
              <option value="ALL">All Mapping Statuses</option>
              <option value="MAPPED">Mapped</option>
              <option value="UNMAPPED">Unmapped</option>
            </select>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className={selectClass}
            >
              <option value="ALL">All Plan Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6">
            <p className="text-xs text-slate-500">
              Showing{" "}
              <strong className="text-slate-800">{filteredPlans.length}</strong>{" "}
              of {plans.length} plans
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-blue-700 hover:text-blue-900"
            >
              Clear filters
            </button>
          </div>

          {loading ? (
            <div className="px-5 py-20 text-center text-sm text-slate-500">
              Loading AbuPay data plans...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1150px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-y border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-4">Plan & Validity</th>
                    <th className="px-4 py-4">Network</th>
                    <th className="px-4 py-4">Provider</th>
                    <th className="px-4 py-4">Provider Product</th>
                    <th className="px-4 py-4 text-right">Recorded Cost</th>
                    <th className="px-4 py-4 text-right">Customer Price</th>
                    <th className="px-4 py-4 text-right">Expected Profit</th>
                    <th className="px-4 py-4">Mapping</th>
                    <th className="px-5 py-4">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredPlans.map((plan) => {
                    const mapped = Boolean(plan.provider && plan.providerPlan);

                    const profit =
                      plan.providerCost === null ||
                      plan.providerCost === undefined
                        ? null
                        : Number(
                            (
                              Number(plan.sellingPrice) -
                              Number(plan.providerCost)
                            ).toFixed(2)
                          );

                    const isNegative = profit !== null && profit < 0;
                    const isBreakEven = profit === 0;
                    const providerName =
                      plan.provider?.displayName || plan.provider?.key || "—";

                    return (
                      <tr
                        key={plan.id}
                        className="transition hover:bg-slate-50/80"
                      >
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900">
                            {plan.name}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {plan.validity || "Validity not specified"}
                          </p>
                        </td>

                        <td className="px-4 py-4">
                          <p className="font-semibold text-slate-800">
                            {plan.network}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {plan.dataType}
                          </p>
                        </td>

                        <td className="px-4 py-4">
                          <span className="font-medium text-slate-700">
                            {providerName}
                          </span>
                        </td>

                        <td className="px-4 py-4">
                          <p className="font-medium text-slate-800">
                            {plan.providerPlan?.name || "—"}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            Code: {plan.providerPlan?.code || "—"}
                          </p>
                          {plan.providerPlan && !plan.providerPlan.active && (
                            <p className="mt-1 text-xs font-medium text-amber-700">
                              Provider product inactive
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-4 text-right tabular-nums text-slate-600">
                          {money(plan.providerCost)}
                        </td>

                        <td className="px-4 py-4 text-right font-semibold tabular-nums text-slate-950">
                          {money(plan.sellingPrice)}
                        </td>

                        <td className="px-4 py-4 text-right tabular-nums">
                          {profit === null ? (
                            <span className="text-xs font-medium text-amber-700">
                              Not recorded
                            </span>
                          ) : (
                            <span
                              className={`font-semibold ${
                                isNegative
                                  ? "text-red-700"
                                  : isBreakEven
                                    ? "text-slate-600"
                                    : "text-emerald-700"
                              }`}
                            >
                              {money(profit)}
                            </span>
                          )}
                          {isBreakEven && (
                            <p className="mt-1 text-[10px] text-slate-400">
                              Break-even
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          {mapped ? (
                            <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                              Mapped
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                              Unmapped
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                              plan.active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {plan.active ? "Active" : "Inactive"}
                          </span>
                          {plan.providerPlan && !plan.providerPlan.active && (
                            <p className="mt-2 text-[11px] text-amber-700">
                              Provider inactive
                            </p>
                          )}
                          {isNegative && (
                            <p className="mt-2 text-[11px] font-semibold text-red-700">
                              Review margin
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {filteredPlans.length === 0 && (
                <div className="px-5 py-16 text-center">
                  <p className="font-semibold text-slate-700">
                    No plans found
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Try changing your search or filters.
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 text-xs leading-6 text-slate-500">
          <strong className="text-slate-700">Read-only pricing register.</strong>{" "}
          Provider costs shown here are recorded values, and expected profit is
          calculated from the recorded cost and customer selling price. This
          page does not change provider mappings, costs, selling prices or plan
          activation. Use the existing Data Plan Pricing management section for
          pricing operations.
        </div>
      </div>
    </main>
  );
}
