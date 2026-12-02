"use client";

import { useState, useMemo } from "react";
import { useSession } from "next-auth/react";
import {
  Search,
  X,
  SlidersHorizontal,
  BookOpen,
  GraduationCap,
  School,
  RotateCcw,
} from "lucide-react";
import NoteCard from "@/components/NoteCard";

const AUDIENCE_TABS = [
  { id: "all", label: "All Notes", icon: BookOpen },
  { id: "college", label: "College", icon: GraduationCap },
  { id: "school", label: "School", icon: School },
];

export default function NotesCatalog({ initialNotes = [] }) {
  const { data: session } = useSession();

  const [searchQuery, setSearchQuery] = useState("");
  const [audience, setAudience] = useState("all");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  const ownedNoteIds = useMemo(() => {
    const ids = session?.user?.purchasedNotes;
    return new Set(Array.isArray(ids) ? ids.map(String) : []);
  }, [session]);

  const availableCategories = useMemo(() => {
    const scoped =
      audience === "all"
        ? initialNotes
        : initialNotes.filter((n) => n.targetAudience === audience);

    const unique = new Set();
    for (const note of scoped) {
      if (note.category && typeof note.category === "string") {
        unique.add(note.category.trim());
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [initialNotes, audience]);

  const filteredNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matches = initialNotes.filter((note) => {
      if (audience !== "all" && note.targetAudience !== audience) {
        return false;
      }

      if (
        selectedCategory !== "all" &&
        (note.category || "").trim() !== selectedCategory
      ) {
        return false;
      }

      if (!query) return true;

      const haystack = [
        note.title,
        note.subject,
        note.category,
        note.semesterOrClass,
        note.description,
        ...(Array.isArray(note.seoKeywords) ? note.seoKeywords : []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });

    const sorted = [...matches];
    switch (sortBy) {
      case "price-asc":
        sorted.sort((a, b) => (a.price || 0) - (b.price || 0));
        break;
      case "price-desc":
        sorted.sort((a, b) => (b.price || 0) - (a.price || 0));
        break;
      case "popular":
        sorted.sort(
          (a, b) => (b.downloadsCount || 0) - (a.downloadsCount || 0)
        );
        break;
      case "newest":
      default:
        sorted.sort(
          (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
        );
        break;
    }

    return sorted;
  }, [initialNotes, audience, selectedCategory, searchQuery, sortBy]);

  function handleAudienceChange(nextAudience) {
    setAudience(nextAudience);
    setSelectedCategory("all");
  }

  function resetFilters() {
    setSearchQuery("");
    setAudience("all");
    setSelectedCategory("all");
    setSortBy("newest");
  }

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    audience !== "all" ||
    selectedCategory !== "all" ||
    sortBy !== "newest";

  return (
    <section id="catalog" className="space-y-6">
      {/* Filter & Search Bar */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 backdrop-blur-xl sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Audience Tabs */}
          <div
            role="tablist"
            aria-label="Filter by academic level"
            className="inline-flex w-full rounded-xl border border-white/10 bg-slate-950/80 p-1 sm:w-auto"
          >
            {AUDIENCE_TABS.map(({ id, label, icon: Icon }) => {
              const active = audience === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleAudienceChange(id)}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition sm:flex-initial sm:text-sm ${
                    active
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/25"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </div>

          {/* Search & Sort Controls */}
          <div className="flex flex-1 flex-col gap-3 sm:flex-row lg:max-w-xl">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search subject, semester, class, or topic..."
                aria-label="Search study notes"
                className="w-full rounded-xl border border-white/10 bg-slate-950/80 py-2.5 pl-10 pr-9 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="relative sm:w-48">
              <SlidersHorizontal className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort notes"
                className="w-full appearance-none rounded-xl border border-white/10 bg-slate-950/80 py-2.5 pl-9 pr-4 text-xs font-medium text-slate-200 outline-none transition focus:border-indigo-500 sm:text-sm"
              >
                <option value="newest">Latest Added</option>
                <option value="popular">Most Popular</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>
          </div>
        </div>

        {/* Category Pills */}
        {availableCategories.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
            <span className="mr-1 text-xs font-medium text-slate-400">
              Categories:
            </span>
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                selectedCategory === "all"
                  ? "bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40"
                  : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
              }`}
            >
              All
            </button>
            {availableCategories.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40"
                      : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Results Summary Bar */}
      <div className="flex items-center justify-between text-xs text-slate-400 sm:text-sm">
        <p>
          Showing{" "}
          <span className="font-semibold text-white">
            {filteredNotes.length}
          </span>{" "}
          {filteredNotes.length === 1 ? "study note" : "study notes"}
        </p>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 font-medium text-indigo-400 transition hover:text-indigo-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset filters
          </button>
        )}
      </div>

      {/* Notes Grid or Empty State */}
      {filteredNotes.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredNotes.map((note) => (
            <NoteCard
              key={note._id}
              note={note}
              isOwned={ownedNoteIds.has(String(note._id))}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-slate-900/50 px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-400">
            <BookOpen className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-white">
            {initialNotes.length === 0
              ? "Study Notes Launching Soon"
              : "No matching notes found"}
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400 sm:text-sm">
            {initialNotes.length === 0
              ? "New exam-ready handwritten and structured notes are being uploaded. Check back shortly."
              : "Try clearing your search query or switching between School and College categories."}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Show All Notes
            </button>
          )}
        </div>
      )}
    </section>
  );
}