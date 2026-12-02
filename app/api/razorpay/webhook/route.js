import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { verifyWebhookSignature } from "@/lib/razorpay";
import Order from "@/models/Order";
import User from "@/models/User";

export async function POST(request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature") || "";

    if (!verifyWebhookSignature(rawBody, signature)) {
      return NextResponse.json(
        { error: "Invalid webhook signature." },
        { status: 400 }
      );
    }

    const eventPayload = JSON.parse(rawBody);
    const event = eventPayload?.event;
    const paymentEntity = eventPayload?.payload?.payment?.entity;

    if (!paymentEntity?.order_id) {
      return NextResponse.json({ received: true }, { status: 200 });
    }

    await connectDB();

    if (event === "payment.captured") {
      const order = await Order.findOne({
        razorpayOrderId: paymentEntity.order_id,
      });

      if (order && order.status !== "paid") {
        await Promise.all([
          Order.updateOne(
            { _id: order._id },
            {
              $set: {
                status: "paid",
                razorpayPaymentId: paymentEntity.id || order.razorpayPaymentId,
              },
            }
          ),
          User.updateOne(
            { _id: order.userId },
            { $addToSet: { purchasedNotes: order.noteId } }
          ),
        ]);
      }
    } else if (event === "payment.failed") {
      await Order.updateOne(
        {
          razorpayOrderId: paymentEntity.order_id,
          status: "pending",
        },
        {
          $set: {
            status: "failed",
            razorpayPaymentId: paymentEntity.id || null,
          },
        }
      );
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error("POST /api/razorpay/webhook error:", error);
    return NextResponse.json(
      { error: "Webhook processing error." },
      { status: 500 }
    );
  }
}