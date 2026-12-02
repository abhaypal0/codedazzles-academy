import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import {
  Library,
  Download,
  ExternalLink,
  FileText,
  Receipt,
  ShieldCheck,
  BookOpen,
  Calendar,
} from "lucide-react";
import { authOptions } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import Note from "@/models/Note";
import Order from "@/models/Order";
import User from "@/models/User";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Notes Library",
  description: "Access and download your purchased study notes.",
  robots: {
    index: false,
    follow: false,
  },
};

function formatDate(dateInput) {
  if (!dateInput) return "";
  return new Date(dateInput).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default async function MyNotesPage() {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.trim().toLowerCase();

  if (!email) {
    redirect("/");
  }

  await connectDB();

  const user = await User.findOne({ email })
    .select("_id name email phone role purchasedNotes")
    .lean();

  if (!user) {
    redirect("/");
  }

  const paidOrders = await Order.find({
    userId: user._id,
    status: "paid",
  })
    .sort({ createdAt: -1 })
    .select("noteId razorpayOrderId razorpayPaymentId amount createdAt")
    .lean();

  const orderByNoteId = new Map();
  const ownedIdSet = new Set(
    (user.purchasedNotes || []).map((id) => id.toString())
  );

  for (const order of paidOrders) {
    const nid = order.noteId?.toString();
    if (!nid) continue;
    ownedIdSet.add(nid);
    if (!orderByNoteId.has(nid)) {
      orderByNoteId.set(nid, {
        razorpayOrderId: order.razorpayOrderId,
        razorpayPaymentId: order.razorpayPaymentId || null,
        amount: order.amount,
        purchasedAt: order.createdAt
          ? new Date(order.createdAt).toISOString()
          : null,
      });
    }
  }

  const ownedIds = Array.from(ownedIdSet);

  const notes =
    ownedIds.length > 0
      ? await Note.find({ _id: { $in: ownedIds } })
          .select(
            "_id title slug targetAudience category semesterOrClass subject price pagesCount createdAt"
          )
          .lean()
      : [];

  // Sort by most recently purchased first
  const notesWithReceipts = notes
    .map((note) => {
      const id = note._id.toString();
      return {
        _id: id,
        title: note.title,
        slug: note.slug,
        targetAudience: note.targetAudience || "college",
        category: note.category || "",
        semesterOrClass: note.semesterOrClass || "",
        subject: note.subject || "",
        price: note.price,
        pagesCount: note.pagesCount || 1,
        receipt: orderByNoteId.get(id) || null,
      };
    })
    .sort((a, b) => {
      const dateA = a.receipt?.purchasedAt
        ? new Date(a.receipt.purchasedAt).getTime()
        : 0;
      const dateB = b.receipt?.purchasedAt
        ? new Date(b.receipt.purchasedAt).getTime()
        : 0;
      return dateB - dateA;
    });

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      {/* Header Banner */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6 backdrop-blur-xl sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
              <Library className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                My Study Library
              </h1>
              <p className="mt-1 text-xs text-slate-400 sm:text-sm">
                Licensed to{" "}
                <span className="font-medium text-slate-200">{user.email}</span>
                {user.phone ? (
                  <>
                    {" "}
                    •{" "}
                    <span className="font-medium text-slate-200">
                      +91 {user.phone}
                    </span>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-center">
            <div className="rounded-xl border border-white/10 bg-slate-950/80 px-4 py-2.5 text-right">
              <span className="block text-[11px] uppercase tracking-wider text-slate-400">
                Unlocked Notes
              </span>
              <span className="text-lg font-bold text-white">
                {notesWithReceipts.length}
              </span>
            </div>

            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-xs font-semibold text-white transition hover:bg-indigo-500 sm:text-sm"
            >
              <BookOpen className="h-4 w-4" />
              Browse More
            </Link>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 border-t border-white/10 pt-4 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            Each download dynamically embeds your personal Gmail and Razorpay
            Order ID watermark for lifetime access.
          </span>
        </div>
      </div>

      {/* Purchased Notes Grid */}
      {notesWithReceipts.length > 0 ? (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {notesWithReceipts.map((note) => (
            <article
              key={note._id}
              className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/70 transition hover:border-indigo-500/40"
            >
              <Link
                href={`/notes/${note.slug}`}
                className="relative block aspect-video w-full overflow-hidden border-b border-white/10 bg-slate-950"
              >
                <img
                  src={`/api/notes/${note._id}/cover`}
                  alt={note.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-300 hover:scale-105"
                />
                <span className="absolute left-3 top-3 rounded-lg border border-white/15 bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 backdrop-blur-md">
                  {note.targetAudience === "school" ? "School" : "College"}
                </span>
              </Link>

              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-indigo-400">
                    {note.subject}
                  </span>
                  {note.semesterOrClass && (
                    <span className="shrink-0 rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
                      {note.semesterOrClass}
                    </span>
                  )}
                </div>

                <Link href={`/notes/${note.slug}`}>
                  <h2 className="mt-2 line-clamp-2 text-base font-semibold text-white transition hover:text-indigo-300">
                    {note.title}
                  </h2>
                </Link>

                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <FileText className="h-3.5 w-3.5 text-slate-500" />
                    {note.pagesCount} {note.pagesCount === 1 ? "Page" : "Pages"}
                  </span>

                  {note.receipt?.purchasedAt && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-slate-500" />
                      {formatDate(note.receipt.purchasedAt)}
                    </span>
                  )}
                </div>

                {note.receipt && (
                  <div className="mt-3 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-[11px] text-slate-400">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-slate-300">
                        <Receipt className="h-3 w-3 text-emerald-400" />
                        Paid ₹{note.receipt.amount}
                      </span>
                      <span className="truncate font-mono text-[10px] text-slate-500">
                        {note.receipt.razorpayOrderId}
                      </span>
                    </div>
                  </div>
                )}

                <div className="mt-auto flex items-center gap-2.5 pt-5">
                  <a
                    href={`/api/notes/${note._id}/download`}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF
                  </a>

                  <Link
                    href={`/notes/${note.slug}`}
                    aria-label={`View ${note.title} details`}
                    className="flex items-center justify-center rounded-xl border border-white/15 bg-white/5 p-2.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-slate-900/50 px-6 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-indigo-400">
            <BookOpen className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-white">
            No Purchased Notes Yet
          </h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400 sm:text-sm">
            Explore our catalog of exam-ready College and School study notes,
            preview sample pages for free, and unlock your first PDF in seconds.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
          >
            Explore Study Notes
          </Link>
        </div>
      )}
    </div>
  );
}