import GoogleProvider from "next-auth/providers/google";
import { connectDB } from "@/lib/mongodb";
import { isValidGmail } from "@/lib/validators";
import User from "@/models/User";

function isAdminEmail(email) {
  const list = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

export const authOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    }),
  ],
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async signIn({ user, profile }) {
      const email = user?.email?.trim().toLowerCase();

      if (!email || !isValidGmail(email)) {
        return false;
      }

      if (profile && profile.email_verified === false) {
        return false;
      }

      await connectDB();

      const role = isAdminEmail(email) ? "admin" : "user";

      await User.findOneAndUpdate(
        { email },
        {
          $set: {
            name: user.name || "Student",
            image: user.image || "",
            role,
          },
          $setOnInsert: {
            email,
            phone: null,
            purchasedNotes: [],
          },
        },
        { upsert: true, new: true }
      );

      return true;
    },

    async jwt({ token, user, trigger }) {
      if (user?.email || trigger === "update") {
        const email = (user?.email || token?.email)?.toLowerCase();
        if (email) {
          await connectDB();
          const dbUser = await User.findOne({ email })
            .select("_id role phone")
            .lean();

          if (dbUser) {
            token.id = dbUser._id.toString();
            token.role = dbUser.role;
            token.phone = dbUser.phone || null;
          }
        }
      }
      return token;
    },

    async session({ session, token }) {
      if (session?.user) {
        session.user.id = token.id || null;
        session.user.role = token.role || "user";
        session.user.phone = token.phone || null;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};