import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { authOptions } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { getRazorpayClient } from "@/lib/razorpay";
import { isValidGmail, isValidIndianPhone } from "@/lib/validators";
import Note from "@/models/Note";
import Order from "@/models/Order";
import User from "@/models/User";

export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    const email = session?.user?.email?.trim().toLowerCase();

    if (!email) {
      return NextResponse.json(
        { error: "Please sign in with Google to continue." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const noteId = body?.noteId;

    if (!noteId || !mongoose.Types.ObjectId.isValid(noteId)) {
      return NextResponse.json({ error: "Invalid note ID." }, { status: 400 });
    }

    await connectDB();

    const [user, note] = await Promise.all([
      User.findOne({ email })
        .select("_id name email phone purchasedNotes")
        .lean(),
      Note.findById(noteId).select("_id title price isPublished").lean(),
    ]);

    if (!user || !isValidGmail(user.email)) {
      return NextResponse.json(
        { error: "Valid Gmail account required." },
        { status: 403 }
      );
    }

    if (!isValidIndianPhone(user.phone)) {
      return NextResponse.json(
        {
          error: "Complete your 10-digit mobile number before purchasing.",
          code: "PHONE_REQUIRED",
        },
        { status: 400 }
      );
    }

    if (!note || !note.isPublished) {
      return NextResponse.json(
        { error: "Note is unavailable." },
        { status: 404 }
      );
    }

    const alreadyInProfile = (user.purchasedNotes || []).some(
      (id) => id.toString() === note._id.toString()
    );

    if (alreadyInProfile) {
      return NextResponse.json(
        {
          error: "You already own this note.",
          code: "ALREADY_PURCHASED",
        },
        { status: 409 }
      );
    }

    const existingPaidOrder = await Order.findOne({
      userId: user._id,
      noteId: note._id,
      status: "paid",
    })
      .select("_id")
      .lean();

    if (existingPaidOrder) {
      return NextResponse.json(
        {
          error: "You already own this note.",
          code: "ALREADY_PURCHASED",
        },
        { status: 409 }
      );
    }

    const amountInPaise = Math.round(note.price * 100);
    const receipt = `rcpt_${Date.now()}_${user._id.toString().slice(-6)}`;

    const razorpay = getRazorpayClient();
    const rzpOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt,
      notes: {
        noteId: note._id.toString(),
        userId: user._id.toString(),
        buyerEmail: user.email,
        buyerPhone: user.phone,
      },
    });

    await Order.create({
      userId: user._id,
      noteId: note._id,
      buyerEmail: user.email,
      buyerPhone: user.phone,
      razorpayOrderId: rzpOrder.id,
      amount: note.price,
      status: "pending",
    });

    return NextResponse.json({
      orderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      noteTitle: note.title,
      prefill: {
        name: user.name || "",
        email: user.email,
        contact: user.phone,
      },
    });
  } catch (error) {
    console.error("POST /api/razorpay/create-order error:", error);
    return NextResponse.json(
      { error: "Unable to initiate payment order." },
      { status: 500 }
    );
  }
}