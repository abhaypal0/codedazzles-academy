import { connectDB } from "@/lib/mongodb";
import Note from "@/models/Note";
import NotesCatalog from "@/components/NotesCatalog";
import {
  ShieldCheck,
  Eye,
  Zap,
  Sparkles,
  BookOpenCheck,
} from "lucide-react";

export const dynamic = "force-dynamic";

const SITE_URL = "https://academy.codedazzles.app";

async function getPublishedNotes() {
  try {
    await connectDB();
    const notes = await Note.find({ isPublished: true })
      .select(
        "_id title slug description seoKeywords targetAudience category semesterOrClass subject price originalPrice pagesCount downloadsCount createdAt"
      )
      .sort({ createdAt: -1 })
      .lean();

    return notes.map((note) => ({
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
      createdAt: note.createdAt ? new Date(note.createdAt).toISOString() : null,
    }));
  } catch (error) {
    console.error("Failed to fetch published notes:", error);
    return [];
  }
}

export default async function HomePage() {
  const notes = await getPublishedNotes();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "CodeDazzles Academy Study Notes",
    description:
      "Exam-ready PDF study notes for College semesters and School classes with free sample previews and instant watermarked delivery.",
    url: SITE_URL,
    publisher: {
      "@type": "Organization",
      name: "CodeDazzles Academy",
      url: SITE_URL,
    },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: notes.length,
      itemListElement: notes.slice(0, 20).map((note, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: `${SITE_URL}/notes/${note.slug}`,
        name: note.title,
      })),
    },
  };

  return (
    <div className="relative overflow-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Ambient Background Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 flex justify-center overflow-hidden blur-3xl"
      >
        <div className="h-[340px] w-[720px] rounded-full bg-gradient-to-tr from-indigo-600/25 via-cyan-500/15 to-purple-600/20 opacity-80" />
      </div>

      <div className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        {/* Hero Section */}
        <section className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1.5 text-xs font-semibold text-indigo-300">
            <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
            <span>Syllabus-Aligned Notes for College & School Exams</span>
          </div>

          <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-[1.15]">
            Crisp, Exam-Ready Notes Built to{" "}
            <span className="bg-gradient-to-r from-indigo-400 via-cyan-300 to-indigo-400 bg-clip-text text-transparent">
              Score Higher Faster
            </span>
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
            Inspect sample pages directly in your browser before spending a
            rupee. Unlock the full high-resolution PDF instantly via Razorpay,
            licensed personally to your verified Google account.
          </p>

          {/* Trust Highlights */}
          <div className="mt-8 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-900/60 p-4 backdrop-blur-md">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
                <Eye className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-xs font-semibold text-white sm:text-sm">
                  Free Sample Preview
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Read actual sample pages before unlocking.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-900/60 p-4 backdrop-blur-md">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
                <Zap className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-xs font-semibold text-white sm:text-sm">
                  Instant PDF Unlock
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  UPI, Cards & NetBanking via Razorpay.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-900/60 p-4 backdrop-blur-md">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-xs font-semibold text-white sm:text-sm">
                  Lifetime Library Access
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Re-download anytime from My Notes.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Divider */}
        <div className="my-10 flex items-center gap-3">
          <div className="h-px flex-1 bg-white/10" />
          <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
            <BookOpenCheck className="h-3.5 w-3.5 text-indigo-400" />
            Explore Study Library
          </span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        {/* Interactive Search & Filter Catalog */}
        <NotesCatalog initialNotes={notes} />
      </div>
    </div>
  );
}