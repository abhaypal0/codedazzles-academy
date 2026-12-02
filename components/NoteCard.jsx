import Link from "next/link";
import { FileText, Eye, CheckCircle2, Sparkles } from "lucide-react";

export default function NoteCard({ note, isOwned = false }) {
  const discountPercent =
    note.originalPrice && note.originalPrice > note.price
      ? Math.round(((note.originalPrice - note.price) / note.originalPrice) * 100)
      : 0;

  const audienceLabel =
    note.targetAudience === "school" ? "School" : "College";

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/70 transition duration-200 hover:-translate-y-0.5 hover:border-indigo-500/40 hover:bg-slate-900/95 hover:shadow-xl hover:shadow-indigo-950/30">
      {/* Cover Thumbnail */}
      <Link
        href={`/notes/${note.slug}`}
        className="relative block aspect-video w-full overflow-hidden border-b border-white/10 bg-slate-950"
      >
        <img
          src={`/api/notes/${note._id}/cover`}
          alt={note.title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />

        {/* Top Left Audience & Category Badge */}
        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
          <span className="rounded-lg border border-white/15 bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 backdrop-blur-md">
            {audienceLabel}
          </span>
          {note.category && (
            <span className="rounded-lg border border-white/10 bg-slate-950/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-md">
              {note.category}
            </span>
          )}
        </div>

        {/* Top Right Owned or Discount Badge */}
        {isOwned ? (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/90 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 backdrop-blur-md">
            <CheckCircle2 className="h-3 w-3" />
            Owned
          </span>
        ) : discountPercent > 0 ? (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-indigo-600/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-md">
            <Sparkles className="h-3 w-3" />
            {discountPercent}% OFF
          </span>
        ) : null}
      </Link>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-2 flex items-center justify-between gap-2 text-xs text-slate-400">
          <span className="truncate font-medium text-indigo-400">
            {note.subject}
          </span>
          {note.semesterOrClass && (
            <span className="shrink-0 rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
              {note.semesterOrClass}
            </span>
          )}
        </div>

        <Link href={`/notes/${note.slug}`} className="group/title">
          <h3 className="line-clamp-2 text-base font-semibold leading-snug text-white transition group-hover/title:text-indigo-300">
            {note.title}
          </h3>
        </Link>

        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-400">
          {note.description}
        </p>

        {/* Meta + Pricing Footer */}
        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between border-t border-white/10 pt-3.5">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-bold text-white">
                  ₹{note.price}
                </span>
                {note.originalPrice && note.originalPrice > note.price && (
                  <span className="text-xs text-slate-500 line-through">
                    ₹{note.originalPrice}
                  </span>
                )}
              </div>
              <span className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                <FileText className="h-3 w-3 text-slate-500" />
                {note.pagesCount} {note.pagesCount === 1 ? "Page" : "Pages"} PDF
              </span>
            </div>

            <Link
              href={`/notes/${note.slug}`}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                isOwned
                  ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                  : "bg-indigo-600 text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-500"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              {isOwned ? "Open & Download" : "Preview & Buy"}
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}