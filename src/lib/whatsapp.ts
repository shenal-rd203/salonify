import { randomUUID } from "node:crypto";
import type { NotificationStatus, NotificationType, Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export type WhatsAppTemplatePayload = {
  templateName: string;
  languageCode: "en";
  bodyParameters: string[];
  previewText: string;
};

export function toMetaPhone(e164: string): string {
  return e164.replace(/\D/g, "");
}

export function getAppBaseUrl(request?: Request): string {
  const configured = process.env.APP_BASE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  if (request) {
    try {
      return new URL(request.url).origin;
    } catch {
      // fall through to localhost
    }
  }
  return "http://localhost:3000";
}

export function formatSalonDateTime(
  isoOrDate: Date | string,
  timeZone: string,
): string {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat("en-LK", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function p(params: Record<string, string>, key: string, fallback = ""): string {
  const val = params[key];
  return typeof val === "string" && val.trim() ? val.trim() : fallback;
}

export function buildWhatsAppTemplate(
  type: NotificationType,
  params: Record<string, string>,
): WhatsAppTemplatePayload {
  switch (type) {
    case "BOOKING_CONFIRMATION": {
      const customerName = p(params, "customerName", "Guest");
      const shopName = p(params, "shopName", "the salon");
      const services = p(params, "services", "Salon service");
      const staffName = p(params, "staffName", "Our stylist");
      const dateTime = p(params, "dateTime");
      const totalLkr = p(params, "totalLkr", "Rs. 0");
      const manageUrl = p(params, "manageUrl");
      const location = p(params, "location", "See salon profile for directions");
      return {
        templateName: "booking_confirmation",
        languageCode: "en",
        bodyParameters: [
          customerName,
          shopName,
          services,
          staffName,
          dateTime,
          totalLkr,
          manageUrl,
          location,
        ],
        previewText: `Hi ${customerName}, your booking at ${shopName} is confirmed! ${services} with ${staffName} on ${dateTime}. Total: ${totalLkr} (pay at salon). Location: ${location}. Manage or reschedule: ${manageUrl}`,
      };
    }
    case "REMINDER_2H": {
      const customerName = p(params, "customerName", "Guest");
      const shopName = p(params, "shopName", "the salon");
      const staffName = p(params, "staffName", "Our stylist");
      const dateTime = p(params, "dateTime");
      const manageUrl = p(params, "manageUrl");
      return {
        templateName: "appointment_reminder_2h",
        languageCode: "en",
        bodyParameters: [customerName, shopName, staffName, dateTime, manageUrl],
        previewText: `Reminder: Hi ${customerName}, your appointment at ${shopName} with ${staffName} is coming up at ${dateTime}. Need to change it? ${manageUrl}`,
      };
    }
    case "SHOP_DELAY": {
      const customerName = p(params, "customerName", "Guest");
      const shopName = p(params, "shopName", "the salon");
      const delayMinutes = p(params, "delayMinutes", "15");
      const newDateTime = p(params, "newDateTime");
      const manageUrl = p(params, "manageUrl");
      return {
        templateName: "shop_delay_alert",
        languageCode: "en",
        bodyParameters: [
          customerName,
          shopName,
          delayMinutes,
          newDateTime,
          manageUrl,
        ],
        previewText: `Update from ${shopName}: Hi ${customerName}, we are running ~${delayMinutes} mins behind. Your updated time is ${newDateTime}. Manage booking: ${manageUrl}`,
      };
    }
    case "BOOKING_RESCHEDULED": {
      const customerName = p(params, "customerName", "Guest");
      const shopName = p(params, "shopName", "the salon");
      const staffName = p(params, "staffName", "Our stylist");
      const newDateTime = p(params, "newDateTime");
      const manageUrl = p(params, "manageUrl");
      return {
        templateName: "booking_rescheduled",
        languageCode: "en",
        bodyParameters: [
          customerName,
          shopName,
          staffName,
          newDateTime,
          manageUrl,
        ],
        previewText: `Hi ${customerName}, your appointment at ${shopName} has been moved to ${newDateTime} with ${staffName}. Manage booking: ${manageUrl}`,
      };
    }
    case "BOOKING_CANCELLED": {
      const customerName = p(params, "customerName", "Guest");
      const shopName = p(params, "shopName", "the salon");
      const dateTime = p(params, "dateTime");
      return {
        templateName: "booking_cancelled",
        languageCode: "en",
        bodyParameters: [customerName, shopName, dateTime],
        previewText: `Hi ${customerName}, your appointment at ${shopName} on ${dateTime} has been cancelled.`,
      };
    }
  }
}

export type SendNotificationInput = {
  shopId: string;
  appointmentId?: string | null;
  type: NotificationType;
  recipientPhone: string;
  params: Record<string, string>;
};

export type SendNotificationResult = {
  status: NotificationStatus;
  providerMessageId: string | null;
  logId: string | null;
  errorMessage?: string;
};

async function safeWriteLog(data: {
  shopId: string;
  appointmentId?: string | null;
  type: NotificationType;
  recipientPhone: string;
  status: NotificationStatus;
  providerMessageId?: string | null;
  payload?: Prisma.InputJsonValue;
  errorMessage?: string | null;
}): Promise<string | null> {
  try {
    const row = await prisma.notificationLog.create({
      data: {
        shopId: data.shopId,
        appointmentId: data.appointmentId ?? null,
        type: data.type,
        recipientPhone: data.recipientPhone,
        status: data.status,
        providerMessageId: data.providerMessageId ?? null,
        payload: data.payload,
        errorMessage: data.errorMessage ?? null,
      },
      select: { id: true },
    });
    return row.id;
  } catch (error) {
    console.error("Failed to write NotificationLog", error);
    return null;
  }
}

export async function sendWhatsAppNotification(
  input: SendNotificationInput,
): Promise<SendNotificationResult> {
  const template = buildWhatsAppTemplate(input.type, input.params);
  const mode = process.env.WHATSAPP_MODE === "live" ? "live" : "mock";

  if (mode === "mock") {
    const providerMessageId = `mock_${randomUUID()}`;
    const logId = await safeWriteLog({
      shopId: input.shopId,
      appointmentId: input.appointmentId,
      type: input.type,
      recipientPhone: input.recipientPhone,
      status: "MOCKED",
      providerMessageId,
      payload: {
        mode: "mock",
        templateName: template.templateName,
        bodyParameters: template.bodyParameters,
        previewText: template.previewText,
      },
    });
    console.info(
      JSON.stringify({
        event: "whatsapp_mock",
        type: input.type,
        to: input.recipientPhone,
        template: template.templateName,
        providerMessageId,
      }),
    );
    return { status: "MOCKED", providerMessageId, logId };
  }

  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!phoneNumberId || !accessToken) {
    const errorMessage =
      "Missing WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN";
    const logId = await safeWriteLog({
      shopId: input.shopId,
      appointmentId: input.appointmentId,
      type: input.type,
      recipientPhone: input.recipientPhone,
      status: "FAILED",
      errorMessage,
      payload: {
        mode: "live",
        templateName: template.templateName,
        bodyParameters: template.bodyParameters,
      },
    });
    return { status: "FAILED", providerMessageId: null, logId, errorMessage };
  }

  try {
    const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: toMetaPhone(input.recipientPhone),
        type: "template",
        template: {
          name: template.templateName,
          language: { code: template.languageCode },
          components: [
            {
              type: "body",
              parameters: template.bodyParameters.map((text) => ({
                type: "text",
                text,
              })),
            },
          ],
        },
      }),
    });

    const json = (await response.json().catch(() => ({}))) as {
      messages?: { id?: string }[];
      error?: { message?: string };
    };

    if (!response.ok) {
      const errorMessage =
        json.error?.message || `Meta API error (${response.status})`;
      const logId = await safeWriteLog({
        shopId: input.shopId,
        appointmentId: input.appointmentId,
        type: input.type,
        recipientPhone: input.recipientPhone,
        status: "FAILED",
        errorMessage,
        payload: {
          mode: "live",
          httpStatus: response.status,
          templateName: template.templateName,
        },
      });
      return { status: "FAILED", providerMessageId: null, logId, errorMessage };
    }

    const providerMessageId = json.messages?.[0]?.id ?? null;
    const logId = await safeWriteLog({
      shopId: input.shopId,
      appointmentId: input.appointmentId,
      type: input.type,
      recipientPhone: input.recipientPhone,
      status: "SENT",
      providerMessageId,
      payload: {
        mode: "live",
        templateName: template.templateName,
        bodyParameters: template.bodyParameters,
      },
    });
    return { status: "SENT", providerMessageId, logId };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Network error sending WhatsApp";
    const logId = await safeWriteLog({
      shopId: input.shopId,
      appointmentId: input.appointmentId,
      type: input.type,
      recipientPhone: input.recipientPhone,
      status: "FAILED",
      errorMessage,
      payload: {
        mode: "live",
        templateName: template.templateName,
      },
    });
    return { status: "FAILED", providerMessageId: null, logId, errorMessage };
  }
}
