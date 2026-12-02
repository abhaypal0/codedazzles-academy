import { NextResponse } from "next/server";
import crypto from "crypto";
import { requireAdminApi } from "@/lib/adminAuth";
import { createPresignedUploadUrl } from "@/lib/r2";

const MAX_FULL_PDF_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_PREVIEW_PDF_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(request) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { previewPdf, fullPdf, coverImage } = body || {};

    if (!previewPdf?.size || previewPdf.type !== "application/pdf") {
      return NextResponse.json(
        { error: "Preview PDF (2-3 pages) is required and must be a PDF." },
        { status: 400 }
      );
    }

    if (!fullPdf?.size || fullPdf.type !== "application/pdf") {
      return NextResponse.json(
        { error: "Full Note PDF is required and must be a PDF." },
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

    const hasCover = Boolean(coverImage?.size && coverImage?.type);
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

    const fileId = crypto.randomUUID();
    const previewKey = `notes/preview/${fileId}.pdf`;
    const fullKey = `notes/full/${fileId}.pdf`;

    let coverKey = "";
    if (hasCover) {
      const ext =
        coverImage.type.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "webp";
      coverKey = `notes/covers/${fileId}.${ext}`;
    }

    const [previewUrl, fullUrl, coverUrl] = await Promise.all([
      createPresignedUploadUrl(previewKey, "application/pdf"),
      createPresignedUploadUrl(fullKey, "application/pdf"),
      hasCover
        ? createPresignedUploadUrl(coverKey, coverImage.type)
        : Promise.resolve(null),
    ]);

    return NextResponse.json({
      uploads: {
        previewPdf: {
          key: previewKey,
          uploadUrl: previewUrl,
          contentType: "application/pdf",
        },
        fullPdf: {
          key: fullKey,
          uploadUrl: fullUrl,
          contentType: "application/pdf",
        },
        coverImage: hasCover
          ? {
              key: coverKey,
              uploadUrl: coverUrl,
              contentType: coverImage.type,
            }
          : null,
      },
    });
  } catch (error) {
    console.error("POST /api/admin/presign error:", error);
    return NextResponse.json(
      { error: "Failed to prepare file upload." },
      { status: 500 }
    );
  }
}