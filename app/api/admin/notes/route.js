import { NextResponse } from "next/server";
import crypto from "crypto";
import { requireAdminApi } from "@/lib/adminAuth";
import { connectDB } from "@/lib/mongodb";
import { deleteFromR2 } from "@/lib/r2";
import { generateSlug, noteMetadataSchema } from "@/lib/validators";
import Note from "@/models/Note";

export async function GET() {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    await connectDB();
    const notes = await Note.find({}).sort({ createdAt: -1 }).lean();

    const formatted = notes.map((note) => ({
      ...note,
      _id: note._id.toString(),
    }));

    return NextResponse.json({ notes: formatted });
  } catch (error) {
    console.error("GET /api/admin/notes error:", error);
    return NextResponse.json(
      { error: "Failed to fetch notes" },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  let uploadedKeys = [];

  try {
    const body = await request.json();

    const rawKeywords = body.seoKeywords;
    const seoKeywords = Array.isArray(rawKeywords)
      ? rawKeywords.map((k) => String(k).trim()).filter(Boolean)
      : typeof rawKeywords === "string"
        ? rawKeywords
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean)
        : [];

    const rawOriginalPrice = body.originalPrice;
    const parsedInput = noteMetadataSchema.safeParse({
      title: body.title,
      slug: body.slug || undefined,
      description: body.description,
      seoKeywords,
      targetAudience: body.targetAudience || "college",
      category: body.category,
      semesterOrClass: body.semesterOrClass,
      subject: body.subject,
      price: body.price,
      originalPrice:
        rawOriginalPrice !== undefined &&
        rawOriginalPrice !== null &&
        String(rawOriginalPrice).trim() !== ""
          ? rawOriginalPrice
          : undefined,
      pagesCount: body.pagesCount,
      isPublished: body.isPublished !== false && body.isPublished !== "false",
    });

    if (!parsedInput.success) {
      return NextResponse.json(
        {
          error: "Invalid note metadata",
          details: parsedInput.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const previewPdfKey =
      typeof body.previewPdfKey === "string" ? body.previewPdfKey.trim() : "";
    const fullPdfKey =
      typeof body.fullPdfKey === "string" ? body.fullPdfKey.trim() : "";
    const coverImageKey =
      typeof body.coverImageKey === "string" ? body.coverImageKey.trim() : "";

    if (!previewPdfKey.startsWith("notes/preview/")) {
      return NextResponse.json(
        { error: "Missing uploaded preview PDF key." },
        { status: 400 }
      );
    }

    if (!fullPdfKey.startsWith("notes/full/")) {
      return NextResponse.json(
        { error: "Missing uploaded full note PDF key." },
        { status: 400 }
      );
    }

    if (coverImageKey && !coverImageKey.startsWith("notes/covers/")) {
      return NextResponse.json(
        { error: "Invalid cover image key." },
        { status: 400 }
      );
    }

    uploadedKeys = [previewPdfKey, fullPdfKey, coverImageKey].filter(Boolean);

    await connectDB();

    const data = parsedInput.data;
    let slug = generateSlug(data.slug || data.title);
    if (!slug) {
      slug = `note-${crypto.randomBytes(4).toString("hex")}`;
    }

    const existingSlug = await Note.findOne({ slug }).select("_id").lean();
    if (existingSlug) {
      slug = `${slug}-${crypto.randomBytes(2).toString("hex")}`;
    }

    const createdNote = await Note.create({
      title: data.title,
      slug,
      description: data.description,
      seoKeywords: data.seoKeywords,
      targetAudience: data.targetAudience,
      category: data.category,
      semesterOrClass: data.semesterOrClass,
      subject: data.subject,
      price: data.price,
      originalPrice: data.originalPrice ?? null,
      pagesCount: data.pagesCount,
      coverImageKey,
      previewPdfKey,
      fullPdfKey,
      isPublished: data.isPublished,
    });

    return NextResponse.json(
      {
        note: {
          ...createdNote.toObject(),
          _id: createdNote._id.toString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    await Promise.allSettled(uploadedKeys.map((key) => deleteFromR2(key)));
    console.error("POST /api/admin/notes error:", error);
    return NextResponse.json(
      { error: "Failed to save note" },
      { status: 500 }
    );
  }
}