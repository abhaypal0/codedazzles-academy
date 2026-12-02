import crypto from "crypto";
import { isValidIndianPhone } from "@/lib/validators";

export function isWhatsAppOtpEnabled() {
  return Boolean(
    process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
  );
}

export function generateNumericOtp(length = 6) {
  const min = 10 ** (length - 1);
  const max = 10 ** length;
  return String(crypto.randomInt(min, max));
}

export async function sendWhatsAppOtp(phone, otp) {
  if (!isValidIndianPhone(phone)) {
    throw new Error("Invalid 10-digit Indian mobile number.");
  }

  if (!isWhatsAppOtpEnabled()) {
    return {
      sent: false,
      reason: "WHATSAPP_OTP_DISABLED",
    };
  }

  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const token = process.env.WHATSAPP_CLOUD_TOKEN;
  const templateName =
    process.env.WHATSAPP_OTP_TEMPLATE_NAME || "auth_otp_verification";

  const response = await fetch(
    `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: `91${phone.trim()}`,
        type: "template",
        template: {
          name: templateName,
          language: { code: "en" },
          components: [
            {
              type: "body",
              parameters: [{ type: "text", text: String(otp) }],
            },
            {
              type: "button",
              sub_type: "url",
              index: "0",
              parameters: [{ type: "text", text: String(otp) }],
            },
          ],
        },
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data?.error?.message || "Failed to dispatch WhatsApp OTP message."
    );
  }

  return {
    sent: true,
    messageId: data?.messages?.[0]?.id || null,
  };
}