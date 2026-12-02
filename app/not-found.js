import Link from "next/link";
import { FileQuestion, ArrowLeft, Library } from "lucide-react";

export const metadata = {
  title: "Page Not Found",
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[65vh] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400 shadow-lg shadow-indigo-500/10">
        <FileQuestion className="h-8 w-8" />
      </div>

      <p className="mt-6 text-xs font-bold uppercase tracking-widest text-cyan-400">
        Error 404
      </p>
      <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
        Study Note Not Found
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
        The note or page you are looking for may have been moved, unpublished,
        or the link might be incorrect.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
        >
          <ArrowLeft className="h-4 w-4" />
          Browse All Notes
        </Link>

        <Link
          href="/my-notes"
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white"
        >
          <Library className="h-4 w-4 text-indigo-400" />
          My Library
        </Link>
      </div>
    </div>
  );
}