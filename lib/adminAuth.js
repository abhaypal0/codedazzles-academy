import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";

export async function getAdminUser() {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.trim().toLowerCase();

  if (!email) return null;

  await connectDB();
  const user = await User.findOne({ email })
    .select("_id name email role")
    .lean();

  if (!user || user.role !== "admin") return null;

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export async function requireAdminApi() {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.trim().toLowerCase();

  if (!email) {
    return {
      admin: null,
      errorResponse: NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      ),
    };
  }

  await connectDB();
  const user = await User.findOne({ email })
    .select("_id name email role")
    .lean();

  if (!user || user.role !== "admin") {
    return {
      admin: null,
      errorResponse: NextResponse.json(
        { error: "Forbidden: Admin access required" },
        { status: 403 }
      ),
    };
  }

  return {
    admin: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    },
    errorResponse: null,
  };
}