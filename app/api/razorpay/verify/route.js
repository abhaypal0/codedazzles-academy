import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { verifyCheckoutSignature } from "@/lib/razorpay";
import Order from "@/models/Order";
import User from "@/models/User";

export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    const email = session?.user?.email?.trim().toLowerCase();

    if (!email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const razorpayOrderId = body?.razorpay_order_id;
    const razorpayPaymentId = body?.razorpay_payment_id;
    const razorpaySignature = body?.razorpay_signature;

    if (
      typeof razorpayOrderId !== "string" ||
      typeof razorpayPaymentId !== "string" ||
      typeof razorpaySignature !== "string" ||
      !razorpayOrderId ||
      !razorpayPaymentId ||
      !razorpaySignature
    ) {
      return NextResponse.json(
        { error: "Missing Razorpay payment verification fields." },
        { status: 400 }
      );
    }

    await connectDB();

    const order = await Order.findOne({ razorpayOrderId });
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    if (order.buyerEmail !== email) {
      return NextResponse.json(
        { error: "Order does not belong to the signed-in user." },
        { status: 403 }
      );
    }

    if (order.status === "paid") {
      return NextResponse.json({
        success: true,
        noteId: order.noteId.toString(),
      });
    }

    const isValid = verifyCheckoutSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!isValid) {
      await Order.updateOne(
        { _id: order._id, status: "pending" },
        { $set: { status: "failed" } }
      );

      return NextResponse.json(
        { error: "Invalid payment signature." },
        { status: 400 }
      );
    }

    await Promise.all([
      Order.updateOne(
        { _id: order._id },
        {
          $set: {
            status: "paid",
            razorpayPaymentId,
            razorpaySignature,
          },
        }
      ),
      User.updateOne(
        { _id: order.userId },
        { $addToSet: { purchasedNotes: order.noteId } }
      ),
    ]);

    return NextResponse.json({
      success: true,
      noteId: order.noteId.toString(),
    });
  } catch (error) {
    console.error("POST /api/razorpay/verify error:", error);
    return NextResponse.json(
      { error: "Payment verification failed." },
      { status: 500 }
    );
  }
}