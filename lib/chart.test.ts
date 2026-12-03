import test from "node:test";
import assert from "node:assert/strict";
import { compactRupiah, lastDays, niceTicks } from "./chart";

test("angka ringkas untuk sumbu", () => {
  assert.equal(compactRupiah(0), "0");
  assert.equal(compactRupiah(500), "500");
  assert.equal(compactRupiah(1500), "1,5 rb");
  assert.equal(compactRupiah(1200000), "1,2 jt");
  assert.equal(compactRupiah(-250000), "-250 rb");
  assert.equal(compactRupiah(2500000000), "2,5 M");
});

test("garis bantu: bulat, mulai dari 0, memuat nilai maksimum", () => {
  const t = niceTicks(0, 295000);
  assert.equal(t[0], 0);
  assert.ok(t[t.length - 1] >= 295000);
  const step = t[1] - t[0];
  assert.ok(t.every((v, i) => i === 0 || Math.abs(v - t[i - 1] - step) < 1e-6), "jarak sama");
  assert.deepEqual(niceTicks(0, 100), [0, 25, 50, 75, 100]);
});

test("garis bantu: memuat nilai negatif (rugi) dan data kosong", () => {
  const t = niceTicks(-30000, 100000);
  assert.ok(t[0] <= -30000 && t.includes(0) && t[t.length - 1] >= 100000);
  assert.deepEqual(niceTicks(0, 0), [0, 10000]);
});

test("tanggal terakhir: urut lama ke baru, melewati pergantian bulan dan tahun", () => {
  assert.deepEqual(lastDays("2026-12-03", 3), ["2026-12-01", "2026-12-02", "2026-12-03"]);
  assert.deepEqual(lastDays("2027-01-02", 4), ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  assert.equal(lastDays("2026-12-03", 30).length, 30);
});
