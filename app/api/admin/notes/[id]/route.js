import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAdminApi } from "@/lib/adminAuth";
import { connectDB } from "@/lib/mongodb";
import { deleteFromR2 } from "@/lib/r2";
import { generateSlug, noteMetadataSchema } from "@/lib/validators";
import Note from "@/models/Note";

export async function PATCH(request, context) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid note ID" }, { status: 400 });
    }

    const body = await request.json();
    await connectDB();

    const existingNote = await Note.findById(id);
    if (!existingNote) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    // Fast path for quick publish/unpublish toggle
    if (
      typeof body.isPublished === "boolean" &&
      Object.keys(body).length === 1
    ) {
      existingNote.isPublished = body.isPublished;
      await existingNote.save();

      return NextResponse.json({
        note: {
          ...existingNote.toObject(),
          _id: existingNote._id.toString(),
        },
      });
    }

    const seoKeywords = Array.isArray(body.seoKeywords)
      ? body.seoKeywords.map((k) => String(k).trim()).filter(Boolean)
      : typeof body.seoKeywords === "string"
        ? body.seoKeywords
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean)
        : existingNote.seoKeywords;

    const parsed = noteMetadataSchema.partial().safeParse({
      title: body.title,
      slug: body.slug,
      description: body.description,
      seoKeywords,
      targetAudience: body.targetAudience,
      category: body.category,
      semesterOrClass: body.semesterOrClass,
      subject: body.subject,
      price: body.price,
      originalPrice:
        body.originalPrice === "" || body.originalPrice === null
          ? undefined
          : body.originalPrice,
      pagesCount: body.pagesCount,
      isPublished: body.isPublished,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid update payload",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const updates = { ...parsed.data };

    if (updates.slug) {
      const normalizedSlug = generateSlug(updates.slug);
      const duplicate = await Note.findOne({
        slug: normalizedSlug,
        _id: { $ne: id },
      })
        .select("_id")
        .lean();

      if (duplicate) {
        return NextResponse.json(
          { error: "Slug is already in use by another note." },
          { status: 409 }
        );
      }
      updates.slug = normalizedSlug;
    }

    if (body.originalPrice === "" || body.originalPrice === null) {
      updates.originalPrice = null;
    }

    Object.assign(existingNote, updates);
    await existingNote.save();

    return NextResponse.json({
      note: {
        ...existingNote.toObject(),
        _id: existingNote._id.toString(),
      },
    });
  } catch (error) {
    console.error("PATCH /api/admin/notes/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update note" },
      { status: 500 }
    );
  }
}

export async function DELETE(_request, context) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid note ID" }, { status: 400 });
    }

    await connectDB();
    const note = await Note.findById(id).lean();

    if (!note) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    await Promise.allSettled([
      deleteFromR2(note.previewPdfKey),
      deleteFromR2(note.fullPdfKey),
      deleteFromR2(note.coverImageKey),
    ]);

    await Note.findByIdAndDelete(id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/admin/notes/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete note" },
      { status: 500 }
    );
  }
}