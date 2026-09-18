import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("./search.js", import.meta.url), "utf8");

test("marketing search forwards explicit provider text queries", () => {
  assert.match(source, /const query = firstQueryValue\(req\.query\.query\)/);
  assert.match(source, /if \(query\) params\.set\('query', query\)/);
  assert.match(source, /if \(category && !query\) params\.set\('categories', category\)/);
});
