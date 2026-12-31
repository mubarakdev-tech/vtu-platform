import axios from "axios";
import { isExplicitlyInactive } from "../../utils/provider-flags";
import { randomUUID } from "crypto";
import type {
  AirtimePurchaseRequest,
  DataPlan,
  DataPurchaseRequest,
  ProviderResponse,
} from "../provider.interface";

const API_BASE_URL = "https://api.vtuagent.com/v1";

const getClient = () => {
  const apiKey = String(process.env.VTUAGENT_API_KEY || "").trim();

  if (!apiKey) {
    throw new Error("VTUAgent API key is not configured.");
  }

  return axios.create({
    baseURL: API_BASE_URL,
    timeout: 20000,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
  });
};

const normalizeNetwork = (network: string) => {
  const value = String(network || "").trim().toLowerCase();
  if (value === "etisalat") return "9mobile";
  return value;
};

const classifyResponse = (
  body: any,
  requestId: string
): ProviderResponse => {
  const status = String(body?.status || "").trim().toLowerCase();
  const providerStatus =
    status || String(body?.status_code || "unknown");

  if (status === "successful") {
    const amount = Number(body?.data?.amount ?? body?.amount);
    return {
      success: true,
      status: "SUCCESS",
      uncertain: false,
      message: String(body?.message || "VTUAgent confirmed the data purchase."),
      data: body,
      provider: "vtuagent",
      request_id: requestId,
      providerReference: body?.platform_reference || body?.reference || requestId,
      providerStatus,
      ...(Number.isFinite(amount) && amount >= 0
        ? { providerCost: amount }
        : {}),
    };
  }

  if (status === "failed" || Number(body?.status_code) === 424) {
    return {
      success: false,
      status: "FAILED",
      uncertain: false,
      message: String(body?.message || "VTUAgent confirmed the data purchase failed."),
      data: body,
      provider: "vtuagent",
      request_id: requestId,
      providerReference: body?.platform_reference || body?.reference || requestId,
      providerStatus: "failed",
    };
  }

  return {
    success: false,
    status: "UNCERTAIN",
    uncertain: true,
    retryable: false,
    message: String(body?.message || "VTUAgent has not confirmed the data purchase."),
    data: body,
    provider: "vtuagent",
    request_id: requestId,
    providerReference: body?.platform_reference || body?.reference || requestId,
    providerStatus,
  };
};

export const createDataRequestId = () => randomUUID();

export const getDataPlans = async (
  network: string
): Promise<DataPlan[]> => {
  const client = getClient();
  const response = await client.get("/data/plans");
  const rows = Array.isArray(response.data?.data)
    ? response.data.data
    : [];

  const normalizedNetwork = normalizeNetwork(network);

  return rows
    .filter((item: any) =>
      !isExplicitlyInactive(item?.is_active) &&
      normalizeNetwork(item?.network) === normalizedNetwork &&
      String(item?.plan_id || "").trim() &&
      Number.isFinite(Number(item?.price)) &&
      Number(item.price) >= 0
    )
    .map((item: any) => ({
      name: String(item.plan_name || item.name || item.plan_id),
      variation_code: String(item.plan_id),
      amount: Number(item.price),
      provider: "vtuagent",
      raw: item,
    }));
};

export const buyData = async (
  request: DataPurchaseRequest
): Promise<ProviderResponse> => {
  const requestId = String(request.requestId || "").trim();

  if (!requestId || requestId.length > 50) {
    return {
      success: false,
      status: "UNCERTAIN",
      uncertain: true,
      retryable: false,
      message: "A persisted VTUAgent request reference is required.",
      provider: "vtuagent",
      providerStatus: "MISSING_REQUEST_REFERENCE",
    };
  }

  try {
    const response = await getClient().post("/data/purchase", {
      plan_id: request.plan,
      phone: request.phone.trim(),
      request_ref: requestId,
    });

    return classifyResponse(response.data, requestId);
  } catch (error: any) {
    const body = error?.response?.data;
    const statusCode = Number(error?.response?.status || body?.status_code);

    if (String(body?.status || "").toLowerCase() === "failed" || statusCode === 424) {
      return classifyResponse(
        { ...body, status: "failed", status_code: 424 },
        requestId
      );
    }

    // In particular, a duplicate-reference response may mean the original
    // request already exists. Keep it uncertain and resolve by the same ref.
    return {
      success: false,
      status: "UNCERTAIN",
      uncertain: true,
      retryable: false,
      message:
        "VTUAgent did not provide a definitive purchase result. The transaction must be requeried using the same reference.",
      data: body || undefined,
      provider: "vtuagent",
      request_id: requestId,
      providerStatus: statusCode ? `HTTP_${statusCode}` : "NETWORK_ERROR",
    };
  }
};

export const checkDataTransactionStatus = async (
  requestId: string
): Promise<ProviderResponse> => {
  try {
    const response = await getClient().post("/transaction/status", {
      request_ref: requestId,
    });
    return classifyResponse(response.data, requestId);
  } catch (error: any) {
    const body = error?.response?.data;
    const statusCode = Number(error?.response?.status || body?.status_code);

    if (String(body?.status || "").toLowerCase() === "failed" || statusCode === 424) {
      return classifyResponse(
        { ...body, status: "failed", status_code: 424 },
        requestId
      );
    }

    return {
      success: false,
      status: "UNCERTAIN",
      uncertain: true,
      retryable: false,
      message:
        "VTUAgent transaction status could not be confirmed. The transaction remains pending.",
      data: body || undefined,
      provider: "vtuagent",
      request_id: requestId,
      providerStatus: statusCode ? `HTTP_${statusCode}` : "REQUERY_ERROR",
    };
  }
};

export const buyAirtime = async (
  _request: AirtimePurchaseRequest
): Promise<ProviderResponse> => ({
  success: false,
  status: "FAILED",
  uncertain: false,
  message: "VTUAgent is registered for data services only in AbuPay.",
  provider: "vtuagent",
  providerStatus: "UNSUPPORTED_SERVICE",
});

export const vtuagentProvider = {
  key: "vtuagent",
  createDataRequestId,
  getDataPlans,
  buyData,
  buyAirtime,
  checkDataTransactionStatus,
};
