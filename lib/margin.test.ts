import assert from "node:assert/strict";
import { test } from "node:test";
import { marginPct, marginRp, marginStatus, pointsDelta, suggestPrice } from "./margin";

test("margin rupiah dan persen terhadap harga jual", () => {
  assert.equal(marginRp(19000, 15000), 4000);
  assert.ok(Math.abs(marginPct(19000, 15000)! - 21.0526) < 0.001);
  assert.equal(marginPct(10000, 9000), 10);
  assert.equal(marginPct(0, 0), null);
  assert.equal(marginRp(5500, 6000), -500);
  assert.ok(marginPct(5500, 6000)! < 0);
});

test("status margin: kosong, rugi, tipis, aman", () => {
  assert.equal(marginStatus(18000, 0, 10), "kosong"); // modal belum diisi
  assert.equal(marginStatus(5500, 6000, 10), "rugi");
  assert.equal(marginStatus(3500, 3400, 10), "tipis"); // 2,86%
  assert.equal(marginStatus(10000, 10000, 10), "tipis"); // impas
  assert.equal(marginStatus(19000, 15000, 10), "aman");
  assert.equal(marginStatus(10000, 9000, 10), "aman"); // tepat 10% dianggap aman
  assert.equal(marginStatus(3500, 3400, 2), "aman"); // target diturunkan
  assert.equal(marginStatus(0, 100, 10), "rugi");
});

test("saran harga jual: modal / (1 - target), dibulatkan ke atas ke Rp 100", () => {
  assert.equal(suggestPrice(9000, 10), 10000); // pas, tidak naik ke 10.100 karena galat desimal
  assert.equal(suggestPrice(3400, 10), 3800); // 3.777,8 -> 3.800
  assert.equal(suggestPrice(15000, 20), 18800); // 18.750 -> 18.800
  assert.equal(suggestPrice(15000, 0), 15000);
  assert.equal(suggestPrice(1000, 10, 500), 1500); // kelipatan lain
  assert.equal(suggestPrice(0, 10), null);
  assert.equal(suggestPrice(1000, 100), null);
  assert.equal(suggestPrice(1000, -5), null);
  assert.equal(suggestPrice(1000, Number.NaN), null);
});

test("harga saran benar-benar mencapai target margin", () => {
  for (const cost of [1000, 2500, 3400, 9000, 15000, 66000, 72500]) {
    for (const target of [5, 7.5, 10, 15, 25]) {
      const p = suggestPrice(cost, target)!;
      assert.ok(marginPct(p, cost)! >= target - 1e-9, `modal ${cost}, target ${target}: saran ${p}`);
      assert.ok(p - 100 < (cost * 100) / (100 - target), `tidak lebih tinggi dari yang perlu: ${p}`);
    }
  }
});

test("margin keseluruhan memakai bobot penjualan, bukan rata-rata margin tiap barang", () => {
  // Galon: jual 60 x 19.000, modal 15.000 (margin 21%); Beras: jual 5 x 72.000, modal 66.000 (margin 8,3%)
  const galon = { gross: 60 * 19000, cost: 60 * 15000 };
  const beras = { gross: 5 * 72000, cost: 5 * 66000 };
  const total = marginPct(galon.gross + beras.gross, galon.cost + beras.cost)!;
  const rataRata = (marginPct(19000, 15000)! + marginPct(72000, 66000)!) / 2;
  assert.equal(Math.round(total * 10) / 10, 18); // (1.500.000 - 1.230.000) / 1.500.000, didominasi galon
  assert.ok(Math.abs(rataRata - 14.7) < 0.1, `rata-rata ${rataRata}`);
  assert.ok(total > rataRata);
});

test("selisih poin antar periode", () => {
  assert.ok(Math.abs(pointsDelta(13.3, 12.5)! - 0.8) < 1e-9);
  assert.ok(pointsDelta(10, 12.5)! < 0);
  assert.equal(pointsDelta(null, 12), null);
  assert.equal(pointsDelta(12, null), null);
});
