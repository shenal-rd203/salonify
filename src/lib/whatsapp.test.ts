import test from "node:test";
import assert from "node:assert/strict";
import {
  buildWhatsAppTemplate,
  formatSalonDateTime,
  toMetaPhone,
} from "./whatsapp";

test("formats E.164 Sri Lankan mobile for Meta WhatsApp API", () => {
  assert.equal(toMetaPhone("+94771234567"), "94771234567");
  assert.equal(toMetaPhone("+94 71-987-6543"), "94719876543");
});

test("builds all 5 WhatsApp notification templates cleanly", () => {
  const confirmation = buildWhatsAppTemplate("BOOKING_CONFIRMATION", {
    customerName: "Kavinda",
    shopName: "Studio Colombo",
    services: "Gents Haircut",
    staffName: "Kasun",
    dateTime: "Mon, 7 Sep, 10:00 AM",
    totalLkr: "Rs. 1,500",
    manageUrl: "https://salonify.lk/manage/abc",
    location: "https://maps.google.com/?q=6.9,79.8",
  });
  assert.equal(confirmation.templateName, "booking_confirmation");
  assert.equal(confirmation.bodyParameters.length, 8);
  assert.ok(confirmation.previewText.includes("Rs. 1,500"));

  const reminder = buildWhatsAppTemplate("REMINDER_2H", {
    customerName: "Kavinda",
    shopName: "Studio Colombo",
    staffName: "Kasun",
    dateTime: "Mon, 7 Sep, 10:00 AM",
    manageUrl: "https://salonify.lk/manage/abc",
  });
  assert.equal(reminder.templateName, "appointment_reminder_2h");
  assert.equal(reminder.bodyParameters.length, 5);

  const delay = buildWhatsAppTemplate("SHOP_DELAY", {
    customerName: "Kavinda",
    shopName: "Studio Colombo",
    delayMinutes: "15",
    newDateTime: "Mon, 7 Sep, 10:15 AM",
    manageUrl: "https://salonify.lk/manage/abc",
  });
  assert.equal(delay.templateName, "shop_delay_alert");
  assert.ok(delay.previewText.includes("15 mins"));

  const rescheduled = buildWhatsAppTemplate("BOOKING_RESCHEDULED", {
    customerName: "Kavinda",
    shopName: "Studio Colombo",
    staffName: "Kasun",
    newDateTime: "Tue, 8 Sep, 11:00 AM",
    manageUrl: "https://salonify.lk/manage/abc",
  });
  assert.equal(rescheduled.templateName, "booking_rescheduled");

  const cancelled = buildWhatsAppTemplate("BOOKING_CANCELLED", {
    customerName: "Kavinda",
    shopName: "Studio Colombo",
    dateTime: "Mon, 7 Sep, 10:00 AM",
  });
  assert.equal(cancelled.templateName, "booking_cancelled");
  assert.equal(cancelled.bodyParameters.length, 3);
});

test("formats date/time in Asia/Colombo", () => {
  const formatted = formatSalonDateTime("2026-09-07T04:30:00.000Z", "Asia/Colombo");
  assert.ok(formatted.includes("10:00"));
});
