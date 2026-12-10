import test from "node:test";
import assert from "node:assert/strict";
import { splitChunks } from "./printer";

test("memecah data menjadi potongan 20 byte, urutan dan isi utuh", () => {
  const data = Uint8Array.from({ length: 45 }, (_, i) => i);
  const parts = splitChunks(data);
  assert.deepEqual(parts.map((p) => p.length), [20, 20, 5]);
  assert.deepEqual(Array.from(parts.flatMap((p) => Array.from(p))), Array.from(data));
});

test("data kosong dan tepat satu potongan", () => {
  assert.equal(splitChunks(new Uint8Array(0)).length, 0);
  assert.deepEqual(splitChunks(new Uint8Array(20)).map((p) => p.length), [20]);
  assert.deepEqual(splitChunks(new Uint8Array(21), 10).map((p) => p.length), [10, 10, 1]);
});
