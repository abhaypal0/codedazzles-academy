const SITE_URL = "https://academy.codedazzles.app";

export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/notes/", "/api/notes/*/cover"],
        disallow: [
          "/admin",
          "/my-notes",
          "/api/admin",
          "/api/auth",
          "/api/razorpay",
          "/api/user",
          "/api/notes/*/download",
          "/api/notes/*/preview",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}