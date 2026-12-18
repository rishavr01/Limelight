import { area } from "../utils/area.mjs";
import assert from "node:assert/strict";
for (const [width, height, total] of [
  [10, 5, "50.00"],
  [12, 6, "72.00"],
  [15.5, 4, "62.00"],
  [10.5, 5.5, "57.75"],
  ["1.005", 1, "1.01"],
])
  assert.equal(area([{ width, height }]), total);
assert.equal(area([{ width: 10, widthInches: 6, height: 1 }]), "10.50");
assert.equal(
  area([
    { width: 118, height: 1 },
    { width: 150, height: 1 },
    { width: 200, height: 1 },
  ]),
  "468.00",
);
for (const width of [0, -1, NaN, Infinity, "", null, false, "x"])
  assert.throws(() => area([{ width, height: 1 }]));
