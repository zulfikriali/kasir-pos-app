# Kasir POS

Aplikasi point of sale untuk toko — **Next.js 16 (App Router) + PostgreSQL + Drizzle ORM**, siap deploy ke **Vercel**.

## Fitur
- **Kasir**: cari produk / scan barcode (Enter), keranjang, diskon, bayar tunai/QRIS/transfer, kembalian otomatis, cetak struk
- **Diskon**: kotak centang "Diskon" di kasir memunculkan kolom; pilih nominal (Rp) atau persen (%, mis. 2, 5, 10, atau 2,5) yang otomatis mengurangi harga barang (tidak memotong biaya antar). Keuntungan di Dashboard sudah dikurangi diskon
- **Harga tengkulak**: tiap produk bisa punya harga tengkulak (kosong = sama dengan harga jual). Kasir memilih "Tengkulak" di keranjang, harga langsung berganti. Biaya antar tengkulak dihitung per item (tarif x jumlah item); pembeli umum tetap biaya per pesanan. Pembayaran harus lunas (tanpa utang)
- **Pengiriman**: kotak centang "Kirim / diantar" di layar kasir memunculkan kolom biaya antar; total otomatis bertambah. Biaya antar tampil di struk dan riwayat, serta ikut omzet dan laba (diantar pegawai sendiri)
- **Stok**: berkurang otomatis & atomik saat transaksi; penjualan ditolak bila stok tidak cukup
- **Produk** (admin): tambah/edit/nonaktifkan, harga jual & modal, SKU, lacak stok on/off
- **Impor Excel** (admin): menu Produk > Impor Excel. Unduh template (berisi daftar kategori terbaru), isi, unggah, lihat pratinjau, lalu impor. SKU yang sudah ada (atau, tanpa SKU, nama yang sama) dilewati; kategori baru dibuat setelah disetujui di pratinjau; maks. 2.000 produk dan 4 MB per file (.xlsx)
- **Kategori** (admin): dipilih lewat dropdown di form produk; jenis kategori bisa ditambah, diubah namanya (produk ikut diperbarui), dan dihapus (hanya bila belum dipakai produk) lewat tombol "Kategori"; nama unik tanpa membedakan huruf besar/kecil
- **Riwayat & struk**: kasir hanya melihat transaksinya sendiri, admin melihat semua
- **Dashboard** (admin, halaman utama saat aplikasi dibuka; akun kasir langsung ke layar Kasir di `/kasir`): pendapatan dan keuntungan hari ini, 7 atau 30 hari terakhir (tampilan Tabel atau Grafik batang pendapatan dan keuntungan per hari), per jenis pembeli, produk terlaris, stok menipis; peringatan bila ada produk tanpa harga modal
- **Ikon aplikasi**: ikon tanaman-koin (Icons8) untuk tab browser, layar utama HP/tablet (manifest, mode aplikasi), dan header; halaman login memakai ikon keranjang belanja. Atribusi Icons8 ada di footer halaman login (syarat lisensi gratis); jangan dihapus kecuali berlangganan Icons8 Pro
- **Uji cetak langsung** (admin, alamat `/uji-printer`, halaman uji sementara): mencoba mencetak struk langsung dari Chrome ke printer lewat Web Bluetooth (printer BLE) atau WebUSB (kabel), tanpa aplikasi lain; mencatat hasil sambungan untuk dibagikan
- **Cetak langsung ke printer Bluetooth** (tanpa aplikasi lain): tombol "Cetak" di layar struk dan di jendela "Transaksi berhasil"; di layar Kasir ada "Sambung printer" dan pilihan "Cetak struk otomatis setelah bayar". Memakai Web Bluetooth, jadi hanya di Chrome dan hanya untuk printer BLE (diuji dengan RPP02N / ECOPRINT MP-58C, kertas thermal 58 mm, 32 kolom). Printer dipilih satu kali; sesudah itu disambung ulang otomatis (saat layar Kasir dibuka, saat tab aktif lagi, saat printer sempat tidur, dan sebelum mencetak). Setelah halaman dimuat ulang, penyambungan otomatis butuh Chrome yang menyimpan izin Bluetooth (chrome://flags, "Use the new permissions backend for Web Bluetooth" = Enabled); tanpa itu printer harus dipilih lagi setelah muat ulang, dan layar Kasir menampilkan petunjuknya
- **Struk siap printer thermal 58 mm**: isi struk disusun per baris 32 kolom (`lib/receipt.ts`) dan dipakai untuk tampilan layar serta pembentuk perintah ESC/POS yang dikirim ke printer Bluetooth. Cetak lewat jendela cetak browser sudah tidak dipakai. Pengujian: `npm test`
- **Laporan margin keseluruhan** (admin, menu Laporan): margin barang dari penjualan nyata (7/30/90 hari, dibandingkan periode sebelumnya) dengan diskon dan biaya antar dipisah sampai ke keuntungan akhir, margin potensial dari stok sekarang (nilai jual, modal tertanam), dan rincian per kategori
- **Laporan margin per barang** (admin, menu Laporan): margin tiap barang (rupiah dan persen) dari harga jual dan modal, penanda Rugi / Tipis / Modal kosong, saran harga jual untuk mencapai target margin (bawaan 10%, bisa diubah), margin harga tengkulak, penjualan dan keuntungan per barang dalam 7/30/90 hari, serta ubah harga jual / tengkulak / modal langsung di baris
- **Laporan Barang Fast Moving dan Slow Moving** (admin, menu Laporan): 10 barang Fast Moving / terlaris (urut jumlah terjual / penjualan / keuntungan, periode 7/30/90 hari) dengan perkiraan stok cukup berapa hari, dan daftar barang Slow Moving / mati (bawaan tidak laku 60 hari, bisa 30/60/90/180) beserta modal yang tertahan; produk baru dan produk tanpa pelacakan stok tidak dianggap slow moving
- **Pembatalan transaksi** (admin): transaksi ditandai batal beserta alasan, stok dikembalikan, tidak dihitung di laporan; catatan tidak dihapus
- **Kelola akun** (admin): tambah kasir/admin, ubah nama & role, reset password, nonaktifkan akun; semua pengguna dapat mengganti password sendiri (menu nama di pojok kanan atas)
- **Mode gelap**: pilihan tema Sistem / Terang / Gelap di menu atas (bawaan mengikuti pengaturan perangkat, pilihan tersimpan di browser)
- **Login** dengan role `admin` / `kasir`; status akun & role dicek ke database di setiap permintaan, jadi akun yang dinonaktifkan langsung terputus; harga selalu diambil dari database (tidak bisa dimanipulasi dari browser)

## Menjalankan lokal
```bash
npm install
cp .env.example .env.local        # isi DATABASE_URL, SESSION_SECRET, ADMIN_PASSWORD
npm run db:migrate                # buat tabel
SEED_DEMO=1 npm run db:seed       # buat admin (+ produk contoh jika SEED_DEMO=1)
npm run dev                       # http://localhost:3000
```

## Deploy ke Vercel
1. Push repo ke GitHub, lalu **Import** di Vercel.
2. Tambahkan database: tab **Storage** → Neon / Postgres (Marketplace). `DATABASE_URL` terisi otomatis
   (jika nama variabelnya `POSTGRES_URL`, buat `DATABASE_URL` dengan nilai yang sama).
3. Tambahkan Environment Variables: `SESSION_SECRET` (`openssl rand -base64 32`),
   opsional `NEXT_PUBLIC_STORE_NAME` (menimpa nama toko; bawaan: "Toko Barokah Abadi", diatur di `lib/config.ts`).
4. Jalankan migrasi & buat admin **sekali** dari komputer Anda, dengan `DATABASE_URL` milik Vercel:
   ```bash
   DATABASE_URL="postgres://..." npm run db:migrate
   DATABASE_URL="postgres://..." ADMIN_PASSWORD="passwordkuat" npm run db:seed
   ```
5. Deploy. Selesai.

## Mengubah skema database
Edit `lib/db/schema.ts` → `npm run db:generate` → `npm run db:migrate` → commit folder `drizzle/`.

## Struktur
```
actions/      server actions (login, produk, checkout)
app/(app)/    halaman terproteksi: dashboard (utama), kasir, produk, riwayat
lib/db/       skema & koneksi Drizzle
proxy.ts      redirect ke /login bila belum masuk
scripts/      migrate & seed
```
