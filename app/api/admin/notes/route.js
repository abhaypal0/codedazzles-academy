import { NextResponse } from "next/server";
import crypto from "crypto";
import { requireAdminApi } from "@/lib/adminAuth";
import { connectDB } from "@/lib/mongodb";
import { uploadToR2, deleteFromR2 } from "@/lib/r2";
import { generateSlug, noteMetadataSchema } from "@/lib/validators";
import Note from "@/models/Note";

const MAX_FULL_PDF_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_PREVIEW_PDF_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB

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

  const uploadedKeys = [];

  try {
    const formData = await request.formData();

    const rawKeywords = formData.get("seoKeywords");
    const seoKeywords =
      typeof rawKeywords === "string"
        ? rawKeywords
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean)
        : [];

    const rawOriginalPrice = formData.get("originalPrice");
    const parsedInput = noteMetadataSchema.safeParse({
      title: formData.get("title"),
      slug: formData.get("slug") || undefined,
      description: formData.get("description"),
      seoKeywords,
      targetAudience: formData.get("targetAudience") || "college",
      category: formData.get("category"),
      semesterOrClass: formData.get("semesterOrClass"),
      subject: formData.get("subject"),
      price: formData.get("price"),
      originalPrice:
        rawOriginalPrice && String(rawOriginalPrice).trim() !== ""
          ? rawOriginalPrice
          : undefined,
      pagesCount: formData.get("pagesCount"),
      isPublished: formData.get("isPublished") !== "false",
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

    const previewPdf = formData.get("previewPdf");
    const fullPdf = formData.get("fullPdf");
    const coverImage = formData.get("coverImage");

    if (!(previewPdf instanceof File) || previewPdf.size === 0) {
      return NextResponse.json(
        { error: "Preview PDF (2-3 pages) is required." },
        { status: 400 }
      );
    }

    if (!(fullPdf instanceof File) || fullPdf.size === 0) {
      return NextResponse.json(
        { error: "Full Note PDF is required." },
        { status: 400 }
      );
    }

    if (
      previewPdf.type !== "application/pdf" ||
      fullPdf.type !== "application/pdf"
    ) {
      return NextResponse.json(
        { error: "Both preview and full files must be valid PDFs." },
        { status: 400 }
      );
    }

    if (previewPdf.size > MAX_PREVIEW_PDF_BYTES) {
      return NextResponse.json(
        { error: "Preview PDF exceeds 15MB limit." },
        { status: 400 }
      );
    }

    if (fullPdf.size > MAX_FULL_PDF_BYTES) {
      return NextResponse.json(
        { error: "Full Note PDF exceeds 50MB limit." },
        { status: 400 }
      );
    }

    const hasCover = coverImage instanceof File && coverImage.size > 0;
    if (hasCover) {
      if (!coverImage.type.startsWith("image/")) {
        return NextResponse.json(
          { error: "Cover file must be an image." },
          { status: 400 }
        );
      }
      if (coverImage.size > MAX_COVER_BYTES) {
        return NextResponse.json(
          { error: "Cover image exceeds 5MB limit." },
          { status: 400 }
        );
      }
    }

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

    const fileId = crypto.randomUUID();
    const previewKey = `notes/preview/${fileId}.pdf`;
    const fullKey = `notes/full/${fileId}.pdf`;

    const [previewBuffer, fullBuffer] = await Promise.all([
      previewPdf.arrayBuffer().then((buf) => Buffer.from(buf)),
      fullPdf.arrayBuffer().then((buf) => Buffer.from(buf)),
    ]);

    await uploadToR2(previewBuffer, previewKey, "application/pdf");
    uploadedKeys.push(previewKey);

    await uploadToR2(fullBuffer, fullKey, "application/pdf");
    uploadedKeys.push(fullKey);

    let coverImageKey = "";
    if (hasCover) {
      const ext = coverImage.type.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "webp";
      coverImageKey = `notes/covers/${fileId}.${ext}`;
      const coverBuffer = Buffer.from(await coverImage.arrayBuffer());
      await uploadToR2(coverBuffer, coverImageKey, coverImage.type);
      uploadedKeys.push(coverImageKey);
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
      previewPdfKey: previewKey,
      fullPdfKey: fullKey,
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
      { error: "Failed to upload note" },
      { status: 500 }
    );
  }
}