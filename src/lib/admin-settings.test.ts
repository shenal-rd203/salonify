import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SL_OPERATING_HOURS,
  parseOnboardPayload,
  validateOperatingHours,
  validateSafeUrl,
  validateSlug,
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
