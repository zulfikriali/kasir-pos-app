import test from "node:test";
import assert from "node:assert/strict";
import { daysBetween, daysOfStock } from "./terlaris";

test("stok cukup berapa hari: stok / (terjual per hari), dibulatkan ke bawah", () => {
  assert.equal(daysOfStock(20, 30, 30), 20); // 1 per hari
  assert.equal(daysOfStock(10, 60, 30), 5); // 2 per hari
  assert.equal(daysOfStock(10, 7, 30), 42); // 10 / 0,2333 = 42,86
});

test("stok habis = 0 hari; belum ada penjualan = tidak bisa diperkirakan", () => {
  assert.equal(daysOfStock(0, 30, 30), 0);
  assert.equal(daysOfStock(5, 0, 30), null);
});

test("selisih hari kalender", () => {
  assert.equal(daysBetween("2026-12-03", "2026-10-04"), 60);
  assert.equal(daysBetween("2026-12-03", "2026-12-03"), 0);
});
