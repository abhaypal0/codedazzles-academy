import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getAdminUser } from "@/lib/adminAuth";
import { connectDB } from "@/lib/mongodb";
import { getFileBufferFromR2 } from "@/lib/r2";
import Note from "@/models/Note";

export const runtime = "nodejs";

const MIME_BY_EXT = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildFallbackSvg(note) {
  const subject = escapeXml((note.subject || "Academic Notes").slice(0, 32));
  const category = escapeXml(
    `${note.category || "Course"} • ${note.semesterOrClass || ""}`.slice(0, 40)
  );
  const rawTitle = String(note.title || "CodeDazzles Academy Notes");
  const line1 = escapeXml(rawTitle.slice(0, 28));
  const line2 = escapeXml(rawTitle.slice(28, 56));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#090d16"/>
      <stop offset="50%" stop-color="#111827"/>
      <stop offset="100%" stop-color="#1e1b4b"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#6366f1"/>
      <stop offset="100%" stop-color="#06b6d4"/>
    </linearGradient>
  </defs>
  <rect width="800" height="450" fill="url(#bg)"/>
  <circle cx="710" cy="80" r="180" fill="#6366f1" fill-opacity="0.12"/>
  <circle cx="90" cy="400" r="160" fill="#06b6d4" fill-opacity="0.1"/>
  <rect x="48" y="48" width="704" height="354" rx="20" fill="#ffffff" fill-opacity="0.03" stroke="#ffffff" stroke-opacity="0.1"/>
  <rect x="80" y="84" width="120" height="6" rx="3" fill="url(#accent)"/>
  <text x="80" y="130" fill="#38bdf8" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="700" letter-spacing="1.5">${subject.toUpperCase()}</text>
  <text x="80" y="200" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="34" font-weight="800">${line1}</text>
  <text x="80" y="246" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="34" font-weight="800">${line2}</text>
  <text x="80" y="330" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="500">${category}</text>
  <text x="80" y="366" fill="#64748b" font-family="system-ui, -apple-system, sans-serif" font-size="15" font-weight="600">academy.codedazzles.app</text>
</svg>`;
}

export async function GET(_request, context) {
  try {
    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid note ID." }, { status: 400 });
    }

    await connectDB();

    const note = await Note.findById(id)
      .select("title subject category semesterOrClass coverImageKey isPublished")
      .lean();

    if (!note) {
      return NextResponse.json({ error: "Note not found." }, { status: 404 });
    }

    if (!note.isPublished) {
      const admin = await getAdminUser();
      if (!admin) {
        return NextResponse.json({ error: "Note not found." }, { status: 404 });
      }
    }

    if (note.coverImageKey) {
      try {
        const buffer = await getFileBufferFromR2(note.coverImageKey);
        const ext = note.coverImageKey.split(".").pop()?.toLowerCase() || "";
        const contentType = MIME_BY_EXT[ext] || "image/webp";

        return new NextResponse(buffer, {
          status: 200,
          headers: {
            "Content-Type": contentType,
            "Content-Length": String(buffer.length),
            "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
          },
        });
      } catch (r2Error) {
        console.warn("Cover R2 fetch failed, serving SVG fallback:", r2Error);
      }
    }

    const svg = buildFallbackSvg(note);
    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    console.error("GET /api/notes/[id]/cover error:", error);
    return NextResponse.json(
      { error: "Failed to load cover image." },
      { status: 500 }
    );
  }
}