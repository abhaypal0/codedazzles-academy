import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { authOptions } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { watermarkPdfBuffer } from "@/lib/pdfWatermark";
import { getFileBufferFromR2 } from "@/lib/r2";
import Note from "@/models/Note";
import Order from "@/models/Order";
import User from "@/models/User";

export const runtime = "nodejs";

export async function GET(_request, context) {
  try {
    const session = await getServerSession(authOptions);
    const email = session?.user?.email?.trim().toLowerCase();

    if (!email) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid note ID." }, { status: 400 });
    }

    await connectDB();

    const [user, note] = await Promise.all([
      User.findOne({ email })
        .select("_id email phone role purchasedNotes")
        .lean(),
      Note.findById(id).select("_id title slug fullPdfKey isPublished").lean(),
    ]);

    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    if (!note) {
      return NextResponse.json({ error: "Note not found." }, { status: 404 });
    }

    const isAdmin = user.role === "admin";
    let buyerEmail = user.email;
    let buyerPhone = user.phone || "ADMIN";
    let razorpayOrderId = "ADMIN_ACCESS";

    if (!isAdmin) {
      const paidOrder = await Order.findOne({
        userId: user._id,
        noteId: note._id,
        status: "paid",
      })
        .sort({ createdAt: -1 })
        .select("buyerEmail buyerPhone razorpayOrderId")
        .lean();

      const hasPurchasedFlag = (user.purchasedNotes || []).some(
        (nid) => nid.toString() === note._id.toString()
      );

      if (!paidOrder && !hasPurchasedFlag) {
        return NextResponse.json(
          { error: "Purchase required to download this note." },
          { status: 403 }
        );
      }

      if (paidOrder) {
        buyerEmail = paidOrder.buyerEmail || user.email;
        buyerPhone = paidOrder.buyerPhone || user.phone || "VERIFIED";
        razorpayOrderId = paidOrder.razorpayOrderId;
      } else {
        razorpayOrderId = "VERIFIED_BUYER";
      }
    }

    const rawPdfBuffer = await getFileBufferFromR2(note.fullPdfKey);
    const watermarkedBuffer = await watermarkPdfBuffer(rawPdfBuffer, {
      buyerEmail,
      buyerPhone,
      razorpayOrderId,
    });

    if (!isAdmin) {
      await Note.updateOne(
        { _id: note._id },
        { $inc: { downloadsCount: 1 } }
      );
    }

    const safeFilename = `${(note.slug || "codedazzles-note").replace(/[^a-z0-9-]/gi, "-")}.pdf`;

    return new NextResponse(watermarkedBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Content-Length": String(watermarkedBuffer.length),
        "Cache-Control": "private, no-store, no-cache, must-revalidate",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (error) {
    console.error("GET /api/notes/[id]/download error:", error);
    return NextResponse.json(
      { error: "Failed to generate watermarked PDF." },
      { status: 500 }
    );
  }
}