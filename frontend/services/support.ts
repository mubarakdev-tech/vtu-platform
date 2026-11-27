import api from "@/lib/api";

export type SupportCategory =
  | "ACCOUNT_ACCESS"
  | "VERIFICATION"
  | "WALLET_FUNDING"
  | "AIRTIME"
  | "DATA"
  | "PAYMENTS"
  | "GENERAL_COMPLAINT";

export type SupportStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "WAITING_FOR_CUSTOMER"
  | "RESOLVED"
  | "CLOSED";

export type SupportPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export interface SupportMessage {
  _id?: string;
  sender: "CUSTOMER" | "ADMIN";
  senderId: string;
  senderName: string;
  message: string;
  createdAt: string;
}

export interface SupportPerson {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
}

export interface SupportTicket {
  _id: string;
  ticketNumber: string;
  user: string | SupportPerson;
  category: SupportCategory;
  subject: string;
  transactionReference?: string | null;
  status: SupportStatus;
  priority: SupportPriority;
  assignedTo?: string | SupportPerson | null;
  messages?: SupportMessage[];
  lastMessageAt: string;
  resolvedAt?: string | null;
  closedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicketFilters {
  page?: number;
  limit?: number;
  status?: string;
  priority?: string;
  category?: string;
  search?: string;
}

export interface SupportTicketListResponse {
  success: boolean;
  tickets: SupportTicket[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
  message?: string;
}

export const createSupportTicket = async (payload: {
  category: SupportCategory;
  subject: string;
  message: string;
  transactionReference?: string;
}) => {
  const { data } = await api.post("/support", payload);
  return data;
};

export const getMySupportTickets = async (
  page = 1,
  limit = 10
): Promise<SupportTicketListResponse> => {
  const { data } = await api.get("/support", {
    params: { page, limit },
  });
  return data;
};

export const getMySupportTicket = async (ticketId: string) => {
  const { data } = await api.get(`/support/${ticketId}`);
  return data;
};

export const replyToMySupportTicket = async (
  ticketId: string,
  message: string
) => {
  const { data } = await api.post(`/support/${ticketId}/reply`, { message });
  return data;
};

export const getAdminSupportTickets = async (
  filters: SupportTicketFilters = {}
): Promise<SupportTicketListResponse> => {
  const { data } = await api.get("/admin/support", { params: filters });
  return data;
};

export const getAdminSupportTicket = async (ticketId: string) => {
  const { data } = await api.get(`/admin/support/${ticketId}`);
  return data;
};

export const replyToSupportTicketAsAdmin = async (
  ticketId: string,
  message: string
) => {
  const { data } = await api.post(`/admin/support/${ticketId}/reply`, {
    message,
  });
  return data;
};

export const updateSupportTicketStatus = async (
  ticketId: string,
  status: SupportStatus
) => {
  const { data } = await api.patch(`/admin/support/${ticketId}/status`, {
    status,
  });
  return data;
};

export const updateSupportTicketPriority = async (
  ticketId: string,
  priority: SupportPriority
) => {
  const { data } = await api.patch(`/admin/support/${ticketId}/priority`, {
    priority,
  });
  return data;
};

export const assignSupportTicket = async (
  ticketId: string,
  assignedTo: string | null
) => {
  const { data } = await api.patch(`/admin/support/${ticketId}/assign`, {
    assignedTo,
  });
  return data;
};

export interface SupportAgent {
  _id: string;
  name: string;
  email: string;
}

export const getSupportAgents = async (): Promise<{
  success: boolean;
  agents: SupportAgent[];
}> => {
  const { data } = await api.get("/admin/support/agents");
  return data;
};
