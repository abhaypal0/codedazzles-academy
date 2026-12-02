"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  IndianRupee,
  ShoppingBag,
  BookOpen,
  Users,
  Upload,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  Clock,
  XCircle,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  Loader2,
  ExternalLink,
  Download,
  Plus,
  X,
  AlertCircle,
  Shield,
} from "lucide-react";

const EMPTY_FORM = {
  title: "",
  slug: "",
  description: "",
  seoKeywords: "",
  targetAudience: "college",
  category: "",
  semesterOrClass: "",
  subject: "",
  price: "",
  originalPrice: "",
  pagesCount: "",
  isPublished: true,
};

const MAX_PREVIEW_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_FULL_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB

function formatDateTime(dateInput) {
  if (!dateInput) return "—";
  return new Date(dateInput).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatFileSize(bytes) {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(2)} MB`;
}

async function uploadFileToPresignedUrl(file, presigned, label) {
  let uploadRes;
  try {
    uploadRes = await fetch(presigned.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": presigned.contentType,
      },
      body: file,
    });
  } catch (networkErr) {
    let targetHost = "Backblaze B2";
    try {
      targetHost = new URL(presigned.uploadUrl).host;
    } catch {}
    throw new Error(
      `${label} could not reach ${targetHost} (${networkErr?.message || "Failed to fetch"}). Check S3_ENDPOINT in Vercel and bucket CORS.`
    );
  }

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => "");
    throw new Error(
      `${label} rejected by storage (HTTP ${uploadRes.status}): ${errText.slice(0, 160)}`
    );
  }

  return presigned.key;
}

export default function AdminDashboard({
  initialStats = {
    totalRevenue: 0,
    paidOrdersCount: 0,
    publishedNotesCount: 0,
    totalNotesCount: 0,
    usersCount: 0,
  },
  initialOrders = [],
  initialNotes = [],
  adminEmail = "",
}) {
  const [activeTab, setActiveTab] = useState("overview"); // overview | notes | upload
  const [stats, setStats] = useState(initialStats);
  const [orders, setOrders] = useState(initialOrders);
  const [notes, setNotes] = useState(initialNotes);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [noteSearch, setNoteSearch] = useState("");

  // Upload Form State
  const [form, setForm] = useState(EMPTY_FORM);
  const [previewPdfFile, setPreviewPdfFile] = useState(null);
  const [fullPdfFile, setFullPdfFile] = useState(null);
  const [coverImageFile, setCoverImageFile] = useState(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");

  // Edit Modal & Row Action State
  const [editingNote, setEditingNote] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");
  const [busyNoteId, setBusyNoteId] = useState(null);

  async function refreshAllData() {
    setRefreshing(true);
    try {
      const [statsRes, notesRes] = await Promise.all([
        fetch("/api/admin/stats", { cache: "no-store" }),
        fetch("/api/admin/notes", { cache: "no-store" }),
      ]);

      if (statsRes.ok) {
        const statsData = await statsRes.json();
        if (statsData.stats) setStats(statsData.stats);
        if (Array.isArray(statsData.orders)) setOrders(statsData.orders);
      }

      if (notesRes.ok) {
        const notesData = await notesRes.json();
        if (Array.isArray(notesData.notes)) setNotes(notesData.notes);
      }
    } catch (err) {
      console.error("Failed to refresh admin data:", err);
    } finally {
      setRefreshing(false);
    }
  }

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((order) => {
      if (orderStatusFilter !== "all" && order.status !== orderStatusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        order.buyerEmail,
        order.buyerPhone,
        order.razorpayOrderId,
        order.razorpayPaymentId,
        order.note?.title,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((note) =>
      [
        note.title,
        note.subject,
        note.category,
        note.semesterOrClass,
        note.slug,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [notes, noteSearch]);

  async function handleUploadSubmit(e) {
    e.preventDefault();
    setUploadError("");
    setUploadSuccess("");

    if (!previewPdfFile || !fullPdfFile) {
      setUploadError("Both Sample Preview PDF and Full Note PDF are required.");
      return;
    }

    if (previewPdfFile.size > MAX_PREVIEW_BYTES) {
      setUploadError("Preview PDF exceeds the 15 MB limit.");
      return;
    }

    if (fullPdfFile.size > MAX_FULL_BYTES) {
      setUploadError("Full Note PDF exceeds the 50 MB limit.");
      return;
    }

    if (coverImageFile && coverImageFile.size > MAX_COVER_BYTES) {
      setUploadError("Cover image exceeds the 5 MB limit.");
      return;
    }

    setUploading(true);
    try {
      // 1. Request short-lived presigned upload URLs from Vercel
      setUploadStatus("Preparing secure upload...");
      const presignRes = await fetch("/api/admin/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          previewPdf: {
            size: previewPdfFile.size,
            type: previewPdfFile.type || "application/pdf",
          },
          fullPdf: {
            size: fullPdfFile.size,
            type: fullPdfFile.type || "application/pdf",
          },
          coverImage: coverImageFile
            ? {
                size: coverImageFile.size,
                type: coverImageFile.type,
              }
            : null,
        }),
      });

      const presignData = await presignRes.json();
      if (!presignRes.ok) {
        setUploadError(presignData?.error || "Failed to initialize upload.");
        return;
      }

      const { uploads } = presignData;

      // 2. Upload files sequentially from browser to Backblaze B2
      setUploadStatus("Uploading sample preview PDF...");
      const previewPdfKey = await uploadFileToPresignedUrl(
        previewPdfFile,
        uploads.previewPdf,
        "Sample Preview PDF"
      );

      setUploadStatus(
        `Uploading full PDF (${formatFileSize(fullPdfFile.size)})...`
      );
      const fullPdfKey = await uploadFileToPresignedUrl(
        fullPdfFile,
        uploads.fullPdf,
        "Full Note PDF"
      );

      let coverImageKey = "";
      if (coverImageFile && uploads.coverImage) {
        setUploadStatus("Uploading cover image...");
        coverImageKey = await uploadFileToPresignedUrl(
          coverImageFile,
          uploads.coverImage,
          "Cover Image"
        );
      }

      // 3. Save lightweight note metadata in MongoDB
      setUploadStatus("Saving study note...");
      const res = await fetch("/api/admin/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title.trim(),
          slug: form.slug.trim() || undefined,
          description: form.description.trim(),
          seoKeywords: form.seoKeywords.trim(),
          targetAudience: form.targetAudience,
          category: form.category.trim(),
          semesterOrClass: form.semesterOrClass.trim(),
          subject: form.subject.trim(),
          price: Number(form.price),
          originalPrice:
            form.originalPrice !== "" ? Number(form.originalPrice) : undefined,
          pagesCount: Number(form.pagesCount),
          isPublished: Boolean(form.isPublished),
          previewPdfKey,
          fullPdfKey,
          coverImageKey,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const firstFieldError = data?.details
          ? Object.values(data.details).flat()[0]
          : null;
        setUploadError(
          firstFieldError || data?.error || "Failed to save study note."
        );
        return;
      }

      setUploadSuccess(`"${data.note.title}" uploaded securely to Backblaze B2.`);
      setForm(EMPTY_FORM);
      setPreviewPdfFile(null);
      setFullPdfFile(null);
      setCoverImageFile(null);
      setFileInputKey((prev) => prev + 1);
      await refreshAllData();
      setActiveTab("notes");
    } catch (err) {
      setUploadError(
        err?.message || "Network error while uploading files. Please try again."
      );
    } finally {
      setUploading(false);
      setUploadStatus("");
    }
  }

  async function handleTogglePublish(note) {
    setBusyNoteId(note._id);
    try {
      const res = await fetch(`/api/admin/notes/${note._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublished: !note.isPublished }),
      });

      if (res.ok) {
        await refreshAllData();
      }
    } finally {
      setBusyNoteId(null);
    }
  }

  function openEditModal(note) {
    setEditingNote(note);
    setEditError("");
    setEditForm({
      title: note.title || "",
      slug: note.slug || "",
      description: note.description || "",
      seoKeywords: Array.isArray(note.seoKeywords)
        ? note.seoKeywords.join(", ")
        : "",
      targetAudience: note.targetAudience || "college",
      category: note.category || "",
      semesterOrClass: note.semesterOrClass || "",
      subject: note.subject || "",
      price: note.price ?? "",
      originalPrice: note.originalPrice ?? "",
      pagesCount: note.pagesCount ?? "",
      isPublished: Boolean(note.isPublished),
    });
  }

  async function handleEditSave(e) {
    e.preventDefault();
    if (!editingNote) return;

    setSavingEdit(true);
    setEditError("");

    try {
      const res = await fetch(`/api/admin/notes/${editingNote._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editForm.title.trim(),
          slug: editForm.slug.trim(),
          description: editForm.description.trim(),
          seoKeywords: editForm.seoKeywords,
          targetAudience: editForm.targetAudience,
          category: editForm.category.trim(),
          semesterOrClass: editForm.semesterOrClass.trim(),
          subject: editForm.subject.trim(),
          price: Number(editForm.price),
          originalPrice:
            editForm.originalPrice === ""
              ? null
              : Number(editForm.originalPrice),
          pagesCount: Number(editForm.pagesCount),
          isPublished: Boolean(editForm.isPublished),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const firstFieldError = data?.details
          ? Object.values(data.details).flat()[0]
          : null;
        setEditError(firstFieldError || data?.error || "Update failed.");
        setSavingEdit(false);
        return;
      }

      setEditingNote(null);
      await refreshAllData();
    } catch {
      setEditError("Network error while saving changes.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteNote(note) {
    const confirmed = window.confirm(
      `Delete "${note.title}" permanently? This will also delete its PDFs and cover from storage.`
    );
    if (!confirmed) return;

    setBusyNoteId(note._id);
    try {
      const res = await fetch(`/api/admin/notes/${note._id}`, {
        method: "DELETE",
      });

      if (res.ok) {
        await refreshAllData();
      }
    } finally {
      setBusyNoteId(null);
    }
  }

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900/75 p-6 backdrop-blur-xl sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              CodeDazzles Academy Admin
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Signed in as{" "}
              <span className="font-medium text-slate-200">{adminEmail}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={refreshAllData}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("upload")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Upload New Note
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Total Revenue
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <IndianRupee className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-white">
            ₹{Number(stats.totalRevenue || 0).toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            From {stats.paidOrdersCount || 0} verified Razorpay orders
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Paid Orders
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
              <ShoppingBag className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-white">
            {stats.paidOrdersCount || 0}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Instant watermarked deliveries
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Study Notes
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
              <BookOpen className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-white">
            {stats.publishedNotesCount || 0}{" "}
            <span className="text-sm font-medium text-slate-400">
              / {stats.totalNotesCount || 0} total
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Published live on storefront
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Registered Users
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/15 text-purple-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-white">
            {stats.usersCount || 0}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Verified Gmail accounts
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {[
          { id: "overview", label: `Orders & Sales (${orders.length})` },
          { id: "notes", label: `Manage Notes (${notes.length})` },
          { id: "upload", label: "Upload New Note" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
              activeTab === tab.id
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/25"
                : "border border-white/10 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: ORDERS & SALES LOG */}
      {activeTab === "overview" && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search buyer Gmail, phone, order ID, or note..."
                className="w-full rounded-xl border border-white/10 bg-slate-900/80 py-2.5 pl-10 pr-4 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500 sm:text-sm"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {["all", "paid", "pending", "failed"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOrderStatusFilter(st)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                    orderStatusFilter === st
                      ? "bg-white/15 text-white"
                      : "bg-white/5 text-slate-400 hover:text-white"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/70">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-white/10 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3.5">Buyer</th>
                    <th className="px-4 py-3.5">Study Note</th>
                    <th className="px-4 py-3.5">Amount</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Razorpay IDs</th>
                    <th className="px-4 py-3.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredOrders.length > 0 ? (
                    filteredOrders.map((order) => (
                      <tr
                        key={order._id}
                        className="transition hover:bg-white/[0.03]"
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-white">
                            {order.buyerEmail}
                          </p>
                          <p className="text-xs text-slate-400">
                            +91 {order.buyerPhone}
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          {order.note ? (
                            <Link
                              href={`/notes/${order.note.slug}`}
                              className="font-medium text-indigo-300 hover:underline"
                            >
                              {order.note.title}
                            </Link>
                          ) : (
                            <span className="text-slate-500">Deleted Note</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 font-semibold text-white">
                          ₹{order.amount}
                        </td>

                        <td className="px-4 py-3.5">
                          {order.status === "paid" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Paid
                            </span>
                          )}
                          {order.status === "pending" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                              <Clock className="h-3 w-3" />
                              Pending
                            </span>
                          )}
                          {order.status === "failed" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
                              <XCircle className="h-3 w-3" />
                              Failed
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 font-mono text-[11px] text-slate-400">
                          <span className="block text-slate-300">
                            {order.razorpayOrderId}
                          </span>
                          {order.razorpayPaymentId && (
                            <span className="block text-slate-500">
                              {order.razorpayPaymentId}
                            </span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-400">
                          {formatDateTime(order.createdAt)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-12 text-center text-sm text-slate-400"
                      >
                        No orders match your filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: MANAGE NOTES */}
      {activeTab === "notes" && (
        <section className="space-y-4">
          {uploadSuccess && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                {uploadSuccess}
              </span>
              <button
                type="button"
                onClick={() => setUploadSuccess("")}
                className="text-emerald-200 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={noteSearch}
              onChange={(e) => setNoteSearch(e.target.value)}
              placeholder="Search uploaded notes by title, subject, or slug..."
              className="w-full rounded-xl border border-white/10 bg-slate-900/80 py-2.5 pl-10 pr-4 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500 sm:text-sm"
            />
          </div>

          {filteredNotes.length > 0 ? (
            <div className="grid grid-cols-1 gap-4">
              {filteredNotes.map((note) => {
                const isBusy = busyNoteId === note._id;
                return (
                  <div
                    key={note._id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900/70 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex items-start gap-4">
                      <img
                        src={`/api/notes/${note._id}/cover`}
                        alt={note.title}
                        className="h-20 w-32 shrink-0 rounded-xl border border-white/10 object-cover"
                      />

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              note.isPublished
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-amber-500/15 text-amber-300"
                            }`}
                          >
                            {note.isPublished ? "Published" : "Draft"}
                          </span>

                          <span className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-cyan-300">
                            {note.targetAudience === "school"
                              ? "School"
                              : "College"}
                          </span>

                          <span className="text-xs text-slate-400">
                            {note.category} • {note.semesterOrClass}
                          </span>
                        </div>

                        <h3 className="mt-1.5 text-base font-semibold text-white">
                          {note.title}
                        </h3>

                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                          <span className="font-semibold text-white">
                            ₹{note.price}
                          </span>
                          {note.originalPrice && (
                            <span className="line-through">
                              ₹{note.originalPrice}
                            </span>
                          )}
                          <span>•</span>
                          <span>{note.pagesCount} pages</span>
                          <span>•</span>
                          <span>{note.downloadsCount || 0} downloads</span>
                          <span>•</span>
                          <span className="font-mono text-[11px] text-slate-500">
                            /notes/{note.slug}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleTogglePublish(note)}
                        title={
                          note.isPublished
                            ? "Unpublish to Draft"
                            : "Publish Live"
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
                      >
                        {note.isPublished ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5 text-amber-400" />
                            Unpublish
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5 text-emerald-400" />
                            Publish
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditModal(note)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
                      >
                        <Pencil className="h-3.5 w-3.5 text-indigo-400" />
                        Edit
                      </button>

                      <a
                        href={`/api/notes/${note._id}/download`}
                        title="Test watermarked download"
                        className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
                      >
                        <Download className="h-4 w-4" />
                      </a>

                      <Link
                        href={`/notes/${note.slug}`}
                        target="_blank"
                        title="Open note page"
                        className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Link>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteNote(note)}
                        title="Delete note and storage files"
                        className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-12 text-center text-sm text-slate-400">
              No notes found. Click{" "}
              <button
                type="button"
                onClick={() => setActiveTab("upload")}
                className="font-semibold text-indigo-400 hover:underline"
              >
                Upload New Note
              </button>{" "}
              to add your first PDF.
            </div>
          )}
        </section>
      )}

      {/* TAB 3: UPLOAD NEW NOTE */}
      {activeTab === "upload" && (
        <form
          onSubmit={handleUploadSubmit}
          className="grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          {/* Left Metadata Fields */}
          <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/70 p-6 lg:col-span-7">
            <h2 className="text-base font-bold text-white">
              Note Metadata & SEO Details
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Note Title *
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Operating Systems Complete Handwritten Notes (Unit 1-5)"
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Target Audience *
                </label>
                <select
                  value={form.targetAudience}
                  onChange={(e) =>
                    setForm({ ...form, targetAudience: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                >
                  <option value="college">College</option>
                  <option value="school">School</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Category / Stream *
                </label>
                <input
                  type="text"
                  required
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                  placeholder="e.g., B.Tech CSE, AKTU, Class 12 Science"
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Subject *
                </label>
                <input
                  type="text"
                  required
                  value={form.subject}
                  onChange={(e) =>
                    setForm({ ...form, subject: e.target.value })
                  }
                  placeholder="e.g., Operating Systems"
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Semester or Class *
                </label>
                <input
                  type="text"
                  required
                  value={form.semesterOrClass}
                  onChange={(e) =>
                    setForm({ ...form, semesterOrClass: e.target.value })
                  }
                  placeholder="e.g., 4th Semester or Class 12"
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Selling Price (₹) *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="99"
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Original MRP (₹)
                </label>
                <input
                  type="number"
                  min="1"
                  value={form.originalPrice}
                  onChange={(e) =>
                    setForm({ ...form, originalPrice: e.target.value })
                  }
                  placeholder="199"
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Total Pages *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={form.pagesCount}
                  onChange={(e) =>
                    setForm({ ...form, pagesCount: e.target.value })
                  }
                  placeholder="64"
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Custom URL Slug (Optional)
              </label>
              <input
                type="text"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="auto-generated-from-title-if-blank"
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Description & Syllabus Coverage *
              </label>
              <textarea
                rows={4}
                required
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Summarize units, solved PYQs, diagrams, and exam focus..."
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                SEO & Topic Tags (comma-separated)
              </label>
              <input
                type="text"
                value={form.seoKeywords}
                onChange={(e) =>
                  setForm({ ...form, seoKeywords: e.target.value })
                }
                placeholder="Process Scheduling, Deadlocks, Virtual Memory, AKTU PYQ"
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) =>
                  setForm({ ...form, isPublished: e.target.checked })
                }
                className="h-4 w-4 rounded border-white/20 bg-slate-950 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Publish immediately on academy.codedazzles.app</span>
            </label>
          </div>

          {/* Right Private Storage File Pickers */}
          <div className="space-y-4 lg:col-span-5">
            <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/70 p-6">
              <h2 className="text-base font-bold text-white">
                Private Backblaze B2 Files
              </h2>

              {/* Sample Preview PDF */}
              <div className="rounded-xl border border-dashed border-cyan-500/30 bg-slate-950/60 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                  <FileText className="h-4 w-4" />
                  <span>1. Sample Preview PDF (2–3 Pages) *</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Rendered on protected canvas for free visitors. Max 15 MB.
                </p>
                <input
                  key={`preview-${fileInputKey}`}
                  type="file"
                  accept="application/pdf"
                  required
                  onChange={(e) =>
                    setPreviewPdfFile(e.target.files?.[0] || null)
                  }
                  className="mt-3 block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-500/20 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-cyan-300 hover:file:bg-cyan-500/30"
                />
                {previewPdfFile && (
                  <p className="mt-2 truncate text-[11px] text-emerald-300">
                    Selected: {previewPdfFile.name} (
                    {formatFileSize(previewPdfFile.size)})
                  </p>
                )}
              </div>

              {/* Full Note PDF */}
              <div className="rounded-xl border border-dashed border-indigo-500/30 bg-slate-950/60 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
                  <FileText className="h-4 w-4" />
                  <span>2. Full Note PDF (Unlocked on Purchase) *</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Stored privately. Stamped dynamically with buyer watermark.
                  Max 50 MB.
                </p>
                <input
                  key={`full-${fileInputKey}`}
                  type="file"
                  accept="application/pdf"
                  required
                  onChange={(e) => setFullPdfFile(e.target.files?.[0] || null)}
                  className="mt-3 block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-500/20 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-300 hover:file:bg-indigo-500/30"
                />
                {fullPdfFile && (
                  <p className="mt-2 truncate text-[11px] text-emerald-300">
                    Selected: {fullPdfFile.name} (
                    {formatFileSize(fullPdfFile.size)})
                  </p>
                )}
              </div>

              {/* Optional Cover Image */}
              <div className="rounded-xl border border-dashed border-white/15 bg-slate-950/60 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                  <ImageIcon className="h-4 w-4 text-purple-400" />
                  <span>3. Cover Thumbnail Image (Optional)</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  16:9 recommended (PNG/JPG/WebP, max 5 MB). Auto-generates a
                  sleek dark cover if skipped.
                </p>
                <input
                  key={`cover-${fileInputKey}`}
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    setCoverImageFile(e.target.files?.[0] || null)
                  }
                  className="mt-3 block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-200 hover:file:bg-white/15"
                />
                {coverImageFile && (
                  <p className="mt-2 truncate text-[11px] text-emerald-300">
                    Selected: {coverImageFile.name} (
                    {formatFileSize(coverImageFile.size)})
                  </p>
                )}
              </div>

              {uploadError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={uploading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {uploadStatus || "Uploading & Saving..."}
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    Upload & Save Study Note
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* EDIT METADATA MODAL */}
      {editingNote && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative my-8 w-full max-w-2xl rounded-2xl border border-white/10 bg-slate-900 p-6 text-slate-100 shadow-2xl">
            <button
              type="button"
              onClick={() => setEditingNote(null)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <h2 className="text-lg font-bold text-white">Edit Note Details</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Update pricing, SEO tags, or visibility without re-uploading PDFs.
            </p>

            <form onSubmit={handleEditSave} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={editForm.title}
                  onChange={(e) =>
                    setEditForm({ ...editForm, title: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    URL Slug
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.slug}
                    onChange={(e) =>
                      setEditForm({ ...editForm, slug: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Audience
                  </label>
                  <select
                    value={editForm.targetAudience}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        targetAudience: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                  >
                    <option value="college">College</option>
                    <option value="school">School</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Category
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.category}
                    onChange={(e) =>
                      setEditForm({ ...editForm, category: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Subject
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.subject}
                    onChange={(e) =>
                      setEditForm({ ...editForm, subject: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Semester / Class
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.semesterOrClass}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        semesterOrClass: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editForm.price}
                    onChange={(e) =>
                      setEditForm({ ...editForm, price: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    MRP (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={editForm.originalPrice}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        originalPrice: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Pages
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editForm.pagesCount}
                    onChange={(e) =>
                      setEditForm({ ...editForm, pagesCount: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm({ ...editForm, description: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  SEO Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  value={editForm.seoKeywords}
                  onChange={(e) =>
                    setEditForm({ ...editForm, seoKeywords: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              {editError && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
                  {editError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingNote(null)}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  {savingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}