import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";

function toWinAnsiSafe(value) {
  return String(value || "")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();
}

export async function watermarkPdfBuffer(
  pdfBuffer,
  { buyerEmail, buyerPhone, razorpayOrderId }
) {
  const pdfDoc = await PDFDocument.load(pdfBuffer, {
    ignoreEncryption: true,
  });

  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const safeEmail = toWinAnsiSafe(buyerEmail);
  const safePhone = toWinAnsiSafe(buyerPhone);
  const safeOrderId = toWinAnsiSafe(razorpayOrderId);

  const diagonalText = `Licensed to: ${safeEmail} | ${safePhone} | academy.codedazzles.app`;
  const footerText = `Order ID: ${safeOrderId} | Purchased by ${safeEmail} (${safePhone}) | academy.codedazzles.app`;

  const angleDeg = 35;
  const angleRad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);

  const pages = pdfDoc.getPages();

  for (const page of pages) {
    const { width, height } = page.getSize();

    // Scale diagonal watermark so long Gmail addresses never clip on narrow pages
    const maxDiagonalSpan = Math.hypot(width, height) * 0.8;
    const baseDiagonalSize = 15;
    const rawDiagonalWidth = boldFont.widthOfTextAtSize(
      diagonalText,
      baseDiagonalSize
    );
    const diagonalFontSize =
      rawDiagonalWidth > maxDiagonalSpan
        ? Math.max(8, baseDiagonalSize * (maxDiagonalSpan / rawDiagonalWidth))
        : baseDiagonalSize;

    const finalDiagonalWidth = boldFont.widthOfTextAtSize(
      diagonalText,
      diagonalFontSize
    );

    const centerX = width / 2 - (finalDiagonalWidth / 2) * cos;
    const centerY = height / 2 - (finalDiagonalWidth / 2) * sin;

    page.drawText(diagonalText, {
      x: centerX,
      y: centerY,
      size: diagonalFontSize,
      font: boldFont,
      color: rgb(0.45, 0.45, 0.5),
      opacity: 0.16,
      rotate: degrees(angleDeg),
    });

    // Centered bottom footer on every page
    const maxFooterSpan = width - 32;
    const baseFooterSize = 8;
    const rawFooterWidth = regularFont.widthOfTextAtSize(
      footerText,
      baseFooterSize
    );
    const footerFontSize =
      rawFooterWidth > maxFooterSpan
        ? Math.max(6, baseFooterSize * (maxFooterSpan / rawFooterWidth))
        : baseFooterSize;

    const finalFooterWidth = regularFont.widthOfTextAtSize(
      footerText,
      footerFontSize
    );

    page.drawText(footerText, {
      x: Math.max(16, (width - finalFooterWidth) / 2),
      y: 12,
      size: footerFontSize,
      font: regularFont,
      color: rgb(0.35, 0.35, 0.4),
      opacity: 0.75,
    });
  }

  pdfDoc.setProducer("CodeDazzles Academy");
  pdfDoc.setCreator(`Licensed to ${safeEmail} (${safeOrderId})`);

  const stampedBytes = await pdfDoc.save();
  return Buffer.from(stampedBytes);
}