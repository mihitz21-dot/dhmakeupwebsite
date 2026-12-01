# Menambah akun untuk orang lain

Terakhir diperbarui: 2026-12-02

Panduan ini untuk memberi orang lain akses ke halaman `/admin`, misalnya
asisten atau keluarga yang membantu mengurus situs.

Tidak ada kode yang perlu diubah. Semuanya dikerjakan dari dasbor Supabase, dan
akunnya langsung bisa dipakai begitu dibuat.

---

## Sebelum mulai, baca ini

**Akun yang kamu buat punya akses PENUH.** Belum ada pembedaan peran di situs
ini. Siapa pun yang bisa masuk ke `/admin` bisa mengubah semuanya: mengunggah
dan menghapus foto, mengganti nomor WhatsApp, mengubah kebijakan DP, dan
mengubah daftar area layanan.

Tidak ada cara membatasi seseorang hanya boleh mengunggah foto tanpa bisa
menyentuh nomor kontak. Itu butuh tabel peran dan aturan akses baru per tabel,
dan belum dibangun.

Jadi berikan akun hanya kepada orang yang kamu percaya sepenuhnya.

**Satu hal yang TIDAK boleh dilakukan:** jangan menyalakan pendaftaran publik
di Authentication. Membuat akun lewat dasbor tidak membutuhkannya. Kalau
dinyalakan, siapa pun di internet bisa mendaftar sendiri, lolos pemeriksaan
"sudah login", lalu mengganti nomor WhatsApp di situsmu dengan nomornya
sendiri.

---

## 1. Buat akunnya

Buka **supabase.com**, masuk ke project situs ini.

Di menu kiri pilih **Authentication**, lalu **Users**.

Klik **Add user**, lalu pilih **Create new user**.

Isi dua kolom:

| Kolom | Isi |
|---|---|
| Email | alamat email orangnya |
| Password | kata sandi awal yang kamu tentukan |

Kalau ada pilihan **Auto Confirm User**, **nyalakan**. Tanpa itu, akunnya
menunggu konfirmasi lewat email dan orangnya tidak bisa langsung masuk.

Klik **Create user**. Selesai. Namanya akan muncul di daftar Users.

---

## 2. Beri tahu orangnya

Dia butuh tiga hal:

1. Alamatnya: **https://dhmakeupwebsite.vercel.app/admin**
2. Email yang kamu daftarkan
3. Kata sandi yang kamu buat

**Jangan mengirim kata sandi lewat chat yang sama dengan alamatnya.** Kirim
alamat dan email lewat WhatsApp, lalu kata sandinya lewat jalur lain, misalnya
disebutkan langsung saat bertemu atau ditelepon. Kalau ponselnya dipinjam orang
atau chatnya terbaca, dua potong informasi di satu tempat sudah cukup untuk
masuk.

Minta dia **mengganti kata sandinya sendiri** setelah masuk pertama kali, dan
jangan memakai kata sandi yang sama dengan akun lain miliknya.

---

## 3. Dia mengatur profilnya sendiri

Setelah masuk, dia bisa mengatur foto, nama, dan jabatannya lewat blok profil
di kanan atas, pilih **Ubah profil**.

Profil tiap akun terpisah. Dia mengganti fotonya tidak akan mengubah fotomu,
dan sebaliknya. Itu alasan profil disimpan di tabelnya sendiri dan dikunci ke
masing-masing akun.

---

## Mencabut akses

Kalau orangnya berhenti membantu, atau kata sandinya bocor:

**Authentication**, **Users**, cari barisnya, klik titik tiga di ujung kanan,
pilih **Delete user**.

Dia langsung tidak bisa masuk lagi. Foto dan pengaturan yang pernah dia ubah
tetap ada; yang dicabut hanya aksesnya.

Kalau kamu cuma ingin menghentikan sementara tanpa menghapus, ganti saja kata
sandinya lewat menu yang sama dan jangan beri tahu yang baru.

---

## Kalau ada masalah

**"Invalid login credentials"** saat dia mencoba masuk.

Email atau kata sandinya salah. Periksa ejaan emailnya di daftar Users, lalu
atur ulang kata sandinya dari dasbor dan beri tahu yang baru.

**Dia bisa masuk tapi halamannya kosong atau memutar terus.**

Kemungkinan besar project Supabase sedang tertidur. Tier gratis dijeda setelah
tujuh hari tanpa aktivitas. Buka dasbor Supabase, cari project bertanda
**Paused**, klik **Restore**, tunggu beberapa menit.

Situs publiknya tidak terpengaruh saat itu terjadi; yang berhenti hanya
kemampuan mengubah isinya.

**Dia mengunggah foto tapi situs tidak berubah.**

Itu wajar untuk satu sampai tiga menit pertama. Situs dibangun ulang setiap ada
perubahan, dan butuh waktu. Halaman admin akan berubah sendiri jadi "Sudah
tayang" kalau sudah selesai.

Kalau lebih dari lima menit dan tidak berubah, berarti ada yang salah di
pembangunan ulangnya. Kabari, dan periksa tab Deployments di Vercel.

---

## Yang belum ada, supaya kamu tahu batasnya

- **Tidak ada pembedaan peran.** Semua akun setara dan berakses penuh.
- **Tidak ada catatan siapa mengubah apa.** Kalau sebuah foto terhapus, tidak
  ada cara mengetahui akun mana yang menghapusnya.
- **Tidak ada pemulihan foto yang terhapus.** Berkas lama dibuang saat diganti,
  supaya kuota penyimpanan tidak terkikis. Simpan sendiri foto aslimu.
- **Tidak ada batas jumlah akun**, tapi tiap akun adalah satu orang lagi yang
  bisa mengubah apa pun. Tambahkan seperlunya saja.

Ketiga hal pertama bisa dibangun kalau suatu saat dibutuhkan, tapi semuanya
pekerjaan tersendiri, bukan pengaturan yang tinggal dinyalakan.
