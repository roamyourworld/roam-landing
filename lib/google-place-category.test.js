import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { categoryForGoogleTypes } from "./google-place-category.js";
import { categoryForProviderEvidence } from "../api/places/nearby.js";
import { normalizePlace, hasPositiveCategoryEvidence as hasFilteredCategoryEvidence } from "../api/places/nearby.js";

const cases = [
  [["coffee_shop", "food"], "Coffee"],
  [["cafe", "food"], "Coffee"],
  [["restaurant", "food"], "Food"],
  [["bar", "food"], "Bars"],
  [["pub", "food"], "Bars"],
  [["night_club", "food"], "Bars"],
  [["food"], "Food"],
  [["museum", "tourist_attraction", "food"], "Culture & Entertainment"],
  [["park", "food"], "Nature & Outdoors"],
  [["historical_landmark", "food"], "Attractions"],
  [["coworking_space", "food"], "Coworking"],
  [["observation_deck", "food"], "Viewpoints"],
  [["clothing_store", "food", "store"], "Shopping"],
  [["cafe", "food_store", "food", "store"], "Coffee"],
];

for (const [types, expected] of cases) {
  test(`Google ${types.join(" + ")} resolves to ${expected} in any order`, () => {
    for (const values of [types, [...types].reverse()]) {
      assert.equal(categoryForGoogleTypes(values), expected);
      assert.equal(categoryForProviderEvidence(values), expected);
    }
  });
}

test("supported primary type is authoritative for mixed hospitality evidence", () => {
  assert.equal(categoryForGoogleTypes(["restaurant", "cafe", "food"], "restaurant"), "Food");
  assert.equal(categoryForGoogleTypes(["restaurant", "cafe", "food"], "cafe"), "Coffee");
  assert.equal(categoryForGoogleTypes(["bar", "restaurant", "food"], "bar"), "Bars");
  assert.equal(categoryForGoogleTypes(["cafe", "food"], "food"), "Coffee");
});

const controls = JSON.parse(
  readFileSync(new URL("./fixtures/google-coffee-controls.json", import.meta.url), "utf8"),
);
for (const control of controls) {
  test(`${control.city} real evidence survives API and client reclassification`, () => {
    const accepted = control.candidates.filter((p) => hasFilteredCategoryEvidence(p, "Coffee"));
    assert.ok(accepted.length > 0);
    if (control.city === "Manchester") assert.equal(accepted.length, 18);
    for (const raw of accepted) {
      const place = normalizePlace(raw, "Coffee");
      assert.equal(place.category, "Coffee");
      assert.equal(
        categoryForProviderEvidence(
          [place.name, place.category, ...place.types],
          place.primaryType,
        ),
        "Coffee",
      );
    }
  });
}
