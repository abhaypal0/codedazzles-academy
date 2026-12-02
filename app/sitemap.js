import { connectDB } from "@/lib/mongodb";
import Note from "@/models/Note";

export const dynamic = "force-dynamic";

const SITE_URL = "https://academy.codedazzles.app";

export default async function sitemap() {
  const staticRoutes = [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
  ];

  try {
    await connectDB();

    const publishedNotes = await Note.find({ isPublished: true })
      .select("slug updatedAt createdAt")
      .sort({ updatedAt: -1 })
      .lean();

    const noteRoutes = publishedNotes.map((note) => ({
      url: `${SITE_URL}/notes/${note.slug}`,
      lastModified: note.updatedAt
        ? new Date(note.updatedAt)
        : note.createdAt
          ? new Date(note.createdAt)
          : new Date(),
      changeFrequency: "weekly",
      priority: 0.85,
    }));

    return [...staticRoutes, ...noteRoutes];
  } catch (error) {
    console.error("Failed to generate dynamic sitemap:", error);
    return staticRoutes;
  }
}