# Penyiapan Supabase lengkap, dari project kosong sampai situs jalan

Terakhir diperbarui: 2026-12-02

Dokumen ini menggantikan `supabase-setup.md` dan `supabase-setup-2b.md` yang
terpecah per tahap. Isinya semua yang dibutuhkan, berurutan, dari project
Supabase yang benar-benar baru.

Pakai dokumen ini kalau:

- project Supabase harus dibuat ulang
- kamu ingin project kedua untuk percobaan, terpisah dari yang dipakai situs
- kamu lupa sebuah pengaturan dan ingin memeriksanya

Seluruh SQL di sini **aman dijalankan berulang kali**. Kalau sesuatu sudah ada,
ia dilewati, bukan menghasilkan galat. Jadi kalau kamu ragu sebuah langkah
sudah dijalankan atau belum, jalankan saja lagi.

---

## 1. Buat project

**supabase.com**, **New project**. Pilih region yang paling dekat, misalnya
Singapore. Simpan kata sandi basis data yang diberikan di tempat aman; itu
bukan kata sandi akun adminmu dan tidak dipakai situs ini.

---

## 2. Satu blok SQL untuk semuanya

**SQL Editor**, tempel seluruh blok di bawah **sekaligus dari baris pertama
sampai terakhir**, lalu **Run**.

Jangan dipotong jadi beberapa kali Run. Blok yang terpotong adalah cara baris
`grant` terlewat, dan tanpa `grant` situs gagal dibangun dengan galat 401 yang
sebabnya tidak jelas. Itu benar-benar terjadi saat penyiapan pertama.

```sql
-- ============================================================
-- 1. Fungsi pemicu, dipakai ketiga tabel
-- ============================================================
create or replace function set_diperbarui()
returns trigger language plpgsql as $fn$
begin
  new.diperbarui = now();
  return new;
end $fn$;

-- ============================================================
-- 2. Tabel pengaturan, satu baris berisi kontak dan kebijakan
-- ============================================================
create table if not exists pengaturan (
  id              int primary key default 1 check (id = 1),
  whatsapp        text,
  instagram       text,
  email           text,
  jam_operasional text,
  dp              text,
  pembatalan      text,
  area            text[] not null default '{}',
  diperbarui      timestamptz not null default now()
);

insert into pengaturan (id, area)
values (1, array['Bandung','Subang','Cimahi','Jakarta'])
on conflict (id) do nothing;

-- Izin tabel. Ini LAPIS TERPISAH dari aturan akses baris, dan wajib ada.
-- Aturan akses baris menentukan baris mana yang boleh disentuh, sedangkan
-- grant menentukan boleh menyentuh tabelnya sama sekali atau tidak.
grant select on public.pengaturan to anon;
grant select, update on public.pengaturan to authenticated;

alter table pengaturan enable row level security;

drop policy if exists "publik boleh baca" on pengaturan;
create policy "publik boleh baca" on pengaturan
  for select using (true);

drop policy if exists "login boleh ubah" on pengaturan;
create policy "login boleh ubah" on pengaturan
  for update to authenticated using (true) with check (true);

drop trigger if exists pengaturan_diperbarui on pengaturan;
create trigger pengaturan_diperbarui
  before update on pengaturan
  for each row execute function set_diperbarui();

-- ============================================================
-- 3. Tabel foto, dua puluh posisi tetap
-- ============================================================
create table if not exists foto (
  slot        text primary key,
  berkas      text,
  alt         text,
  keterangan  text,
  kategori    text,
  lebar       int,
  tinggi      int,
  diperbarui  timestamptz not null default now()
);

insert into foto (slot) values
  ('hero'),
  ('acara-01'), ('acara-02'), ('acara-03'), ('acara-04'), ('acara-05'),
  ('beranda-01'), ('beranda-02'), ('beranda-03'), ('beranda-04'),
  ('plat-01'), ('plat-02'), ('plat-03'), ('plat-04'), ('plat-05'),
  ('plat-06'), ('plat-07'), ('plat-08'), ('plat-09'),
  ('perias')
on conflict (slot) do nothing;

-- Kategori kesembilan posisi portofolio WAJIB terisi dan WAJIB salah satu dari
-- enam nilai di bawah. Filter di halaman portofolio hanya mengenal keenamnya,
-- dan foto berkategori kosong atau asing hilang dari semua filter termasuk
-- tombol "Semua". Karena itu build sengaja digagalkan kalau ada yang tidak sah,
-- bukan dibiarkan jalan dengan foto yang menghilang diam-diam.
-- Keenam nilai sah: soft-glam, natural, adat, anak, photoshoot, proses.
update foto set keterangan = 'Rias pengantin'              where slot = 'beranda-01';
update foto set keterangan = 'Lamaran'                     where slot = 'beranda-02';
update foto set keterangan = 'Natural look'                where slot = 'beranda-03';
update foto set keterangan = 'Kids makeup'                 where slot = 'beranda-04';

update foto set keterangan = 'Soft glam, resepsi malam',     kategori = 'soft-glam'  where slot = 'plat-01';
update foto set keterangan = 'Soft glam, kulit lembap',      kategori = 'soft-glam'  where slot = 'plat-02';
update foto set keterangan = 'Natural, akad pagi',           kategori = 'natural'    where slot = 'plat-03';
update foto set keterangan = 'Adat, aksen emas',             kategori = 'adat'       where slot = 'plat-04';
update foto set keterangan = 'Photoshoot, lampu studio',     kategori = 'photoshoot' where slot = 'plat-05';
update foto set keterangan = 'Natural, cahaya matahari',     kategori = 'natural'    where slot = 'plat-06';
update foto set keterangan = 'Kids makeup, pentas sekolah',  kategori = 'anak'       where slot = 'plat-07';
update foto set keterangan = 'Soft glam, acara siang',       kategori = 'soft-glam'  where slot = 'plat-08';
update foto set keterangan = 'Persiapan alat sebelum mulai', kategori = 'proses'     where slot = 'plat-09';

grant select on public.foto to anon;
grant select, update on public.foto to authenticated;

alter table foto enable row level security;

drop policy if exists "publik boleh baca" on foto;
create policy "publik boleh baca" on foto
  for select using (true);

drop policy if exists "login boleh ubah" on foto;
create policy "login boleh ubah" on foto
  for update to authenticated using (true) with check (true);

drop trigger if exists foto_diperbarui on foto;
create trigger foto_diperbarui
  before update on foto
  for each row execute function set_diperbarui();

-- ============================================================
-- 4. Tabel profil, satu baris per akun yang bisa masuk ke /admin
-- ============================================================
-- Nama, jabatan, dan foto yang tampil di kanan atas /admin. Isinya TIDAK
-- pernah dibaca saat situs dibangun dan tidak pernah tampil di situs publik;
-- ia hanya dilihat orang yang sudah masuk ke ruang kerja.
--
-- Kunci utamanya langsung menunjuk auth.users(id), jadi satu baris memang
-- milik satu akun, dan akun yang dihapus membawa barisnya ikut terhapus.
create table if not exists profil (
  id          uuid primary key references auth.users(id) on delete cascade,
  nama        text,
  jabatan     text,
  foto        text,
  diperbarui  timestamptz not null default now()
);

-- Tidak ada grant untuk anon sama sekali, dan itu disengaja. Tabel ini
-- satu-satunya yang memuat nama orang; pengunjung situs tidak punya urusan
-- dengan isinya. Kunci publishable yang dipakai tanpa login akan ditolak
-- dengan 42501 permission denied, bukan menerima senarai kosong.
grant select, insert, update on public.profil to authenticated;

alter table profil enable row level security;

-- Ketiga kebijakan memakai syarat yang sama, id = auth.uid(). Itu yang
-- membuat profil milik MASING-MASING akun, bukan dipakai bersama: orang kedua
-- yang kamu buatkan akun tidak bisa membaca, membuat, apalagi mengubah baris
-- milik orang pertama. with check pada insert dan update mencegah seseorang
-- menyisipkan baris atas nama id orang lain.
drop policy if exists "baca profil sendiri" on profil;
create policy "baca profil sendiri" on profil
  for select to authenticated using (id = auth.uid());

drop policy if exists "buat profil sendiri" on profil;
create policy "buat profil sendiri" on profil
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "ubah profil sendiri" on profil;
create policy "ubah profil sendiri" on profil
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Tidak ada kebijakan delete. Baris profil dibuat sendiri oleh halaman admin
-- saat seseorang menyimpan untuk pertama kali, lalu diperbarui seterusnya;
-- tidak ada tombol yang menghapusnya, dan akun yang dihapus sudah ditangani
-- on delete cascade di atas.

drop trigger if exists profil_diperbarui on profil;
create trigger profil_diperbarui
  before update on profil
  for each row execute function set_diperbarui();
```

Hasil yang benar: **Success. No rows returned**.

### Kenapa dibuat begini

`check (id = 1)` memaksa tabel pengaturan hanya boleh punya satu baris. Tanpa
itu, suatu hari akan ada dua baris yang saling bertentangan dan tidak ada yang
tahu mana yang dipakai situs.

Tabel `pengaturan` dan `foto` **tidak punya kebijakan insert maupun delete**,
jadi keduanya ditolak secara bawaan, bahkan setelah login. Barisnya dibuat
sekali di sini dan tidak pernah ditambah atau dihapus. Dua puluh posisi foto
terkunci sampai ada tahap yang sengaja membukanya.

Tabel `profil` justru harus boleh insert, dan itu bedanya: barisnya **tidak**
dibuat di blok SQL ini. Satu baris untuk satu akun, dan akunnya belum tentu
sudah ada saat blok ini dijalankan. Halaman admin membuat barisnya sendiri saat
seseorang menyimpan profilnya untuk pertama kali, dengan `id` yang diambil dari
sesinya, dan `with check (id = auth.uid())` memastikan ia hanya bisa membuat
baris untuk dirinya sendiri. Sebelum itu, kanan atas `/admin` menampilkan
alamat email akun beserta lingkaran berisi inisial, bukan pesan galat: belum
adanya baris memang keadaan awal yang wajar.

Nilai `null` berarti belum diisi, dan situs menggambar penanda kosong, bukan
tautan yang tidak membawa ke mana-mana.

---

## 3. Matikan pendaftaran publik

**Authentication**, **Sign In / Providers**, **Email**, lalu matikan
**Allow new users to sign up**.

Jangan dilewati. Supabase mengizinkan pendaftaran secara bawaan. Tanpa langkah
ini, orang asing bisa mendaftar sendiri, lolos pemeriksaan "sudah login", lalu
mengganti nomor WhatsApp di situsmu dengan nomornya sendiri. Kebijakan
`to authenticated` di atas tidak berarti apa-apa selama siapa pun bisa menjadi
`authenticated`.

---

## 4. Buat akun admin pertama

**Authentication**, **Users**, **Add user**, **Create new user**.

Isi email dan kata sandi. Ini akun pertama yang bisa masuk ke `/admin`. Kata
sandinya hanya kamu yang tahu; jangan pernah menuliskannya ke berkas, kode,
atau percakapan.

---

## 4b. Menambah akun untuk orang lain

Kalau kamu ingin orang kepercayaanmu ikut mengelola isi situs, jangan
menyalakan pendaftaran. Buatkan akunnya sendiri lewat dasbor:

1. **Authentication**
2. **Users**
3. **Add user**
4. **Create new user**
5. Isi email dan kata sandi awal, lalu **Create user**

Beri tahu dia email dan kata sandi awalnya lewat jalur yang kamu percaya, dan
minta dia menggantinya. Nama, jabatan, dan fotonya diisi dia sendiri lewat
**Ubah profil** di blok profil kanan atas `/admin`. Profil itu milik akunnya,
tidak dipakai bersama, dan tidak bisa disentuh akun lain.

### Pendaftaran publik tetap harus mati

Langkah 3 tidak boleh dibatalkan, berapa pun akun yang kamu tambahkan.
Menambah akun lewat dasbor **tidak** membutuhkan pendaftaran publik yang
menyala.

Kalau kamu menyalakannya, siapa pun di internet yang menemukan `/admin` bisa
mendaftar sendiri dengan email apa pun, saat itu juga menjadi `authenticated`,
dan setiap kebijakan di dokumen ini yang berbunyi `to authenticated` berlaku
untuknya juga. Artinya orang asing bisa mengganti nomor WhatsApp di halaman
kontakmu dengan nomornya sendiri, mengganti foto, atau mengosongkan area
layanan. Pendaftaran yang menyala membuat seluruh lapisan keamanan di dokumen
ini tidak berarti apa-apa.

### Akun tambahan punya akses penuh

Belum ada pembedaan peran di proyek ini. Tidak ada akun "hanya bisa melihat",
tidak ada akun "hanya boleh mengunggah foto". Setiap akun yang bisa masuk bisa:

- mengubah ketujuh kolom di ruang Pengaturan, termasuk nomor WhatsApp dan
  alamat email yang dipakai calon klien untuk menghubungimu
- mengunggah, mengganti, dan menghapus kedua puluh foto situs
- memicu build ulang situs berkali-kali

Satu-satunya yang **tidak** bisa disentuh akun lain adalah profil orang lain,
karena tabel `profil` mengunci tiap baris ke pemiliknya.

Jadi tambahkan akun hanya untuk orang yang kamu percaya sepenuhnya atas isi
situs. Mencabutnya: **Authentication**, **Users**, cari barisnya, hapus
akunnya. Baris profilnya ikut terhapus sendiri.

---

## 5. Bucket penyimpanan foto

**Storage**, **New bucket**:

| Kolom | Isi |
|---|---|
| Name | `foto` (huruf kecil semua, tanpa spasi) |
| Public bucket | **dinyalakan** |
| Restrict file size | nyalakan, isi **1 MB** |
| Restrict MIME types | nyalakan, isi `image/png, image/jpeg, image/webp` |

Nama bucket **tidak bisa diubah** setelah dibuat.

Public di sini berarti siapa pun boleh **membaca**. Menulis tetap tertutup, dan
itu diatur di langkah berikutnya.

Batas 1 MB di sisi server adalah lapisan kedua. Halaman admin sudah mengecilkan
foto ke sekitar 300 KB sebelum mengirim, tapi apa pun yang berjalan di peramban
bisa dilewati orang yang tahu caranya. Batas di server tidak bisa dilewati.

---

## 6. Izin menulis ke bucket

Kembali ke **SQL Editor**, tempel sekaligus, lalu **Run**.

```sql
drop policy if exists "login boleh unggah foto" on storage.objects;
create policy "login boleh unggah foto" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'foto');

drop policy if exists "login boleh ganti foto" on storage.objects;
create policy "login boleh ganti foto" on storage.objects
  for update to authenticated
  using (bucket_id = 'foto') with check (bucket_id = 'foto');

drop policy if exists "login boleh hapus foto" on storage.objects;
create policy "login boleh hapus foto" on storage.objects
  for delete to authenticated
  using (bucket_id = 'foto');
```

Ketiganya terpakai: **insert** untuk foto baru, **update** untuk mengganti
berkas dengan nama sama, dan **delete** untuk membuang berkas lama saat sebuah
posisi diisi ulang, supaya kuota 1 GB tidak terkikis berkas yang sudah tidak
dirujuk siapa pun.

Tidak ada kebijakan **select**, dan itu disengaja. Baca publik sudah ditangani
saklar Public bucket. Mengaturnya di dua tempat berarti suatu hari keduanya
berbeda tanpa ada yang sadar.

**Kalau muncul galat `must be owner of table objects`**, project ini tidak
mengizinkan jalur SQL untuk kebijakan storage. Itu wajar di sebagian project.
Pakai menu: **Storage**, bucket `foto`, tab **Policies**, **New policy**, buat
tiga kebijakan dengan target role `authenticated` untuk INSERT, UPDATE, dan
DELETE.

---

## 7. Ambil dua nilai untuk aplikasi

**Project Settings**, **API**. Salin dua hal:

| Nama variabel | Nilainya |
|---|---|
| `PUBLIC_SUPABASE_URL` | Project URL, berakhir `.supabase.co` |
| `PUBLIC_SUPABASE_ANON_KEY` | Publishable key, diawali `sb_publishable_` |

Dua kesalahan yang pernah terjadi dan memakan waktu lama:

- **Alamatnya berhenti di `.supabase.co`.** Jangan menyalin alamat endpoint
  yang berakhir `/rest/v1/`. Pustaka Supabase menambahkan bagian itu sendiri,
  dan kalau sudah ada di nilainya, permintaan menyasar `/rest/v1/rest/v1/` dan
  tidak pernah ketemu.
- **Nama variabelnya harus persis.** Pernah terjadi kolom Key terisi potongan
  nilainya, dan satu lagi kehilangan huruf `P` di depan. Kode mencari nama itu
  persis, jadi satu huruf hilang sama saja dengan tidak diisi.

Jangan pernah menyalin kunci **service_role** atau yang diawali `sb_secret_`.
Keduanya tidak dipakai situs ini sama sekali dan tidak boleh ada di mana pun.

### Pasang di dua tempat

**Di komputermu**, berkas `.env` di akar repo:

```
PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
PUBLIC_SUPABASE_ANON_KEY=sb_publishable_xxxxx
```

**Di Vercel**, Settings, Environment Variables. Keduanya bertipe **Config**,
bukan Secret, dan dicentang untuk **Production dan Preview**.

Config, bukan Secret, karena awalan `PUBLIC_` memerintahkan Astro menyisipkan
nilainya ke berkas JavaScript yang diunduh setiap pengunjung. Keduanya memang
akan terbaca siapa pun lewat View Source. Menandainya Secret tidak menambah
keamanan sedikit pun, tapi membuatmu tidak bisa membacanya lagi untuk
dicocokkan. Yang menjaga kunci itu adalah aturan akses baris, bukan
kerahasiaannya.

---

## 8. Deploy Hook di Vercel

**Settings**, **Git**, gulir ke **Deploy Hooks**. Nama `supabase-cms`, branch
`main`, **Create Hook**. Salin alamatnya.

**Alamat ini rahasia.** Siapa pun yang memilikinya bisa memicu build situsmu
berulang-ulang. Jangan menaruhnya di kode, dokumen, atau percakapan. Tempatnya
hanya di konfigurasi Supabase pada langkah berikutnya.

---

## 9. Dua webhook

**Integrations**, **Database Webhooks**. Kalau diminta memasang ekstensi
`pg_net`, pasang; itu yang memberi basis data kemampuan memanggil alamat luar.

Buat **dua** hook dengan isi yang sama kecuali nama dan tabelnya:

| Kolom | Hook pertama | Hook kedua |
|---|---|---|
| Name | `bangun_ulang_situs` | `bangun_ulang_situs_foto` |
| Table | `pengaturan` | `foto` |
| Events | **Update** saja | **Update** saja |
| Type | HTTP Request | HTTP Request |
| Method | POST | POST |
| URL | alamat Deploy Hook | alamat Deploy Hook yang sama |

Hanya **Update** yang dicentang. Kedua tabel memang tidak pernah ditambah atau
dihapus barisnya, jadi mencentang yang lain hanya menambah kemungkinan build
terpicu tanpa sebab.

---

## 10. Buktikan semuanya benar

Jalankan dari akar repo. Jangan percaya pada tampilan dasbor saja; kebijakan
bisa ada tapi salah role dan tetap terlihat benar di daftar.

```bash
set -a; . ./.env; set +a

# Kedua tabel terbaca publik, dan isinya benar
python tools/verify/check_keamanan.py
python tools/verify/check_keamanan_foto.py

# Situs bisa dibangun dengan data dari project ini
npm run build
python tools/verify/check_static.py dist
```

Yang diharapkan: `0 masalah` pada ketiganya, dan build lulus.

Kedua skrip keamanan itu dimulai dengan **kontrol positif**: membuktikan bahwa
permintaan yang seharusnya berhasil memang berhasil. Kalau itu gagal, skripnya
berhenti dan tidak menjalankan sisanya. Tanpa kontrol positif, kunci yang salah
membuat semua permintaan ditolak termasuk yang memang diharap ditolak, dan
skripnya akan melaporkan `0 masalah` tepat ketika ia sudah tidak menguji apa
pun. Itu pernah terjadi dan terukur.

Dua hal yang hanya bisa kamu buktikan sendiri, karena butuh sesi login:

1. Buka `/admin`, login, ubah satu nilai, Simpan. Pesannya harus berubah jadi
   "Sudah tayang" dalam satu sampai tiga menit.
2. Unggah satu foto. Harus muncul di situs setelah build ulang selesai.
3. Buka **Ubah profil** di blok profil kanan atas, isi nama, lalu Simpan.
   Kanan atas harus langsung berganti dari alamat email menjadi namamu. Itu
   yang membuktikan baris `profil` pertama memang bisa dibuat, karena sebelum
   penyimpanan pertama barisnya belum ada. Profil **tidak** memicu build
   ulang, jadi jangan menunggu pesan "Sudah tayang" di sini.

---

## Kalau project tertidur

Tier gratis dijeda setelah **tujuh hari tanpa aktivitas**. Gejalanya: alamat
project tidak bisa dihubungi sama sekali, bahkan tidak ada di DNS, dan `/admin`
tidak bisa dipakai.

**Situs yang hidup tidak terpengaruh.** Data dicetak ke dalam halaman saat
situs dibangun, jadi pengunjung tidak pernah menyentuh Supabase. Project boleh
tertidur dan situsmu tetap melayani calon klien seperti biasa. Ini konsekuensi
yang disengaja dari rancangannya, bukan cacat.

Yang berhenti hanyalah kemampuan **mengubah** isi situs.

Membangunkannya: masuk ke dasbor Supabase, buka project yang bertanda
**Paused**, klik **Restore** atau **Resume**. Datanya utuh; yang dijeda
layanannya, bukan isinya.

Build ulang selama project tertidur akan **gagal**, dan itu juga disengaja.
Vercel tetap menyajikan versi sebelumnya, jadi situsmu tidak pernah kehilangan
nomor kontaknya karena basis data sedang tidur.

---

## Dua puluh kunci posisi foto

Untuk rujukan kalau kamu perlu memeriksanya langsung lewat SQL.

| Kunci | Tempatnya |
|---|---|
| `hero` | Beranda, foto utama |
| `acara-01` sampai `acara-05` | Beranda, kartu kategori: Wedding, Lamaran, Pre-wedding, Wisuda, Photoshoot |
| `beranda-01` sampai `beranda-04` | Beranda, deretan karya pilihan |
| `plat-01` sampai `plat-09` | Portofolio |
| `perias` | Halaman Tentang |

Nama berkas dibuat otomatis berbentuk `<slot>-<penanda waktu>.jpg`, misalnya
`plat-07-1764038400000.jpg`. Penanda waktu mencegah peramban menyajikan foto
lama setelah diganti. Kamu tidak pernah perlu mengetik nama berkas.

Foto profil tinggal di bucket `foto` yang sama, tapi namanya selalu diawali
`profil-` dan memuat id akun pemiliknya, misalnya
`profil-8f3c1a2e-....-1764038400000.jpg`. Awalannya memisahkannya dari kedua
puluh foto situs saat kamu melihat isi bucket, dan id akun di dalamnya yang
membuat dua orang tidak pernah saling menimpa foto profil.
