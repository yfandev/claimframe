import test from "node:test";
import assert from "node:assert/strict";
import { extract, publicUrl } from "./research.mjs";
import { direct } from "./director.mjs";
const text =
  "No ongoing SaaS subscription fees.\nAdjust cooling from 3°C to 20°C\nShelf levels | 5; unit capacity depends on package dimensions and layout";
const maker = { text, ...extract(text) };
const rival = extract("99.7% accurate AI recognition");
const r = { maker, pages: [rival] };
test("maker only, distinct IDs and repeatable plans", () => {
  const a = direct(r, "", {
    ids: [rival.claims[0].id, maker.claims[1].id, maker.claims[1].id],
  });
  assert.equal(a.ads.length, 3);
  assert.equal(a.ads[0].id, maker.claims[1].id);
  assert.ok(a.ads.every((c) => text.includes(c.quote)));
  assert.deepEqual(direct(r), direct(r));
});
test("source change removes caption even if requested", () => {
  assert.throws(
    () =>
      direct({ ...r, maker: { ...maker, text: "removed" } }, "", {
        ids: [maker.claims[0].id],
      }),
    /No eligible/,
  );
});
test("chat changes shot parameters, never writes captions", () => {
  const a = direct(
    r,
    "white body warm light 6 shelves lead with cooling 100% accurate",
  );
  assert.equal(a.design.shelves, 6);
  assert.equal(a.ads[0].angle, "Cooling");
  assert.ok(!JSON.stringify(a).includes("100%"));
});
test("public web inputs only", () => {
  for (const s of [
    "file:///etc",
    "http://127.0.0.1",
    "javascript:alert(1)",
    "http://localhost",
    "https://foo:pass@foo.com",
  ])
    assert.equal(publicUrl(s), null);
  assert.equal(publicUrl("https://example.com"), "https://example.com/");
});
