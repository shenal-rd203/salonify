import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SL_OPERATING_HOURS,
  parseOnboardPayload,
  parseServicePayload,
  parseShopSettingsUpdate,
  parseStaffPayload,
  validateOperatingHours,
  validateSafeUrl,
  validateSlug,
  validateUrlList,
} from "./admin-settings";

test("validates split operating hours and rejects overlapping or reversed ranges", () => {
  const valid = validateOperatingHours({
    ...DEFAULT_SL_OPERATING_HOURS,
    sunday: [{ open: "10:00", close: "24:00" }],
  });
  assert.equal(valid.monday?.length, 2);
  assert.deepEqual(valid.sunday, [{ open: "10:00", close: "24:00" }]);

  assert.throws(() =>
    validateOperatingHours({
      monday: [
        { open: "09:00", close: "13:00" },
        { open: "12:30", close: "17:00" },
      ],
    }),
  );
  assert.throws(() =>
    validateOperatingHours({
      monday: [{ open: "14:00", close: "09:00" }],
    }),
  );
});

test("validates safe http(s) URLs and rejects javascript URLs", () => {
  assert.equal(validateSafeUrl("", "Maps"), null);
  assert.equal(validateSafeUrl(null, "Maps"), null);
  assert.equal(
    validateSafeUrl("https://maps.google.com/?q=6.9,79.8", "Maps"),
    "https://maps.google.com/?q=6.9,79.8",
  );
  assert.throws(() => validateSafeUrl("javascript:alert(1)", "Maps"));
  assert.throws(() => validateSafeUrl("ftp://example.com", "Maps"));
});

test("validates salon slugs and rejects reserved prefixes", () => {
  assert.equal(validateSlug("  Colombo-Cuts "), "colombo-cuts");
  for (const bad of ["admin", "api", "superadmin", "a", "bad slug", "foo_bar"]) {
    assert.throws(() => validateSlug(bad));
  }
});

test("parses onboarding payload with Sri Lankan defaults", () => {
  const parsed = parseOnboardPayload({
    shop: {
      slug: "cinnamon-glow",
      name: "Cinnamon Glow Studio",
      phoneNumber: "+94771234567",
    },
    owner: {
      name: "Nadeesha",
      email: "  OWNER@Cinnamon.LK ",
      password: "StrongPassword1!",
    },
    staff: [{ name: "Dilshan" }],
    services: [
      {
        name: "Classic Cut",
        category: "GENTS",
        durationMins: 30,
        price: 1800,
      },
    ],
  });
  assert.equal(parsed.shop.timeZone, "Asia/Colombo");
  assert.equal(parsed.owner.email, "owner@cinnamon.lk");
  assert.equal(parsed.settings.cancelCutoffMins, 60);
  assert.equal(parsed.settings.operatingHours.monday?.length, 2);

  assert.throws(() =>
    parseOnboardPayload({
      shop: { slug: "ok-shop", name: "OK", phoneNumber: "+94771234567" },
      owner: { name: "A", email: "bad-email", password: "StrongPassword1!" },
      staff: [{ name: "Dilshan" }],
      services: [{ name: "Cut", category: "GENTS", durationMins: 30, price: 1000 }],
    }),
  );
  assert.throws(() =>
    parseOnboardPayload({
      shop: { slug: "ok-shop", name: "OK", phoneNumber: "+94771234567" },
      owner: { name: "A", email: "ok@test.lk", password: "short" },
      staff: [{ name: "Dilshan" }],
      services: [{ name: "Cut", category: "GENTS", durationMins: 30, price: 1000 }],
    }),
  );
});

test("validates gallery URLs and editorial storefront fields", () => {
  assert.equal(validateUrlList(undefined, "Gallery"), undefined);
  assert.deepEqual(
    validateUrlList(
      [
        "https://images.unsplash.com/photo-1",
        "https://images.unsplash.com/photo-1",
        "",
        "https://images.unsplash.com/photo-2",
      ],
      "Gallery",
    ),
    [
      "https://images.unsplash.com/photo-1",
      "https://images.unsplash.com/photo-2",
    ],
  );
  assert.throws(() =>
    validateUrlList(
      Array.from({ length: 9 }, (_, i) => `https://example.com/${i}.jpg`),
      "Gallery",
      8,
    ),
  );
  assert.throws(() => validateUrlList(["javascript:alert(1)"], "Gallery"));

  const omitted = parseShopSettingsUpdate({
    name: "Studio",
    phoneNumber: "+94771234567",
    minNoticeHours: 1,
    maxAdvanceDays: 14,
    bufferMins: 10,
    cancelCutoffMins: 60,
    operatingHours: DEFAULT_SL_OPERATING_HOURS,
  });
  assert.equal(omitted.tagline, undefined);
  assert.equal(omitted.about, undefined);
  assert.equal(omitted.galleryUrls, undefined);

  const staff = parseStaffPayload({ name: "Kasun", title: "Master Barber" });
  assert.equal(staff.title, "Master Barber");

  const service = parseServicePayload({
    name: "Classic Cut",
    category: "GENTS",
    durationMins: 30,
    price: 1500,
    description: "Clean scissor cut",
    imageUrl: "https://images.unsplash.com/photo-3",
  });
  assert.equal(service.description, "Clean scissor cut");
  assert.equal(service.imageUrl, "https://images.unsplash.com/photo-3");
});
