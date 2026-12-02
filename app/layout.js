import { Inter } from "next/font/google";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import Providers from "@/components/Providers";
import Navbar from "@/components/Navbar";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const SITE_URL = "https://academy.codedazzles.app";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "CodeDazzles Academy | Exam-Ready College & School Study Notes",
    template: "%s | CodeDazzles Academy",
  },
  description:
    "Download structured, exam-focused PDF study notes for B.Tech, AKTU, Engineering semesters, and School classes. Preview sample pages free and unlock instant licensed PDFs.",
  keywords: [
    "CodeDazzles Academy",
    "B.Tech study notes",
    "AKTU notes PDF",
    "college handwritten notes",
    "school exam notes",
    "engineering semester notes",
    "computer science notes",
  ],
  authors: [{ name: "CodeDazzles", url: "https://codedazzles.app" }],
  creator: "CodeDazzles Academy",
  publisher: "CodeDazzles",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: SITE_URL,
    siteName: "CodeDazzles Academy",
    title: "CodeDazzles Academy | Exam-Ready College & School Study Notes",
    description:
      "Curated, syllabus-aligned PDF notes with free interactive sample previews and instant watermarked delivery.",
  },
  twitter: {
    card: "summary_large_image",
    title: "CodeDazzles Academy | Exam-Ready Study Notes",
    description:
      "Curated, syllabus-aligned PDF notes for College & School students with instant access.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
    },
  },
};

export default async function RootLayout({ children }) {
  const session = await getServerSession(authOptions);

  return (
    <html lang="en" className={`${inter.variable} dark`}>
      <body className="flex min-h-screen flex-col bg-slate-950 font-sans text-slate-100 antialiased selection:bg-indigo-500/30 selection:text-indigo-200">
        <Providers session={session}>
          <Navbar />

          <main className="flex-1">{children}</main>

          <footer className="mt-20 border-t border-white/10 bg-slate-950/90">
            <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-slate-400 sm:flex-row sm:px-6 lg:px-8">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-200">
                  CodeDazzles Academy
                </span>
                <span>•</span>
                <span>
                  © {new Date().getFullYear()} All rights reserved.
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-5">
                <Link
                  href="/"
                  className="transition hover:text-white"
                >
                  Browse Notes
                </Link>
                <Link
                  href="/my-notes"
                  className="transition hover:text-white"
                >
                  My Library
                </Link>
                <a
                  href="https://codedazzles.app"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition hover:text-indigo-400"
                >
                  CodeDazzles.app
                </a>
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}