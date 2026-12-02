import { redirect } from "next/navigation";
import { getAdminUser } from "@/lib/adminAuth";
import { connectDB } from "@/lib/mongodb";
import Note from "@/models/Note";
import Order from "@/models/Order";
import User from "@/models/User";
import AdminDashboard from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin Dashboard",
  description: "Manage study notes, pricing, and Razorpay orders.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminPage() {
  const admin = await getAdminUser();

  if (!admin) {
    redirect("/");
  }

  await connectDB();

  const [
    revenueAgg,
    paidOrdersCount,
    publishedNotesCount,
    totalNotesCount,
    usersCount,
    recentOrders,
    allNotes,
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
    Note.find({}).sort({ createdAt: -1 }).lean(),
  ]);

  const initialStats = {
    totalRevenue: revenueAgg[0]?.totalRevenue || 0,
    paidOrdersCount,
    publishedNotesCount,
    totalNotesCount,
    usersCount,
  };

  const initialOrders = recentOrders.map((order) => ({
    _id: order._id.toString(),
    buyerEmail: order.buyerEmail,
    buyerPhone: order.buyerPhone,
    razorpayOrderId: order.razorpayOrderId,
    razorpayPaymentId: order.razorpayPaymentId || null,
    amount: order.amount,
    status: order.status,
    createdAt: order.createdAt ? new Date(order.createdAt).toISOString() : null,
    note: order.noteId
      ? {
          _id: order.noteId._id.toString(),
          title: order.noteId.title,
          slug: order.noteId.slug,
        }
      : null,
  }));

  const initialNotes = allNotes.map((note) => ({
    _id: note._id.toString(),
    title: note.title,
    slug: note.slug,
    description: note.description,
    seoKeywords: Array.isArray(note.seoKeywords) ? note.seoKeywords : [],
    targetAudience: note.targetAudience || "college",
    category: note.category || "",
    semesterOrClass: note.semesterOrClass || "",
    subject: note.subject || "",
    price: note.price,
    originalPrice: note.originalPrice ?? null,
    pagesCount: note.pagesCount || 1,
    downloadsCount: note.downloadsCount || 0,
    isPublished: Boolean(note.isPublished),
    createdAt: note.createdAt ? new Date(note.createdAt).toISOString() : null,
  }));

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      <AdminDashboard
        initialStats={initialStats}
        initialOrders={initialOrders}
        initialNotes={initialNotes}
        adminEmail={admin.email}
      />
    </div>
  );
}