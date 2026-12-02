import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import {
  ArrowLeft,
  FileText,
  Download,
  ShieldCheck,
  CheckCircle2,
  BookOpen,
  GraduationCap,
  School,
  Sparkles,
  Tag,
} from "lucide-react";
import { authOptions } from "@/lib/auth";
import { getAdminUser } from "@/lib/adminAuth";
import { connectDB } from "@/lib/mongodb";
import Note from "@/models/Note";
import Order from "@/models/Order";
import User from "@/models/User";
import SecurePreviewViewer from "@/components/SecurePreviewViewer";
import BuyNoteButton from "@/components/BuyNoteButton";

export const dynamic = "force-dynamic";

const SITE_URL = "https://academy.codedazzles.app";

async function getNoteBySlug(slug) {
  if (!slug || typeof slug !== "string") return null;

  await connectDB();
  const note = await Note.findOne({ slug: slug.trim().toLowerCase() })
    .select(
      "_id title slug description seoKeywords targetAudience category semesterOrClass subject price originalPrice pagesCount downloadsCount isPublished createdAt updatedAt"
    )
    .lean();

  if (!note) return null;

  if (!note.isPublished) {
    const admin = await getAdminUser();
    if (!admin) return null;
  }

  return {
    _id: note._id.toString(),
    title: note.title,
    slug: note.slug,
    description: note.description,
    seoKeywords: Array.isArray(note.seoKeywords) ? note.seoKeywords : [],
    targetAudience: note.targetAudience || "college",
    category: note.category || "",
    semesterOrClass: note.semesterOrClass || "",
    subject: note.subject || "",
    price: note.price,
    originalPrice: note.originalPrice ?? null,
    pagesCount: note.pagesCount || 1,
    downloadsCount: note.downloadsCount || 0,
    isPublished: Boolean(note.isPublished),
    createdAt: note.createdAt ? new Date(note.createdAt).toISOString() : null,
    updatedAt: note.updatedAt ? new Date(note.updatedAt).toISOString() : null,
  };
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const note = await getNoteBySlug(slug);

  if (!note) {
    return {
      title: "Study Note Not Found",
      robots: { index: false, follow: false },
    };
  }

  const pageUrl = `${SITE_URL}/notes/${note.slug}`;
  const coverUrl = `${SITE_URL}/api/notes/${note._id}/cover`;
  const title = `${note.title} (${note.subject} PDF Notes)`;
  const description = note.description.slice(0, 160);

  return {
    title,
    description,
    keywords: [
      note.title,
      note.subject,
      note.category,
      note.semesterOrClass,
      `${note.subject} PDF notes`,
      "CodeDazzles Academy",
      ...note.seoKeywords,
    ].filter(Boolean),
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      type: "article",
      url: pageUrl,
      title,
      description,
      siteName: "CodeDazzles Academy",
      images: [
        {
          url: coverUrl,
          width: 800,
          height: 450,
          alt: note.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [coverUrl],
    },
  };
}

export default async function NoteDetailPage({ params }) {
  const { slug } = await params;
  const note = await getNoteBySlug(slug);

  if (!note) {
    notFound();
  }

  // Check if the currently signed-in user already owns this note (or is admin)
  let initialOwned = false;
  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.trim().toLowerCase();

  if (email) {
    await connectDB();
    const user = await User.findOne({ email })
      .select("_id role purchasedNotes")
      .lean();

    if (user) {
      if (user.role === "admin") {
        initialOwned = true;
      } else {
        const inProfile = (user.purchasedNotes || []).some(
          (id) => id.toString() === note._id
        );
        if (inProfile) {
          initialOwned = true;
        } else {
          const paidOrder = await Order.exists({
            userId: user._id,
            noteId: note._id,
            status: "paid",
          });
          initialOwned = Boolean(paidOrder);
        }
      }
    }
  }

  const discountPercent =
    note.originalPrice && note.originalPrice > note.price
      ? Math.round(
          ((note.originalPrice - note.price) / note.originalPrice) * 100
        )
      : 0;

  const isSchool = note.targetAudience === "school";
  const AudienceIcon = isSchool ? School : GraduationCap;

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: note.title,
    description: note.description,
    image: `${SITE_URL}/api/notes/${note._id}/cover`,
    sku: note._id,
    brand: {
      "@type": "Brand",
      name: "CodeDazzles Academy",
    },
    category: `${isSchool ? "School" : "College"} - ${note.category}`,
    offers: {
      "@type": "Offer",
      url: `${SITE_URL}/notes/${note.slug}`,
      priceCurrency: "INR",
      price: String(note.price),
      availability: "https://schema.org/InStock",
      seller: {
        "@type": "Organization",
        name: "CodeDazzles Academy",
      },
    },
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />

      {/* Breadcrumb & Back Link */}
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400"
      >
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 font-medium text-slate-300 transition hover:text-indigo-400"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to All Notes
        </Link>

        <div className="flex items-center gap-2">
          <span>{isSchool ? "School" : "College"}</span>
          <span>/</span>
          <span className="text-slate-300">{note.category}</span>
          <span>/</span>
          <span className="font-medium text-indigo-400">{note.subject}</span>
        </div>
      </nav>

      {!note.isPublished && (
        <div className="mb-6 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-200">
          Admin Draft Mode: This note is currently unpublished and hidden from
          students.
        </div>
      )}

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column: Metadata + Protected Sample Canvas Viewer */}
        <div className="space-y-8 lg:col-span-8">
          <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6 sm:p-8">
            {/* Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300">
                <AudienceIcon className="h-3.5 w-3.5" />
                {isSchool ? "School Notes" : "College Notes"}
              </span>

              {note.category && (
                <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-slate-200">
                  {note.category}
                </span>
              )}

              {note.semesterOrClass && (
                <span className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
                  {note.semesterOrClass}
                </span>
              )}
            </div>

            {/* Title */}
            <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {note.title}
            </h1>

            {/* Quick Stats Row */}
            <div className="mt-4 flex flex-wrap items-center gap-4 border-y border-white/10 py-3 text-xs text-slate-300 sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="h-4 w-4 text-indigo-400" />
                Subject: <strong className="text-white">{note.subject}</strong>
              </span>

              <span className="text-slate-600">•</span>

              <span className="inline-flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-cyan-400" />
                <strong className="text-white">{note.pagesCount}</strong>{" "}
                {note.pagesCount === 1 ? "Page" : "Pages"} Full PDF
              </span>

              {note.downloadsCount > 0 && (
                <>
                  <span className="text-slate-600">•</span>
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <Download className="h-4 w-4 text-emerald-400" />
                    {note.downloadsCount}+ downloads
                  </span>
                </>
              )}
            </div>

            {/* Description */}
            <div className="mt-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                About These Notes
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">
                {note.description}
              </p>
            </div>

            {/* Syllabus / SEO Topic Tags */}
            {note.seoKeywords.length > 0 && (
              <div className="mt-6 border-t border-white/10 pt-5">
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <Tag className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Topics Covered</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {note.seoKeywords.map((keyword) => (
                    <span
                      key={keyword}
                      className="rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1 text-xs text-slate-300"
                    >
                      {keyword}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Protected Sample Pages Canvas Viewer */}
          <SecurePreviewViewer noteId={note._id} noteTitle={note.title} />
        </div>

        {/* Right Sticky Sidebar: Cover + Pricing + Purchase/Download Action */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 space-y-5 rounded-2xl border border-white/10 bg-slate-900/80 p-5 shadow-2xl backdrop-blur-xl sm:p-6">
            {/* Cover Thumbnail */}
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-slate-950">
              <img
                src={`/api/notes/${note._id}/cover`}
                alt={note.title}
                className="h-full w-full object-cover"
              />
              {discountPercent > 0 && !initialOwned && (
                <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white shadow-lg">
                  <Sparkles className="h-3 w-3" />
                  SAVE {discountPercent}%
                </span>
              )}
            </div>

            {/* Price Display */}
            <div className="border-b border-white/10 pb-4">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                One-Time Purchase • Lifetime Access
              </span>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="text-3xl font-extrabold text-white">
                  ₹{note.price}
                </span>
                {note.originalPrice && note.originalPrice > note.price && (
                  <span className="text-base text-slate-500 line-through">
                    ₹{note.originalPrice}
                  </span>
                )}
                <span className="ml-auto rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                  Inclusive of all taxes
                </span>
              </div>
            </div>

            {/* Buy / Download CTA */}
            <BuyNoteButton
              noteId={note._id}
              noteTitle={note.title}
              price={note.price}
              initialOwned={initialOwned}
            />

            {/* Included Guarantees */}
            <ul className="space-y-2.5 border-t border-white/10 pt-4 text-xs text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  Complete <strong>{note.pagesCount}-page</strong> high-clarity
                  PDF unlocked immediately
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  Re-download anytime from your <strong>My Notes</strong>{" "}
                  library
                </span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                <span>
                  Licensed personally with your Gmail & Order ID watermark
                </span>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}