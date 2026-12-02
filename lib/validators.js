import { z } from "zod";

const TEMP_MAIL_DOMAINS = new Set([
  "10minutemail.com",
  "guerrillamail.com",
  "mailinator.com",
  "tempmail.com",
  "temp-mail.org",
  "yopmail.com",
  "throwawaymail.com",
  "trashmail.com",
  "getnada.com",
  "mohmal.com",
  "dispostable.com",
  "fakeinbox.com",
  "maildrop.cc",
  "sharklasers.com",
  "mintemail.com",
  "tempail.com",
  "emailondeck.com",
]);

export function isTempEmail(email) {
  if (!email || typeof email !== "string") return true;
  const domain = email.trim().toLowerCase().split("@")[1];
  if (!domain) return true;
  return TEMP_MAIL_DOMAINS.has(domain);
}

export function isValidGmail(email) {
  if (!email || typeof email !== "string") return false;
  const normalized = email.trim().toLowerCase();
  if (isTempEmail(normalized)) return false;
  return /^[a-z0-9._%+-]+@gmail\.com$/.test(normalized);
}

export function isValidIndianPhone(phone) {
  if (!phone || typeof phone !== "string") return false;
  return /^[6-9]\d{9}$/.test(phone.trim());
}

export function generateSlug(text) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const noteMetadataSchema = z.object({
  title: z.string().min(3).max(160),
  slug: z.string().min(3).max(180).optional(),
  description: z.string().min(10).max(2000),
  seoKeywords: z.array(z.string()).default([]),
  targetAudience: z.enum(["college", "school", "competitive"]).default("college"),
  category: z.string().min(2).max(80),
  semesterOrClass: z.string().min(1).max(40),
  subject: z.string().min(2).max(100),
  price: z.coerce.number().min(1),
  originalPrice: z.coerce.number().min(1).optional(),
  pagesCount: z.coerce.number().int().min(1),
  isPublished: z.boolean().default(true),
});