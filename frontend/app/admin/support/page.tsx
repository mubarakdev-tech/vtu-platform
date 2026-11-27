"use client";

import { useCallback, useEffect, useState } from "react";
import {
  assignSupportTicket,
  getAdminSupportTicket,
  getAdminSupportTickets,
  getSupportAgents,
  replyToSupportTicketAsAdmin,
  updateSupportTicketPriority,
  updateSupportTicketStatus,
  type SupportAgent,
  type SupportCategory,
  type SupportPriority,
  type SupportStatus,
  type SupportTicket,
  type SupportTicketFilters,
  type SupportPerson,
} from "@/services/support";

const statuses: SupportStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_CUSTOMER",
  "RESOLVED",
  "CLOSED",
];

const priorities: SupportPriority[] = [
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
];

const categories: SupportCategory[] = [
  "ACCOUNT_ACCESS",
  "VERIFICATION",
  "WALLET_FUNDING",
  "AIRTIME",
  "DATA",
  "PAYMENTS",
  "GENERAL_COMPLAINT",
];

const label = (value: string) =>
  value.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

const person = (value: string | SupportPerson | null | undefined) =>
  typeof value === "object" && value ? value : null;

const formatDate = (value?: string) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

const statusStyle = (status: SupportStatus) => {
  switch (status) {
    case "OPEN":
      return "bg-blue-100 text-blue-700";
    case "IN_PROGRESS":
      return "bg-amber-100 text-amber-700";
    case "WAITING_FOR_CUSTOMER":
      return "bg-purple-100 text-purple-700";
    case "RESOLVED":
      return "bg-green-100 text-green-700";
    case "CLOSED":
      return "bg-slate-200 text-slate-700";
  }
};

const priorityStyle = (priority: SupportPriority) => {
  switch (priority) {
    case "URGENT":
      return "text-red-700 bg-red-100";
    case "HIGH":
      return "text-orange-700 bg-orange-100";
    case "MEDIUM":
      return "text-amber-700 bg-amber-100";
    default:
      return "text-slate-600 bg-slate-100";
  }
};

export default function AdminSupportPage() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [agents, setAgents] = useState<SupportAgent[]>([]);
  const [filters, setFilters] = useState<SupportTicketFilters>({
    page: 1,
    limit: 20,
    status: "ALL",
    priority: "ALL",
    category: "ALL",
    search: "",
  });
  const [pagination, setPagination] = useState({
    page: 1,
    pages: 1,
    total: 0,
  });
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await getAdminSupportTickets(filters);

      if (!result.success) {
        throw new Error(result.message || "Unable to load support tickets.");
      }

      setTickets(result.tickets || []);
      setPagination({
        page: result.pagination?.page || 1,
        pages: result.pagination?.pages || 1,
        total: result.pagination?.total || 0,
      });
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to load support tickets."
      );
    } finally {
      setLoading(false);
    }
  }, [filters]);

  const loadAgents = useCallback(async () => {
    try {
      const result = await getSupportAgents();
      if (result.success) setAgents(result.agents || []);
    } catch {
      setAgents([]);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  const openTicket = async (ticketId: string) => {
    setDetailLoading(true);
    setError("");
    setNotice("");

    try {
      const result = await getAdminSupportTicket(ticketId);

      if (!result.success || !result.ticket) {
        throw new Error(result.message || "Unable to load ticket details.");
      }

      setSelected(result.ticket);
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to load ticket details."
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshSelected = async (ticketId: string) => {
    const result = await getAdminSupportTicket(ticketId);
    if (result.success && result.ticket) setSelected(result.ticket);
    await loadTickets();
  };

  const runAction = async (action: () => Promise<any>, successMessage: string) => {
    if (!selected) return;

    setActionLoading(true);
    setError("");
    setNotice("");

    try {
      const result = await action();

      if (result?.success === false) {
        throw new Error(result.message || "The action could not be completed.");
      }

      await refreshSelected(selected._id);
      setNotice(successMessage);
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "The action could not be completed."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const sendReply = async () => {
    if (!selected || !reply.trim() || selected.status === "CLOSED") return;

    const message = reply.trim();
    await runAction(
      () => replyToSupportTicketAsAdmin(selected._id, message),
      "Reply sent successfully."
    );
    setReply("");
  };

  const customer = person(selected?.user);
  const assigned = person(selected?.assignedTo);

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Support & Complaints
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage customer enquiries and support tickets.
            </p>
          </div>

          <a
            href="/admin"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Back to Admin Dashboard
          </a>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {notice && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {notice}
          </div>
        )}

        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-500">Total matching tickets</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {pagination.total}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-500">Tickets on this page</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {tickets.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-500">Current page</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {pagination.page} / {pagination.pages}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-500">Support administrators</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {agents.length}
            </p>
          </div>
        </div>

        <section className="mb-5 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 font-semibold text-slate-800">Find tickets</h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              value={filters.search || ""}
              onChange={(e) =>
                setFilters((current) => ({
                  ...current,
                  search: e.target.value,
                  page: 1,
                }))
              }
              placeholder="Search ticket, customer, email or reference"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 lg:col-span-2"
            />

            <select
              value={filters.status || "ALL"}
              onChange={(e) =>
                setFilters((current) => ({
                  ...current,
                  status: e.target.value,
                  page: 1,
                }))
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="ALL">All statuses</option>
              {statuses.map((item) => (
                <option key={item} value={item}>{label(item)}</option>
              ))}
            </select>

            <select
              value={filters.priority || "ALL"}
              onChange={(e) =>
                setFilters((current) => ({
                  ...current,
                  priority: e.target.value,
                  page: 1,
                }))
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="ALL">All priorities</option>
              {priorities.map((item) => (
                <option key={item} value={item}>{label(item)}</option>
              ))}
            </select>

            <select
              value={filters.category || "ALL"}
              onChange={(e) =>
                setFilters((current) => ({
                  ...current,
                  category: e.target.value,
                  page: 1,
                }))
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2 lg:col-span-1"
            >
              <option value="ALL">All categories</option>
              {categories.map((item) => (
                <option key={item} value={item}>{label(item)}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                setFilters({
                  page: 1,
                  limit: 20,
                  status: "ALL",
                  priority: "ALL",
                  category: "ALL",
                  search: "",
                })
              }
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Clear filters
            </button>

            <button
              type="button"
              onClick={() => void loadTickets()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Refresh tickets
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-5">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white xl:col-span-2">
            <div className="border-b border-slate-200 p-4">
              <h2 className="font-semibold text-slate-800">Ticket inbox</h2>
            </div>

            {loading ? (
              <p className="p-6 text-sm text-slate-500">Loading tickets...</p>
            ) : tickets.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">
                No support tickets match these filters.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {tickets.map((ticket) => {
                  const ticketCustomer = person(ticket.user);

                  return (
                    <button
                      key={ticket._id}
                      type="button"
                      onClick={() => void openTicket(ticket._id)}
                      className={`block w-full p-4 text-left transition hover:bg-slate-50 ${
                        selected?._id === ticket._id ? "bg-blue-50" : ""
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-blue-700">
                          {ticket.ticketNumber}
                        </span>
                        <span className={`rounded-full px-2 py-1 text-xs font-semibold ${statusStyle(ticket.status)}`}>
                          {label(ticket.status)}
                        </span>
                      </div>
                      <p className="mt-2 font-semibold text-slate-800">
                        {ticket.subject}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {ticketCustomer?.name || "Customer"} · {label(ticket.category)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className={`rounded-full px-2 py-1 text-xs font-semibold ${priorityStyle(ticket.priority)}`}>
                          {label(ticket.priority)}
                        </span>
                        <span className="text-xs text-slate-400">
                          {formatDate(ticket.lastMessageAt)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-200 p-3">
              <button
                type="button"
                disabled={pagination.page <= 1 || loading}
                onClick={() =>
                  setFilters((current) => ({
                    ...current,
                    page: Math.max(1, (current.page || 1) - 1),
                  }))
                }
                className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-xs text-slate-500">
                Page {pagination.page} of {pagination.pages}
              </span>
              <button
                type="button"
                disabled={pagination.page >= pagination.pages || loading}
                onClick={() =>
                  setFilters((current) => ({
                    ...current,
                    page: (current.page || 1) + 1,
                  }))
                }
                className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </section>

          <section className="min-w-0 rounded-xl border border-slate-200 bg-white xl:col-span-3">
            {!selected ? (
              <div className="p-10 text-center">
                <h2 className="font-semibold text-slate-800">
                  Ticket details
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  Select a ticket from the inbox to view its conversation and manage it.
                </p>
                {detailLoading && (
                  <p className="mt-3 text-sm text-blue-600">Loading ticket...</p>
                )}
              </div>
            ) : (
              <>
                <div className="border-b border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-blue-700">
                        {selected.ticketNumber}
                      </p>
                      <h2 className="mt-1 text-lg font-bold text-slate-900">
                        {selected.subject}
                      </h2>
                      <p className="mt-1 text-sm text-slate-500">
                        {label(selected.category)} · Created {formatDate(selected.createdAt)}
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyle(selected.status)}`}>
                      {label(selected.status)}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Customer</p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {customer?.name || "Customer"}
                      </p>
                      <p className="text-slate-600">{customer?.email || "—"}</p>
                      <p className="text-slate-600">{customer?.phone || "—"}</p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Transaction reference</p>
                      <p className="mt-1 break-all font-semibold text-slate-800">
                        {selected.transactionReference || "Not provided"}
                      </p>
                      <p className="mt-2 text-xs text-slate-500">Assigned administrator</p>
                      <p className="font-semibold text-slate-800">
                        {assigned?.name || "Unassigned"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-3">
                  <label className="text-xs font-semibold text-slate-600">
                    Status
                    <select
                      value={selected.status}
                      disabled={actionLoading}
                      onChange={(e) =>
                        void runAction(
                          () => updateSupportTicketStatus(selected._id, e.target.value as SupportStatus),
                          "Ticket status updated."
                        )
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 p-2 text-sm font-normal text-slate-800"
                    >
                      {statuses.map((item) => (
                        <option key={item} value={item}>{label(item)}</option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs font-semibold text-slate-600">
                    Priority
                    <select
                      value={selected.priority}
                      disabled={actionLoading}
                      onChange={(e) =>
                        void runAction(
                          () => updateSupportTicketPriority(selected._id, e.target.value as SupportPriority),
                          "Ticket priority updated."
                        )
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 p-2 text-sm font-normal text-slate-800"
                    >
                      {priorities.map((item) => (
                        <option key={item} value={item}>{label(item)}</option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs font-semibold text-slate-600">
                    Assign administrator
                    <select
                      value={assigned?._id || ""}
                      disabled={actionLoading}
                      onChange={(e) =>
                        void runAction(
                          () => assignSupportTicket(selected._id, e.target.value || null),
                          "Ticket assignment updated."
                        )
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 p-2 text-sm font-normal text-slate-800"
                    >
                      <option value="">Unassigned</option>
                      {agents.map((agent) => (
                        <option key={agent._id} value={agent._id}>
                          {agent.name} ({agent.email})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="space-y-4 p-4">
                  <h3 className="font-semibold text-slate-800">
                    Conversation ({selected.messages?.length || 0})
                  </h3>

                  {!selected.messages?.length ? (
                    <p className="text-sm text-slate-500">
                      No messages are available for this ticket.
                    </p>
                  ) : (
                    selected.messages.map((message, index) => (
                      <div
                        key={message._id || `${message.createdAt}-${index}`}
                        className={`max-w-[95%] rounded-xl p-4 ${
                          message.sender === "ADMIN"
                            ? "ml-auto bg-blue-50"
                            : "mr-auto bg-slate-100"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-700">
                            {message.senderName || (message.sender === "ADMIN" ? "AbuPay Support" : "Customer")}
                          </p>
                          <p className="text-xs text-slate-400">
                            {formatDate(message.createdAt)}
                          </p>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-800">
                          {message.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                <div className="border-t border-slate-200 p-4">
                  {selected.status === "CLOSED" ? (
                    <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-600">
                      This ticket is closed. Reopen it by changing its status before replying.
                    </p>
                  ) : (
                    <>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Reply to customer
                      </label>
                      <textarea
                        value={reply}
                        onChange={(e) => setReply(e.target.value)}
                        rows={4}
                        maxLength={5000}
                        placeholder="Write your response..."
                        className="w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-blue-500"
                      />
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-slate-400">
                          {reply.length}/5000 characters
                        </span>
                        <button
                          type="button"
                          disabled={!reply.trim() || actionLoading}
                          onClick={() => void sendReply()}
                          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {actionLoading ? "Sending..." : "Send Reply"}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
