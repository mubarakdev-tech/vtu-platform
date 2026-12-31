import axios from "axios";
import vtpassClient from "../providers/vtpass/vtpass.client";
import bigisubClient from "../providers/bigisub/bigisub.client";

const vtpassNetworks: Record<string, string> = { mtn: "mtn-data", airtel: "airtel-data", glo: "glo-data", "9mobile": "etisalat-data" };
const bigisubNetworks: Record<string, number> = { mtn: 1, glo: 2, airtel: 3, "9mobile": 4 };
const arrayAt = (value: any): any[] => {
  if (!Array.isArray(value)) throw new Error("Provider returned an unrecognized catalogue response");
  return value;
};
export const hasComparisonCatalogue = (key: string) => ["vtpass", "bigisub", "vtuagent"].includes(key);
export const fetchComparisonCatalogue = async (key: string, network: string): Promise<any[]> => {
  if (key === "vtpass") {
    const response = await vtpassClient.get("/service-variations", { params: { serviceID: vtpassNetworks[network] } });
    const content = response.data?.content;
    return arrayAt(content?.varations ?? content?.variations).map((item: any) => item && typeof item === "object" && !Array.isArray(item) ? { ...item, amount: item.variation_amount ?? item.amount } : item);
  }
  if (key === "bigisub") {
    const response = await bigisubClient.get("/vtu/data/plans/", { params: { network: bigisubNetworks[network] } });
    return arrayAt(response.data?.data).map((item: any) => item && typeof item === "object" && !Array.isArray(item) ? { ...item, variation_code: item.id, name: `${item.size ?? ""}${item.plan_volume ?? ""} - ${item.plantype ?? ""} - ${item.validity ?? ""}` } : item);
  }
  if (key === "vtuagent") {
    const apiKey = String(process.env.VTUAGENT_API_KEY || "").trim();
    if (!apiKey) throw new Error("VTUAgent API key is not configured");
    const response = await axios.get("https://api.vtuagent.com/v1/data/plans", { timeout: 20000, headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" } });
    const rows = arrayAt(response.data?.data);
    const normalize = (v: any) => String(v || "").trim().toLowerCase().replace(/^etisalat$/, "9mobile");
    // Validate the full response before selecting the requested network.
    if (rows.some(item => !item || typeof item !== "object" || Array.isArray(item) || !["mtn", "airtel", "glo", "9mobile"].includes(normalize(item.network)))) throw new Error("VTUAgent catalogue contains rows with missing or unknown networks");
    return rows.filter(item => normalize(item.network) === network);
  }
  throw new Error("No comparison-specific catalogue reader");
};
