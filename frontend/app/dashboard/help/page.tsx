"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Mail,
  Wallet,
  Smartphone,
  Wifi,
  CreditCard,
  HelpCircle,
  ArrowLeft,
  MessageCircle,
  Send,
  RefreshCw,
  MessageSquare,
} from "lucide-react";

import DashboardLayout from "@/components/dashboard/DashboardLayout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  createSupportTicket,
  getMySupportTickets,
  getMySupportTicket,
  replyToMySupportTicket,
  SupportCategory,
  SupportTicket,
} from "@/services/support";

const supportEmail = "assistance.abupayng@outlook.com";
const instagramUrl = "https://www.instagram.com/abupayng/";

const categories: { value: SupportCategory; label: string }[] = [
  { value: "ACCOUNT_ACCESS", label: "Account Access" },
  { value: "VERIFICATION", label: "Account Verification" },
  { value: "WALLET_FUNDING", label: "Wallet Funding" },
  { value: "AIRTIME", label: "Airtime" },
  { value: "DATA", label: "Data Purchase" },
  { value: "PAYMENTS", label: "Payments" },
  { value: "GENERAL_COMPLAINT", label: "General Complaint" },
];

const faqItems = [
  {
    question: "How do I fund my AbuPay wallet?",
    answer:
      "Go to Wallet, select the amount you want to fund, and follow the payment instructions. Your wallet will be credited after the payment is successfully verified.",
  },
  {
    question: "My wallet was debited but my purchase failed. What should I do?",
    answer:
      "Please check your transaction history first. If the transaction failed and your wallet was still debited, contact AbuPay Support with your transaction details so we can investigate.",
  },
  {
    question: "How do I buy airtime?",
    answer:
      "Open Airtime from the dashboard, select your network, enter the phone number and amount, then confirm the purchase.",
  },
  {
    question: "How do I buy data?",
    answer:
      "Open Data from the dashboard, select your network and preferred data plan, enter the phone number, and confirm the purchase.",
  },
  {
    question: "Where can I see my transactions?",
    answer:
      "Open Transactions from the dashboard to view your recent wallet and service transactions.",
  },
];

const statusLabels: Record<string, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  WAITING_FOR_CUSTOMER: "Awaiting Your Reply",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

const statusStyles: Record<string, string> = {
  OPEN: "bg-blue-100 text-blue-700",
  IN_PROGRESS: "bg-amber-100 text-amber-700",
  WAITING_FOR_CUSTOMER: "bg-purple-100 text-purple-700",
  RESOLVED: "bg-emerald-100 text-emerald-700",
  CLOSED: "bg-gray-100 text-gray-600",
};

const getErrorMessage = (error: any, fallback: string) =>
  error?.response?.data?.message || fallback;

const formatDate = (date?: string) => {
  if (!date) return "—";
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleString();
};

export default function HelpPage() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [reply, setReply] = useState("");

  const [category, setCategory] = useState<SupportCategory>("GENERAL_COMPLAINT");
  const [subject, setSubject] = useState("");
  const [transactionReference, setTransactionReference] = useState("");
  const [message, setMessage] = useState("");

  const loadTickets = useCallback(async () => {
    setLoadingTickets(true);
    try {
      const data = await getMySupportTickets(1, 20);
      setTickets(data.tickets || []);
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load your support tickets."));
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const openTicket = async (ticketId: string) => {
    setError("");
    setSuccess("");
    setLoadingDetail(true);

    try {
      const data = await getMySupportTicket(ticketId);
      setSelectedTicket(data.ticket);
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load this support conversation."));
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleCreateTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (subject.trim().length < 3 || message.trim().length < 1) {
      setError("Please enter a subject and describe the issue.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await createSupportTicket({
        category,
        subject: subject.trim(),
        message: message.trim(),
        ...(transactionReference.trim()
          ? { transactionReference: transactionReference.trim() }
          : {}),
      });

      setSubject("");
      setTransactionReference("");
      setMessage("");
      setCategory("GENERAL_COMPLAINT");
      setSuccess(data.message || "Your support ticket has been submitted.");

      await loadTickets();

      if (data.ticket?._id) {
        await openTicket(data.ticket._id);
      }
    } catch (err) {
      setError(getErrorMessage(err, "Unable to submit your support ticket."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTicket || !reply.trim()) return;

    setError("");
    setSuccess("");
    setSendingReply(true);

    try {
      const data = await replyToMySupportTicket(
        selectedTicket._id,
        reply.trim()
      );

      setSelectedTicket(data.ticket);
      setReply("");
      setSuccess(data.message || "Your reply has been sent.");
      await loadTickets();
    } catch (err) {
      setError(getErrorMessage(err, "Unable to send your reply."));
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-5xl space-y-6 sm:space-y-8">
        <div>
          <Link
            href="/dashboard"
            className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-emerald-600 transition hover:text-emerald-700"
          >
            <ArrowLeft size={16} />
            Back to Dashboard
          </Link>

          <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
            Help & Support
          </h1>
          <p className="mt-2 text-gray-500">
            Need help with your AbuPay account, wallet or transactions?
            <br />
            We are here to assist you.
          </p>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            {success}
          </div>
        )}

        {/* CUSTOMER SUPPORT TICKET FORM */}
        <Card className="border-0 shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="text-emerald-600" size={21} />
              Submit a Support Ticket
            </CardTitle>
            <CardDescription>
              Tell us what happened. Our support team will review your request and respond here.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleCreateTicket} className="space-y-4">
              <div>
                <label htmlFor="support-category" className="mb-1 block text-sm font-medium text-gray-700">
                  Support Category
                </label>
                <select
                  id="support-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupportCategory)}
                  className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                >
                  {categories.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="support-subject" className="mb-1 block text-sm font-medium text-gray-700">
                  Subject
                </label>
                <input
                  id="support-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  minLength={3}
                  maxLength={150}
                  required
                  placeholder="Briefly describe your issue"
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />
              </div>

              <div>
                <label htmlFor="support-reference" className="mb-1 block text-sm font-medium text-gray-700">
                  Transaction Reference <span className="font-normal text-gray-400">(optional)</span>
                </label>
                <input
                  id="support-reference"
                  value={transactionReference}
                  onChange={(e) => setTransactionReference(e.target.value)}
                  maxLength={150}
                  placeholder="Enter the reference from your transaction history"
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />
                <p className="mt-1 text-xs text-gray-500">
                  If provided, the reference must belong to your account.
                </p>
              </div>

              <div>
                <label htmlFor="support-message" className="mb-1 block text-sm font-medium text-gray-700">
                  Describe your issue
                </label>
                <textarea
                  id="support-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={5000}
                  required
                  rows={5}
                  placeholder="Please provide enough detail to help us investigate..."
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />
                <p className="mt-1 text-right text-xs text-gray-400">
                  {message.length}/5000
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Send size={16} />
                {submitting ? "Submitting..." : "Submit Ticket"}
              </button>
            </form>
          </CardContent>
        </Card>

        {/* CUSTOMER TICKET HISTORY */}
        <Card className="border-0 shadow-md">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>My Support Tickets</CardTitle>
                <CardDescription className="mt-1">
                  Track your requests and continue conversations with our team.
                </CardDescription>
              </div>
              <button
                type="button"
                onClick={loadTickets}
                disabled={loadingTickets}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              >
                <RefreshCw size={15} />
                Refresh
              </button>
            </div>
          </CardHeader>

          <CardContent>
            {loadingTickets ? (
              <p className="py-6 text-center text-sm text-gray-500">Loading your tickets...</p>
            ) : tickets.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center">
                <MessageSquare className="mx-auto mb-3 text-gray-400" size={30} />
                <p className="font-medium text-gray-700">No support tickets yet</p>
                <p className="mt-1 text-sm text-gray-500">
                  Submit a ticket above whenever you need assistance.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {tickets.map((ticket) => (
                  <button
                    type="button"
                    key={ticket._id}
                    onClick={() => openTicket(ticket._id)}
                    className={`w-full rounded-xl border p-4 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40 ${
                      selectedTicket?._id === ticket._id
                        ? "border-emerald-400 bg-emerald-50/40"
                        : "border-gray-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-gray-900">
                        {ticket.subject}
                      </span>
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[ticket.status] || "bg-gray-100 text-gray-600"}`}>
                        {statusLabels[ticket.status] || ticket.status}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                      <span>{ticket.ticketNumber}</span>
                      <span>{categories.find((item) => item.value === ticket.category)?.label || ticket.category}</span>
                      <span>Updated: {formatDate(ticket.lastMessageAt)}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* SELECTED TICKET CONVERSATION */}
        {loadingDetail && (
          <p className="py-4 text-center text-sm text-gray-500">
            Loading conversation...
          </p>
        )}

        {selectedTicket && !loadingDetail && (
          <Card className="border-0 shadow-md">
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle>{selectedTicket.subject}</CardTitle>
                  <CardDescription className="mt-1">
                    Ticket {selectedTicket.ticketNumber}
                  </CardDescription>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[selectedTicket.status] || "bg-gray-100 text-gray-600"}`}>
                  {statusLabels[selectedTicket.status] || selectedTicket.status}
                </span>
              </div>
              {selectedTicket.transactionReference && (
                <p className="mt-2 text-xs text-gray-500">
                  Transaction reference: {selectedTicket.transactionReference}
                </p>
              )}
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="max-h-[480px] space-y-3 overflow-y-auto rounded-xl bg-gray-50 p-4">
                {(selectedTicket.messages || []).map((item, index) => (
                  <div
                    key={item._id || `${item.createdAt}-${index}`}
                    className={`max-w-[95%] rounded-xl p-3 sm:max-w-[90%] sm:p-4 ${
                      item.sender === "CUSTOMER"
                        ? "ml-auto bg-emerald-100 text-gray-900"
                        : "mr-auto border border-gray-200 bg-white text-gray-900"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold">
                        {item.sender === "CUSTOMER" ? "You" : item.senderName || "AbuPay Support"}
                      </span>
                      <span className="text-xs text-gray-500">
                        {formatDate(item.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">
                      {item.message}
                    </p>
                  </div>
                ))}
              </div>

              {selectedTicket.status === "CLOSED" ? (
                <div className="rounded-xl bg-gray-100 p-4 text-sm text-gray-600">
                  This ticket is closed. Please submit a new ticket if you need further assistance.
                </div>
              ) : (
                <form onSubmit={handleReply} className="space-y-3">
                  <label htmlFor="support-reply" className="block text-sm font-medium text-gray-700">
                    Your Reply
                  </label>
                  <textarea
                    id="support-reply"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    rows={3}
                    maxLength={5000}
                    required
                    placeholder="Write a reply to our support team..."
                    className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !reply.trim()}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Send size={16} />
                    {sendingReply ? "Sending..." : "Send Reply"}
                  </button>
                </form>
              )}
            </CardContent>
          </Card>
        )}

        {/* CONTACT SUPPORT */}
        <Card className="overflow-hidden border-0 shadow-md">
          <div className="bg-gradient-to-r from-emerald-600 to-teal-600 p-6 text-white">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/20">
                <MessageCircle size={24} />
              </div>
              <div>
                <h2 className="text-xl font-bold">Contact AbuPay Support</h2>
                <p className="mt-1 text-sm text-emerald-50">
                  You can also contact our support team directly.
                </p>
              </div>
            </div>
          </div>

          <CardContent className="p-4 sm:p-6">
            <div className="flex flex-col gap-4 rounded-xl border border-gray-200 bg-gray-50 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100">
                  <Mail size={21} className="text-emerald-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Support Email</p>
                  <p className="break-all font-semibold text-gray-900">{supportEmail}</p>
                </div>
              </div>
              <a
                href={`mailto:${supportEmail}`}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                <Mail size={17} />
                Email Support
              </a>
            </div>

            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 flex flex-col gap-4 rounded-xl border border-gray-200 bg-gray-50 p-5 transition hover:border-pink-300 hover:bg-pink-50 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-pink-100">
                  <span className="font-bold text-pink-600">IG</span>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Instagram</p>
                  <p className="font-semibold text-gray-900">@abupayng</p>
                  <p className="mt-1 text-sm text-gray-500">
                    Follow AbuPay or send us a message on Instagram.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center justify-center gap-2 rounded-xl bg-pink-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-pink-700">
                <span className="font-bold">IG</span>
                Visit Instagram
              </span>
            </a>

            <p className="mt-4 text-sm text-gray-500">
              When contacting support about a transaction, include your transaction reference and a short description of the problem.
            </p>
          </CardContent>
        </Card>

        {/* COMMON SUPPORT TOPICS */}
        <div>
          <h2 className="text-xl font-bold text-gray-900">What can we help you with?</h2>
          <p className="mt-1 text-sm text-gray-500">
            Select a topic below for quick guidance.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Link href="/dashboard/wallet">
            <Card className="h-full border-0 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
              <CardContent className="flex gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100">
                  <Wallet size={21} className="text-emerald-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900">Wallet & Funding</h3>
                  <p className="mt-1 text-sm text-gray-500">Get help with wallet funding and your wallet balance.</p>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/dashboard/airtime">
            <Card className="h-full border-0 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
              <CardContent className="flex gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100">
                  <Smartphone size={21} className="text-blue-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900">Airtime</h3>
                  <p className="mt-1 text-sm text-gray-500">Get help with airtime purchases and failed transactions.</p>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/dashboard/data">
            <Card className="h-full border-0 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
              <CardContent className="flex gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-100">
                  <Wifi size={21} className="text-purple-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900">Data</h3>
                  <p className="mt-1 text-sm text-gray-500">Get help with data plans and data purchases.</p>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/dashboard/transactions">
            <Card className="h-full border-0 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
              <CardContent className="flex gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-100">
                  <CreditCard size={21} className="text-orange-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900">Transactions</h3>
                  <p className="mt-1 text-sm text-gray-500">View your transaction history and check transaction status.</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* FREQUENTLY ASKED QUESTIONS */}
        <Card className="border-0 shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HelpCircle size={20} className="text-emerald-600" />
              Frequently Asked Questions
            </CardTitle>
            <CardDescription>
              Quick answers to common AbuPay questions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {faqItems.map((item) => (
              <div key={item.question} className="rounded-xl border border-gray-200 p-4 sm:p-5">
                <h3 className="font-semibold text-gray-900">{item.question}</h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">{item.answer}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* STILL NEED HELP */}
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-6 text-center">
          <h2 className="text-lg font-bold text-gray-900">Still need help?</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-gray-600">
            Our support team is available to help you with account, wallet, airtime, data and transaction issues.
          </p>
          <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href={`mailto:${supportEmail}`}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              <Mail size={17} />
              Contact AbuPay Support
            </a>
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-pink-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-pink-700"
            >
              <span className="font-bold">IG</span>
              Instagram
            </a>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
