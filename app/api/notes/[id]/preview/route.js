import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getAdminUser } from "@/lib/adminAuth";
import { connectDB } from "@/lib/mongodb";
import { getFileBufferFromR2 } from "@/lib/r2";
import Note from "@/models/Note";

export const runtime = "nodejs";

export async function GET(_request, context) {
  try {
    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid note ID." }, { status: 400 });
    }

    await connectDB();

    const note = await Note.findById(id)
      .select("_id previewPdfKey isPublished")
      .lean();

    if (!note || !note.previewPdfKey) {
      return NextResponse.json({ error: "Preview not found." }, { status: 404 });
    }

    if (!note.isPublished) {
      const admin = await getAdminUser();
      if (!admin) {
        return NextResponse.json(
          { error: "Preview not found." },
          { status: 404 }
        );
      }
    }

    const previewBuffer = await getFileBufferFromR2(note.previewPdfKey);

    return new NextResponse(previewBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": "inline",
        "Content-Length": String(previewBuffer.length),
        "Cache-Control": "private, no-store, no-cache, must-revalidate",
        "X-Robots-Tag": "noindex, nofollow",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("GET /api/notes/[id]/preview error:", error);
    return NextResponse.json(
      { error: "Failed to load note preview." },
      { status: 500 }
    );
  }
}