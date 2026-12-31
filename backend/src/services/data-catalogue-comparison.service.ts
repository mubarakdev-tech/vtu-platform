import DataPlan from "../models/dataPlan.model";
import Provider from "../models/provider.model";
import ProviderPlan from "../models/providerPlan.model";
import { registeredProviders } from "../providers/provider.registry";
import { fetchComparisonCatalogue, hasComparisonCatalogue } from "./data-catalogue-reader.service";
import { isExplicitlyDisabled, isExplicitlyInactive } from "../utils/provider-flags";

const NETWORKS = ["mtn", "airtel", "glo", "9mobile"] as const;
type PlanType = "DATA" | "SME" | "CORPORATE" | "DIRECT" | "DATA_SHARE" | "GIFTING" | "AWOOF" | "UNKNOWN";

const text = (...values: any[]): string => {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value).trim()) return String(value).trim();
  }
  return "";
};
const money = (value: any): number | null => {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(2)) : null;
};
const networkKey = (value: any): string => {
  const n = String(value || "").trim().toLowerCase().replace(/\s+/g, "");
  return ["etisalat", "9mobile", "9mob"].includes(n) ? "9mobile" : n;
};
const typeKey = (explicitValue: any, name: string): PlanType => {
  const aliases: Record<string, PlanType> = {
    DATA: "DATA", SME: "SME", SME_DATA: "SME", CORPORATE: "CORPORATE",
    CORPORATE_DATA: "CORPORATE", DIRECT: "DIRECT", DIRECT_DATA: "DIRECT",
    DATA_SHARE: "DATA_SHARE", SHARED: "DATA_SHARE", GIFTING: "GIFTING",
    GIFT: "GIFTING", AWOOF: "AWOOF",
  };
  const explicit = String(explicitValue || "").trim().toUpperCase().replace(/[ -]+/g, "_");
  const fromField = aliases[explicit] || "UNKNOWN";
  const label = String(name || "").toLowerCase().replace(/[_-]+/g, " ");
  const found = new Set<PlanType>();
  if (/\bcorporate\b/.test(label)) found.add("CORPORATE");
  if (/\bsme\b/.test(label)) found.add("SME");
  if (/\bdirect\b/.test(label)) found.add("DIRECT");
  if (/\b(?:data\s*share|shared)\b/.test(label)) found.add("DATA_SHARE");
  if (/\bgift(?:ing)?\b/.test(label)) found.add("GIFTING");
  if (/\bawoof\b/.test(label)) found.add("AWOOF");
  if (found.size > 1) return "UNKNOWN";
  const fromName = Array.from(found)[0];
  if (fromField !== "UNKNOWN" && fromField !== "DATA" && fromName && fromName !== fromField) return "UNKNOWN";
  return fromName || fromField;
};
const volumeMb = (...values: any[]): number | null => {
  const parsed = new Set<number>();
  for (const value of values) {
    const s = String(value || "").toLowerCase();
    const matches = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(tb|gb|mb|kb)\b/gi)];
    if (matches.length !== 1) continue;
    const n = Number(matches[0][1]);
    const factor = ({ tb: 1048576, gb: 1024, mb: 1, kb: 1 / 1024 } as Record<string, number>)[matches[0][2].toLowerCase()];
    if (n > 0) parsed.add(Math.round(n * factor));
  }
  if (parsed.size > 1) throw new Error("Catalogue row contains conflicting data-volume values");
  return parsed.size === 1 ? Array.from(parsed)[0] : null;
};
const validityKey = (...values: any[]): string | null => {
  for (const value of values) {
    const s = String(value || "").toLowerCase();
    if (!s) continue;
    const matches = [...s.matchAll(/\b(\d+)\s*(hours?|hrs?|hr|h|days?|d|weeks?|wks?|wk|w|months?|mo|mos|m)\b/gi)];
    if (matches.length > 1) continue;
    if (matches.length === 1) {
      const n = Number(matches[0][1]);
      const unit = matches[0][2].toLowerCase();
      if (!n) continue;
      if (/^(hour|hr|h)/.test(unit)) return n % 24 === 0 ? `${n / 24}d` : `${n}h`;
      if (/^(week|wk|w)/.test(unit)) return `${n * 7}d`;
      if (/^(month|mo|m)/.test(unit)) return `${n}mo`;
      return `${n}d`;
    }
    if (/\bdaily\b/.test(s)) return "1d";
    if (/\bweekly\b/.test(s)) return "7d";
    if (/\bmonthly\b/.test(s)) return "1mo";
  }
  return null;
};
const agree = (first: number | string | null, second: number | string | null) => first !== null && second !== null && first !== second ? "__CONFLICT__" : first ?? second;
const signature = (p: any): string | null =>
  p.network && p.volumeMb !== null && p.dataType !== "UNKNOWN" && p.validityKey && p.validityKey !== "__CONFLICT__"
    ? `${p.network}|${p.volumeMb}|${p.dataType}|${p.validityKey}` : null;
const estimate = (selling: number, cost: number | null) => {
  if (cost === null) return null;
  const profit = Number((selling - cost).toFixed(2));
  return { estimatedGrossProfit: profit, estimatedGrossMarginPercent: selling > 0 ? Number((profit / selling * 100).toFixed(2)) : null };
};

export const compareLiveDataCatalogues = async () => {
  const [providerRows, abuPayPlans] = await Promise.all([
    Provider.find({ supportsData: true }).sort({ sortOrder: 1, displayName: 1 }).lean(),
    DataPlan.find({ network: { $in: [...NETWORKS] } }).select("network dataType name validity amount active sortOrder").sort({ network: 1, sortOrder: 1, name: 1 }).lean(),
  ]);
  const providers = providerRows.map((row: any) => {
    const adapter = registeredProviders[row.key];
    const enabled = row.active === true && row.activeForData === true;
    const supported = hasComparisonCatalogue(row.key);
    return { key: String(row.key), displayName: String(row.displayName || row.key), active: row.active === true, activeForData: row.activeForData === true, enabledForCatalogue: enabled, implementationAvailable: Boolean(adapter), catalogueSupported: supported, status: !enabled ? "NOT_ENABLED_FOR_DATA" : !supported ? "NO_CATALOGUE_ADAPTER" : "PENDING", plansCount: 0, errors: [] as string[] };
  });
  const ids = providerRows.filter((r: any) => r.active === true && r.activeForData === true && hasComparisonCatalogue(r.key)).map((r: any) => r._id);
  const recordedRows = ids.length ? await ProviderPlan.find({ provider: { $in: ids } }).select("provider network providerPlanCode providerCost active").lean() : [];
  const recorded = new Map<string, any>();
  for (const r of recordedRows as any[]) recorded.set(`${r.provider}|${networkKey(r.network)}|${String(r.providerPlanCode)}`, r);
  const livePlans: any[] = [];
  const attempts: any[] = [];
  const tasks = NETWORKS.flatMap(network => providers.filter(p => p.enabledForCatalogue && p.catalogueSupported).map(provider => ({ network, provider })));
  let index = 0;
  const worker = async () => {
    while (index < tasks.length) {
      const { network, provider } = tasks[index++];
      try {
        const catalogue = await fetchComparisonCatalogue(provider.key, network);
        if (!Array.isArray(catalogue)) throw new Error("Catalogue adapter returned a non-array response");
        let skippedDisabled = 0;
        const rows = catalogue.map((item: any) => {
          if (!item || typeof item !== "object" || Array.isArray(item)) return null;
          const raw = item.raw && typeof item.raw === "object" ? item.raw : item;
          const disabled =
            isExplicitlyInactive(item.is_active) ||
            isExplicitlyDisabled(item.plan_disabled) ||
            isExplicitlyInactive(raw.is_active) ||
            isExplicitlyDisabled(raw.plan_disabled);
          if (disabled) { skippedDisabled++; return null; }
          const code = text(item.variation_code, item.code, item.plan_id, item.id, raw.variation_code, raw.plan_id, raw.id);
          const name = text(item.name, item.plan_name, item.variation_name, raw.plan_name, raw.name, code);
          if (!code) return null;
          const listedPrice = money(item.amount ?? item.variation_amount ?? item.price ?? raw.variation_amount ?? raw.price ?? raw.amount);
          if (listedPrice === null || listedPrice <= 0) return null;
          const costValue = item.corporate_amount ?? raw.corporate_amount ?? raw.provider_cost ?? raw.providerCost;
          const candidate = money(costValue);
          const validity = text(item.validity, raw.validity, raw.duration, raw.validity_period);
          const volume = volumeMb(item.size, item.plan_volume, item.volume, raw.size, raw.plan_volume, raw.volume, name);
          const dataType = typeKey(item.dataType ?? item.data_type ?? item.plantype ?? raw.data_type ?? raw.plantype, name);
          const providerRow = providerRows.find((r: any) => r.key === provider.key) as any;
          const rec = recorded.get(`${String(providerRow?._id)}|${network}|${code}`);
          return { providerKey: provider.key, providerName: provider.displayName, network, code, name, volumeMb: volume, dataType, validity, validityKey: agree(validityKey(validity), validityKey(name)), listedPrice, reportedCostCandidate: candidate, reportedCostSource: candidate === null ? null : (item.corporate_amount !== undefined || raw.corporate_amount !== undefined ? "corporate_amount" : "provider_cost"), providerCostVerified: false, active: !disabled, recordedProviderCost: rec ? money(rec.providerCost) : null, recordedCostStatus: rec ? "RECORDED_NOT_LIVE_VERIFIED" : "NOT_RECORDED", recordedProviderPlanActive: rec ? rec.active === true : null };
        }).filter(Boolean) as any[];
        const invalidRows = catalogue.length - skippedDisabled - rows.length;
        if (invalidRows) throw new Error(`Catalogue contains ${invalidRows} active or unclassified rows with missing plan codes or listed prices`);
        if (new Set(rows.map(row => row.code)).size !== rows.length) throw new Error("Catalogue contains duplicate active plan codes");
        livePlans.push(...rows);
        provider.plansCount += rows.length;
        attempts.push({ providerKey: provider.key, providerName: provider.displayName, network, status: rows.length ? "SUCCESS" : "EMPTY", plansCount: rows.length, skippedDisabled, error: null });
      } catch (error: any) {
        const message = String(error?.response?.data?.message || error?.message || "Provider catalogue request failed").slice(0, 240);
        provider.errors.push(`${network}: ${message}`);
        attempts.push({ providerKey: provider.key, providerName: provider.displayName, network, status: "FAILED", plansCount: 0, error: message });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, tasks.length) }, worker));
  for (const p of providers) {
    if (!p.enabledForCatalogue || !p.catalogueSupported) continue;
    const a = attempts.filter(x => x.providerKey === p.key);
    const success = a.filter(x => x.status === "SUCCESS").length;
    const empty = a.filter(x => x.status === "EMPTY").length;
    const failed = a.filter(x => x.status === "FAILED").length;
    p.status = failed ? (success ? "PARTIAL_FAILURE" : "FAILED") : success ? (empty ? "PARTIAL_EMPTY" : "AVAILABLE") : "EMPTY";
  }
  const matchedPlans = abuPayPlans.map((p: any) => {
    const network = networkKey(p.network);
    const target = { network, volumeMb: volumeMb(p.name), dataType: typeKey(p.dataType, p.name), validityKey: agree(validityKey(p.validity), validityKey(p.name)) };
    const sellingPrice = money(p.amount);
    const candidates = livePlans.filter(l => l.network === network && l.active).map(l => {
      const sameVolume = target.volumeMb !== null && target.volumeMb === l.volumeMb;
      const sameType = target.dataType !== "UNKNOWN" && target.dataType === l.dataType;
      const sameValidity = target.validityKey !== null && target.validityKey !== "__CONFLICT__" && target.validityKey === l.validityKey;
      const validityCompatible = target.validityKey !== "__CONFLICT__" && l.validityKey !== "__CONFLICT__" && (target.validityKey === null || l.validityKey === null || sameValidity);
      const typeCompatible = sameType || target.dataType === "UNKNOWN" || l.dataType === "UNKNOWN";
      const exact = sameVolume && sameType && sameValidity;
      const possible = sameVolume && typeCompatible && validityCompatible;
      return { ...l, match: exact ? "EXACT" : possible ? "POSSIBLE" : "NO_MATCH", matchScore: (sameVolume ? 50 : 0) + (sameType ? 25 : 0) + (sameValidity ? 25 : 0), estimatedMargin: exact && sellingPrice !== null ? estimate(sellingPrice, l.reportedCostCandidate) : null, estimatedListedPriceMargin: exact && sellingPrice !== null ? estimate(sellingPrice, l.listedPrice) : null };
    }).filter(l => l.match !== "NO_MATCH").sort((a, b) => b.matchScore - a.matchScore || (a.listedPrice ?? Infinity) - (b.listedPrice ?? Infinity));
    return { abuPayPlan: { id: String(p._id), network, dataType: String(p.dataType || "DATA"), name: String(p.name), validity: String(p.validity || ""), sellingPrice, active: p.active === true }, candidates, exactMatchCount: candidates.filter(l => l.match === "EXACT").length, possibleMatchCount: candidates.filter(l => l.match === "POSSIBLE").length };
  });
  const groups = new Map<string, any[]>();
  for (const p of livePlans.filter(p => p.active)) {
    const key = signature(p);
    if (key) groups.set(key, [...(groups.get(key) || []), p]);
  }
  const crossProviderComparisons = Array.from(groups.entries()).filter(([, group]) => new Set(group.map(p => p.providerKey)).size > 1).map(([key, group]) => ({ key, network: group[0].network, volumeMb: group[0].volumeMb, dataType: group[0].dataType, validity: group[0].validity, providers: group.slice().sort((a, b) => (a.listedPrice ?? Infinity) - (b.listedPrice ?? Infinity)), lowestListedPrice: group.reduce((lowest, p) => p.listedPrice !== null && (lowest === null || p.listedPrice < lowest) ? p.listedPrice : lowest, null as number | null), buyingCostComparisonAvailable: false }));
  return { generatedAt: new Date().toISOString(), networks: [...NETWORKS], providers, attempts, plans: livePlans, abuPayMatches: matchedPlans, crossProviderComparisons, summary: { configuredProviders: providers.length, availableProviders: new Set(attempts.filter(a => a.status === "SUCCESS").map(a => a.providerKey)).size, successfulCatalogueRequests: attempts.filter(a => a.status === "SUCCESS").length, emptyCatalogueRequests: attempts.filter(a => a.status === "EMPTY").length, failedCatalogueRequests: attempts.filter(a => a.status === "FAILED").length, livePlans: livePlans.length, exactMatches: matchedPlans.reduce((s, p) => s + p.exactMatchCount, 0), possibleMatches: matchedPlans.reduce((s, p) => s + p.possibleMatchCount, 0), crossProviderGroups: crossProviderComparisons.length }, safety: { readOnly: true, databaseUpdated: false, providerSettingsChanged: false, mappingsChanged: false, sellingPricesChanged: false, customerPlansChanged: false, historicalTransactionsChanged: false, providerCostWarning: "Reported and listed prices are unverified estimates, not confirmed buying costs or profit. Exact matches require identical volume, product category and validity. Empty catalogues do not prove provider availability." } };
};
