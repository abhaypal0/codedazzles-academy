import mongoose from "mongoose";

const noteSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    seoKeywords: {
      type: [String],
      default: [],
    },
    targetAudience: {
      type: String,
      enum: ["college", "school", "competitive"],
      default: "college",
      index: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    semesterOrClass: {
      type: String,
      required: true,
      trim: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    price: {
      type: Number,
      required: true,
      min: 1,
    },
    originalPrice: {
      type: Number,
      min: 1,
      default: null,
    },
    pagesCount: {
      type: Number,
      required: true,
      min: 1,
    },
    coverImageKey: {
      type: String,
      default: "",
    },
    previewPdfKey: {
      type: String,
      required: true,
    },
    fullPdfKey: {
      type: String,
      required: true,
    },
    isPublished: {
      type: Boolean,
      default: true,
      index: true,
    },
    downloadsCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

export default mongoose.models.Note || mongoose.model("Note", noteSchema);