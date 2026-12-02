# Rencana ke depan, situs DH Makeup Studio

Terakhir diperbarui: 2026-11-24

Dokumen ini daftar pekerjaan, bukan janji jadwal. Urutannya bisa berubah, dan
memang sebaiknya berubah kalau ternyata ada yang lebih mendesak.

Tiap butir ditandai siapa yang mengerjakan:

- **(kode)** dikerjakan di repo ini
- **(kamu)** hanya bisa dikerjakan pemilik situs
- **(berdua)** butuh keduanya

---

## Sudah selesai

| Tahap | Isi | Keadaan |
|---|---|---|
| 1 | Situs lama dipindah ke Astro, GitHub, dan Vercel | Selesai, terbukti identik dengan versi lama |
| 2a | Tujuh nilai pengaturan bisa diubah lewat `/admin` | Selesai, terbukti ujung ke ujung |
| 2b-1 | Dua puluh posisi foto bisa diisi lewat `/admin` | Selesai, terbukti ujung ke ujung 2026-12-02 |
| Menu | Halaman admin dibagi lima tab | Selesai, sudah tayang |

---

## Menunggu sekarang

### A. Isi sembilan belas posisi foto sisanya **(kamu)**

Satu posisi sudah terisi: Portofolio 01. Sisanya menunggu.

Tiap unggahan memicu satu build, jadi jangan menunggu dua menit di tiap foto.
Unggah beruntun saja, build-nya mengantre dan yang terakhir membawa semuanya.

**Tombolnya ada dua, dan bedanya penting.** "Unggah" mengirim foto sekaligus
menyimpan tulisan. "Simpan tulisan saja" tidak menyentuh foto sama sekali.
Salah pilih tidak memberi pesan galat, karena keduanya memang berhasil.

Foto iPhone berformat HEIC diubah sendiri ke JPG di peramban, jadi bisa
diunggah apa adanya. Pengubahnya baru diunduh kalau memang ada berkas HEIC,
jadi unggahan JPG biasa tidak ikut menanggung biayanya.

Satu hal yang belum terukur: apakah arah putar foto HEIC tetap benar sesudah
diubah. Itu baru bisa dibuktikan dengan satu foto HEIC sungguhan dari
iPhone-mu. Kalau hasilnya miring, kabari.

---

## Yang menurutku paling berdampak, dan tidak satu pun soal kode

### C. Google Business Profile **(kamu)**

Daftar gratis di `business.google.com`.

Untuk pencarian seperti "MUA Bandung" atau "makeup wedding Subang", Google
menampilkan peta berisi tiga nama di atas semua hasil situs. Situs sesempurna
apa pun kalah dari yang ada di peta itu. Yang menentukan peringkat di sana
terutama jumlah ulasan dan foto, dan kamu punya modal yang tidak semua orang
punya: klien yang sudah banyak.

### D. Kumpulkan dan pilih dua puluh foto **(kamu)**

Pekerjaan memilih, bukan pekerjaan teknis. Dua puluh posisi butuh dua puluh
foto, masing-masing dengan satu kalimat keterangan.

Situs makeup artist tanpa foto lebih lemah daripada Instagram biasa, karena
orang menilai perias dari hasil riasan.

### E. Domain sendiri **(berdua)**

Sekitar 150 sampai 200 ribu setahun untuk `.com`.

`dhmakeupwebsite.vercel.app` terbaca sebagai situs percobaan, dan sulit
disebutkan lisan. Kalau dibeli, ada satu baris konfigurasi yang harus diubah
supaya canonical dan sitemap ikut pindah. Kalau itu terlewat, Google melihat
dua situs berisi hal yang sama dan membagi nilainya.

---

## Tahap berikutnya, urut menurut manfaat

### Tahap 3: booking dan kalender **(kode)**

Formulir booking tersimpan ke basis data, acaranya masuk Google Calendar
otomatis, dan ada notifikasi saat ada booking baru.

**Arsitektur yang sudah diputuskan (2026-12-02):**
- Formulir booking di situs → simpan ke Supabase
- Supabase webhook → Edge Function → Google Calendar API
- Event masuk kalender pemilik → alert HP lewat aplikasi Google Calendar
- Tidak pakai Fonnte, tidak kirim apa-apa ke klien dulu (bisa ditambah nanti)
- Notifikasi ke pemilik lewat Google Calendar bawaan, tidak butuh layanan tambahan

Kunaikkan ke atas 2b-2 dan 2c setelah tahu kliennya sudah banyak. Yang
melelahkan orang dengan klien banyak biasanya mengatur jadwal, menagih DP, dan
menjawab pertanyaan yang sama berulang kali. Dua tahap di bawah ini tidak
menyentuh itu sama sekali.

### Tahap 2b-2: portofolio berjumlah bebas **(kode)**

Menambah, menghapus, dan mengurutkan foto portofolio sendiri, plus memilih gaya
riasannya untuk filter.

Sengaja ditunda. Setelah kamu mengisi sembilan bingkai yang ada, kamu akan tahu
sendiri apakah sembilan itu kurang. Kalau ternyata cukup, tahap ini bisa
ditunda lama.

### Tahap 2c: paket, harga, dan naskah **(kode)**

Mengubah daftar paket, harga, nama kategori, dan naskah halaman lewat `/admin`,
tanpa menyentuh kode.

Mendesak kalau harganya sering berubah. Kalau setahun sekali, tidak mendesak.

### Tahap 4: ulasan klien **(kode)**

Ulasan bisa ditambah lewat `/admin` dengan moderasi. Sekarang ulasan di situs
masih tertulis di kode.

### Fonnte: notifikasi WhatsApp **(berdua)**

Sudah diputuskan sejak awal akan disiapkan tapi tidak dinyalakan. Menyala
sendiri begitu tokennya diisi. Butuh akun Fonnte berbayar.

---

## Yang sengaja TIDAK dikerjakan, dan alasannya

**Mengukur jumlah pengunjung.** Sempat kusarankan, lalu kutarik setelah tahu
klien datang dari mulut ke mulut dan Instagram. Menghitung pengunjung situs
tidak akan memberi tahu apa pun yang mengubah keputusan.

**Blog atau artikel.** Butuh tulisan rutin untuk ada gunanya, dan itu pekerjaan
berat yang hasilnya lama. Untuk jasa lokal, Google Business Profile jauh lebih
cepat membuahkan hasil.

**Memakai kunci rahasia Supabase.** Seluruh rancangan sengaja tidak
memerlukannya. Keamanannya bersandar pada aturan akses baris, yang sudah diukur
bekerja, bukan pada menyembunyikan kunci.

---

## Rujukan

- [supabase-penyiapan-lengkap.md](supabase-penyiapan-lengkap.md) berisi seluruh
  penyiapan Supabase dari project kosong sampai situs jalan, termasuk apa yang
  harus dilakukan kalau project tertidur. Seluruh SQL di dalamnya aman
  dijalankan berulang kali.
