import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("./cache.js", import.meta.url), "utf8");

test("marketing cache cannot overwrite existing provider metadata from client input", () => {
  assert.match(
    source,
    /if \(!options\.trustedProviderData && \(provider === 'google' \|\| provider === 'foursquare'\)\) return existing/,
  );
  assert.match(source, /provider === 'foursquare'/);
});

test("marketing cache validates new provider identities server-side", () => {
  assert.match(source, /resolveProviderPlace\(provider, providerPlaceId\)/);
  assert.match(source, /data\.id !== providerPlaceId/);
  assert.match(source, /data\.fsq_id !== providerPlaceId/);
  assert.match(source, /upsertNormalizedPlace\(supabase, resolved, \{ trustedProviderData: true \}\)/);
});

test("marketing cache keeps ordinary POSTs on the untrusted path", () => {
  assert.match(source, /upsertNormalizedPlace\(serviceClient, place\)/);
});
