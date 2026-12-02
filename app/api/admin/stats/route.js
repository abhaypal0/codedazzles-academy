import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/adminAuth";
import { connectDB } from "@/lib/mongodb";
import Note from "@/models/Note";
import Order from "@/models/Order";
import User from "@/models/User";

export async function GET() {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    await connectDB();

    const [
      revenueAgg,
      paidOrdersCount,
      publishedNotesCount,
      totalNotesCount,
      usersCount,
      recentOrders,
    ] = await Promise.all([
      Order.aggregate([
        { $match: { status: "paid" } },
        { $group: { _id: null, totalRevenue: { $sum: "$amount" } } },
      ]),
      Order.countDocuments({ status: "paid" }),
      Note.countDocuments({ isPublished: true }),
      Note.countDocuments({}),
      User.countDocuments({}),
      Order.find({})
        .sort({ createdAt: -1 })
        .limit(50)
        .populate("noteId", "title slug")
        .lean(),
    ]);

    const totalRevenue = revenueAgg[0]?.totalRevenue || 0;

    const orders = recentOrders.map((order) => ({
      _id: order._id.toString(),
      buyerEmail: order.buyerEmail,
      buyerPhone: order.buyerPhone,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: order.razorpayPaymentId || null,
      amount: order.amount,
      status: order.status,
      createdAt: order.createdAt,
      note: order.noteId
        ? {
            _id: order.noteId._id.toString(),
            title: order.noteId.title,
            slug: order.noteId.slug,
          }
        : null,
    }));

    return NextResponse.json({
      stats: {
        totalRevenue,
        paidOrdersCount,
        publishedNotesCount,
        totalNotesCount,
        usersCount,
      },
      orders,
    });
  } catch (error) {
    console.error("GET /api/admin/stats error:", error);
    return NextResponse.json(
      { error: "Failed to fetch dashboard stats" },
      { status: 500 }
    );
  }
}