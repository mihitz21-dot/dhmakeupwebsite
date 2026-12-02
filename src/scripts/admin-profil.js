// Profil akun yang sedang masuk: blok di kanan atas beserta menunya, dan ruang
// Profil tempat mengubahnya.
//
// Profil milik MASING-MASING akun, bukan dipakai bersama. Tabel `profil`
// berkunci utama `id uuid references auth.users(id)`, dan kebijakannya
// mengunci tiap orang ke barisnya sendiri lewat `id = auth.uid()`. Jadi satu
// baris per akun, dan nama berkas fotonya memuat id akun itu supaya dua orang
// tidak pernah saling menimpa berkas di bucket.
//
// Barisnya belum ada untuk akun mana pun. "Belum ada baris" di sini BUKAN
// galat: ia keadaan awal yang wajar, ditangani maybeSingle() saat membaca dan
// upsert() saat menyimpan, jadi penyimpanan pertama membuat barisnya sendiri.
import { supabase } from '../lib/supabase';
import { terjemah, tulisKabar, buat } from './admin-umum.js';
import { kecilkan } from './kecilkan.js';
// Alamat berkas di bucket dirangkai di satu tempat saja, di admin-foto.js.
// Foto profil tinggal di bucket `foto` yang sama, jadi ia memakai perangkai
// yang sama, bukan salinannya.
import { alamatFoto } from './admin-foto.js';
// Pemindah ruang milik admin.js dipakai apa adanya, sama seperti yang
// dilakukan panel Dashboard. Tidak ada pemindah ruang kedua di berkas ini.
import { pilihRuang } from './admin.js';

const el = (id) => document.getElementById(id);

// Foto profil tidak perlu 1600 piksel seperti foto situs. Ia hanya pernah
// digambar sebagai lingkaran 40 piksel di kanan atas dan 96 piksel di ruang
// Profil. 512 memberi ruang untuk layar ber-DPR 2 pada lingkaran terbesar,
// dengan kelonggaran, tanpa mengunggah piksel yang tidak akan pernah dilihat
// siapa pun. Angkanya diberikan ke kecilkan() sebagai argumen kedua, yang
// bawaannya tetap 1600, jadi foto situs tidak terpengaruh sama sekali.
const MAKS_SISI_PROFIL = 512;

// Awalan nama berkas. Ia yang memisahkan foto profil dari kedua puluh foto
// situs di dalam bucket yang sama, jadi daftar isi bucket tetap bisa dibaca
// manusia dan tidak ada skrip yang keliru menganggap foto profil sebagai foto
// sebuah posisi di situs.
const AWALAN = 'profil-';

// Akun yang sedang masuk. Email selalu ada; itu satu-satunya yang pasti ada,
// jadi ia yang dipakai saat `nama` masih kosong.
let akun = { id: '', email: '' };
let profil = { nama: null, jabatan: null, foto: null };

// --------------------------------------------------------------- tampilan

// Nama yang ditampilkan. Kalau `nama` masih kosong, yang tampil alamat email
// akun itu, bukan kekosongan: blok tanpa tulisan apa pun terbaca sebagai blok
// yang gagal memuat.
function namaTampil() {
  const n = (profil.nama || '').trim();
  return n || akun.email || 'Akun tanpa email';
}

// Inisial untuk lingkaran saat foto masih kosong. Diambil dari nama kalau ada,
// kalau belum dari bagian depan alamat email. Dua huruf kalau ada dua kata,
// satu kalau hanya satu, jadi lingkaran kecil tidak pernah penuh huruf.
export function inisial(nama, email) {
  const sumber = (nama || '').trim() || String(email || '').split('@')[0];
  const kata = sumber.split(/[\s._+-]+/).filter(Boolean);
  if (kata.length === 0) return '?';
  const dua = kata.length > 1
    ? kata[0][0] + kata[kata.length - 1][0]
    : kata[0][0];
  return dua.toUpperCase();
}

// Lingkaran foto. Dua keadaan dan hanya dua: ada fotonya, atau lingkaran
// berisi inisial. Tidak ada keadaan ketiga, jadi tidak ada kotak kosong dan
// tidak ada ikon orang generik yang sama untuk semua akun.
function gambarAvatar(wadah) {
  if (profil.foto) {
    const img = buat('img', 'adm-avatar__img');
    img.src = alamatFoto(profil.foto);
    // alt dikosongkan dengan sengaja: nama akun sudah tertulis sebagai teks di
    // sebelah lingkaran ini, dan pembaca layar tidak perlu mendengarnya dua
    // kali. Di ruang Profil namanya juga sudah ada di kolom isian di bawahnya.
    img.alt = '';
    img.width = 96; img.height = 96;
    wadah.replaceChildren(img);
    wadah.removeAttribute('data-inisial');
    return;
  }
  wadah.replaceChildren(
    buat('span', 'adm-avatar__inisial', inisial(profil.nama, akun.email)));
  wadah.setAttribute('data-inisial', 'ya');
}

// Blok di kanan atas: foto, nama, jabatan di bawahnya.
function gambarBlok() {
  gambarAvatar(el('adm-profil-foto'));
  el('adm-profil-nama').textContent = namaTampil();

  // Jabatan yang masih kosong TIDAK digambar sebagai baris hampa. Barisnya
  // disembunyikan seluruhnya, jadi blok ini menyusut rapi menjadi satu baris
  // nama, bukan satu baris nama ditambah ruang kosong yang tak jelas untuk
  // apa.
  const jab = el('adm-profil-jabatan');
  const j = (profil.jabatan || '').trim();
  jab.textContent = j;
  jab.hidden = j === '';
}

// --------------------------------------------------------------- menu kecil

let menuTerbuka = false;

function tutupMenu(kembalikanFokus) {
  if (!menuTerbuka) return;
  menuTerbuka = false;
  el('adm-profil-menu').hidden = true;
  el('adm-profil-btn').setAttribute('aria-expanded', 'false');
  document.removeEventListener('keydown', padaTombol, true);
  document.removeEventListener('click', padaKlikLuar, true);
  if (kembalikanFokus) el('adm-profil-btn').focus();
}

function bukaMenu() {
  if (menuTerbuka) return;
  menuTerbuka = true;
  el('adm-profil-menu').hidden = false;
  el('adm-profil-btn').setAttribute('aria-expanded', 'true');
  document.addEventListener('keydown', padaTombol, true);
  document.addEventListener('click', padaKlikLuar, true);
  // Butir pertama difokuskan, jadi menu yang dibuka dengan Enter atau Spasi
  // bisa langsung dijalani papan ketik tanpa menebak di mana fokusnya berada.
  el('adm-profil-ubah').focus();
}

function padaTombol(e) {
  if (e.key === 'Escape') {
    e.preventDefault();
    tutupMenu(true);
    return;
  }
  // Panah naik-turun berputar di antara kedua butir. Tab dibiarkan apa adanya
  // dan menutup menunya, karena menu ini dua butir, bukan sebuah dialog yang
  // boleh memerangkap fokus.
  const butir = [el('adm-profil-ubah'), el('adm-keluar')];
  const i = butir.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const arah = e.key === 'ArrowDown' ? 1 : -1;
    const dari = i < 0 ? (arah > 0 ? -1 : 0) : i;
    butir[(dari + arah + butir.length) % butir.length].focus();
    return;
  }
  if (e.key === 'Tab') tutupMenu(false);
}

// Klik di luar blok profil menutup menunya. Fokus dikembalikan ke blok profil
// HANYA kalau yang diklik bukan kendali yang bisa menerima fokus sendiri:
// merebut fokus dari kolom isian yang baru saja diklik orang akan membuat
// huruf yang ia ketik berikutnya hilang.
function padaKlikLuar(e) {
  if (el('adm-profil').contains(e.target)) return;
  const kendali = e.target.closest(
    'a[href], button, input, select, textarea, summary, [tabindex]');
  tutupMenu(!kendali);
}

function siapkanMenu() {
  el('adm-profil-btn').addEventListener('click', () => {
    if (menuTerbuka) tutupMenu(true);
    else bukaMenu();
  });

  // Kedua butir menutup menunya sesudah dijalankan. Tombol Keluar punya
  // pendengarnya sendiri di admin.js dan tidak disentuh di sini; yang
  // ditambahkan cuma penutupan menunya.
  el('adm-profil-ubah').addEventListener('click', () => {
    tutupMenu(false);
    pilihRuang('profil');
    // Fokus pindah ke judul ruang yang baru terbuka, bukan tinggal di blok
    // profil di kanan atas. Tanpa itu, orang yang memakai papan ketik menekan
    // "Ubah profil" lalu tidak tahu apa pun yang berubah.
    const judul = el('judul-profil');
    judul.tabIndex = -1;
    judul.focus();
  });
  el('adm-keluar').addEventListener('click', () => tutupMenu(false));
}

// --------------------------------------------------------------- ruang Profil

function kabar(state, judul, teks) {
  tulisKabar(el('adm-profil-hasil'), state, judul, teks);
}

function bidang(id, label, nilai, petunjuk) {
  const b = buat('div', 'field');
  const lab = buat('label', null, label);
  lab.setAttribute('for', id);
  const inp = buat('input');
  inp.type = 'text'; inp.id = id;
  inp.value = nilai || '';
  inp.autocomplete = 'off';
  b.appendChild(lab); b.appendChild(inp);
  if (petunjuk) {
    const p = buat('p', 'field__hint', petunjuk);
    p.id = id + '-hint';
    inp.setAttribute('aria-describedby', p.id);
    b.appendChild(p);
  }
  return b;
}

// Seluruh ruang dibangun ulang setiap kali profilnya berubah, dengan alasan
// yang sama dengan muatFoto(): tombol "Hapus foto" hanya ada kalau fotonya
// ada, dan pratinjaunya harus ikut berganti.
function gambarRuang() {
  const isi = el('adm-profil-isi');

  const form = buat('form', 'form adm-profil-form');
  form.id = 'adm-profil-form';
  form.noValidate = true;

  const atas = buat('div', 'adm-profil-foto');
  const pratinjau = buat('div', 'adm-avatar adm-avatar--besar');
  pratinjau.id = 'adm-profil-besar';
  atas.appendChild(pratinjau);

  const aksi = buat('div', 'adm-profil-foto__aksi');
  const labBerkas = buat('label', 'adm-profil-foto__label', 'Ganti foto profil');
  labBerkas.setAttribute('for', 'adm-profil-berkas');
  const berkas = buat('input');
  berkas.type = 'file'; berkas.accept = 'image/*,.heic,.heif'; berkas.id = 'adm-profil-berkas';
  const petunjuk = buat('p', 'field__hint',
    'Foto dikecilkan di peramban ke sisi ' + MAKS_SISI_PROFIL +
    ' piksel sebelum dikirim, jadi foto langsung dari kamera ponsel tidak masalah.');
  petunjuk.id = 'adm-profil-berkas-hint';
  berkas.setAttribute('aria-describedby', petunjuk.id);
  aksi.appendChild(labBerkas);
  aksi.appendChild(berkas);
  aksi.appendChild(petunjuk);

  if (profil.foto) {
    const hapus = buat('button', 'btn btn--quiet', 'Hapus foto');
    hapus.type = 'button';
    hapus.id = 'adm-profil-hapus';
    hapus.addEventListener('click', hapusFoto);
    aksi.appendChild(hapus);
  }
  atas.appendChild(aksi);
  form.appendChild(atas);

  form.appendChild(bidang('adm-profil-f-nama', 'Nama', profil.nama,
    'Dikosongkan berarti kanan atas menampilkan alamat email akun ini, karena itu satu-satunya yang pasti ada.'));
  form.appendChild(bidang('adm-profil-f-jabatan', 'Jabatan', profil.jabatan,
    'Tulisan kecil di bawah nama, misalnya Pemilik atau Admin. Boleh dikosongkan.'));

  const baris = buat('div', 'btn-row');
  const simpan = buat('button', 'btn btn--primary', 'Simpan profil');
  simpan.type = 'submit';
  simpan.id = 'adm-profil-simpan';
  baris.appendChild(simpan);
  form.appendChild(baris);

  const hasil = buat('div', 'outcome');
  hasil.id = 'adm-profil-hasil';
  hasil.setAttribute('data-state', 'empty');
  hasil.setAttribute('role', 'status');
  hasil.setAttribute('aria-live', 'polite');
  hasil.appendChild(buat('p', 'outcome__title', 'Belum ada perubahan'));

  form.addEventListener('submit', simpanProfil);
  isi.replaceChildren(form, hasil);
  gambarAvatar(pratinjau);
}

// Nilai yang dikosongkan dikembalikan menjadi null, bukan string kosong,
// supaya "belum pernah diisi" dan "sengaja dikosongkan" tidak jadi dua keadaan
// berbeda yang harus diperiksa di dua tempat.
function kosongJadiNull(v) {
  const t = String(v || '').trim();
  return t === '' ? null : t;
}

// Satu penulisan baris, dipakai tombol Simpan maupun tombol Hapus foto.
// upsert, bukan update: barisnya belum ada untuk akun mana pun, jadi
// penyimpanan pertama harus MEMBUATNYA. Kebijakan tabel mengizinkan insert
// dan update selama `id = auth.uid()`, dan `id` di sini memang id akun yang
// sedang masuk.
async function tulisBaris(muatan) {
  return supabase.from('profil')
    .upsert({ id: akun.id, ...muatan }, { onConflict: 'id' })
    .select('nama, jabatan, foto')
    .single();
}

async function simpanProfil(e) {
  e.preventDefault();
  const tombol = el('adm-profil-simpan');
  const berkas = el('adm-profil-berkas').files[0];
  const muatan = {
    nama: kosongJadiNull(el('adm-profil-f-nama').value),
    jabatan: kosongJadiNull(el('adm-profil-f-jabatan').value),
  };

  tombol.disabled = true;

  // Berkas baru dikecilkan dan diunggah dulu, sebelum baris disentuh. Kalau
  // pengecilannya gagal, tidak ada apa pun yang sudah berubah di basis data.
  let namaBaru = null;
  if (berkas) {
    kabar('empty', 'Menyiapkan foto', 'Mengecilkan sebelum dikirim.');
    let hasil;
    try {
      hasil = await kecilkan(berkas, MAKS_SISI_PROFIL);
    } catch (err) {
      tombol.disabled = false;
      kabar('error', 'Foto ditolak', err.message);
      return;
    }
    // Nama berkas memuat id akun. Tanpa itu, dua orang yang sama-sama
    // mengunggah foto profil akan menulis ke berkas yang sama dan saling
    // menimpa. Penanda waktu di belakangnya mencegah peramban menyajikan foto
    // lama sesudah diganti.
    namaBaru = AWALAN + akun.id + '-' + Date.now() + '.jpg';
    kabar('empty', 'Mengunggah foto',
      Math.round(hasil.blob.size / 1024) + ' KB, ' +
      hasil.lebar + ' kali ' + hasil.tinggi + ' piksel.');
    try {
      const u = await supabase.storage.from('foto')
        .upload(namaBaru, hasil.blob, { contentType: 'image/jpeg' });
      if (u.error) throw u.error;
    } catch (err) {
      tombol.disabled = false;
      kabar('error', 'Gagal mengunggah foto', terjemah(err.message || String(err)));
      return;
    }
    muatan.foto = namaBaru;
  }

  kabar('empty', 'Menyimpan', 'Mengirim ke basis data.');
  const lama = profil.foto;

  let data;
  try {
    const r = await tulisBaris(muatan);
    if (r.error) throw r.error;
    data = r.data;
  } catch (err) {
    tombol.disabled = false;
    kabar('error', 'Gagal menyimpan profil', terjemah(err.message || String(err)));
    return;
  }

  // Berkas lama dibuang SESUDAH barisnya menunjuk yang baru, urutan yang sama
  // dengan unggah foto situs di admin-foto.js. Kalau urutannya dibalik dan
  // penyimpanan gagal di tengah, barisnya masih menunjuk berkas yang sudah
  // tidak ada, dan fotonya hilang tanpa bisa dikembalikan.
  if (namaBaru && lama && lama !== namaBaru) {
    await supabase.storage.from('foto').remove([lama]);
  }

  profil = { nama: data.nama, jabatan: data.jabatan, foto: data.foto };
  gambarBlok();
  gambarRuang();
  // Profil TIDAK memicu build ulang situs, dan kabarnya tidak boleh berjanji
  // sebaliknya. Tidak ada satu pun nilai di tabel ini yang dibaca saat situs
  // dibangun, dan tidak ada webhook di atasnya.
  kabar('ready', 'Profil tersimpan',
    'Perubahannya langsung terlihat di kanan atas. Profil tidak tampil di situs publik, jadi situs tidak dibangun ulang.');
  el('adm-profil-f-nama').focus();
}

async function hapusFoto() {
  const tombol = el('adm-profil-hapus');
  tombol.disabled = true;
  kabar('empty', 'Menghapus foto', 'Mengirim ke basis data.');

  const lama = profil.foto;
  let data;
  try {
    const r = await tulisBaris({
      nama: kosongJadiNull(el('adm-profil-f-nama').value),
      jabatan: kosongJadiNull(el('adm-profil-f-jabatan').value),
      foto: null,
    });
    if (r.error) throw r.error;
    data = r.data;
  } catch (err) {
    tombol.disabled = false;
    kabar('error', 'Gagal menghapus foto', terjemah(err.message || String(err)));
    return;
  }

  if (lama) await supabase.storage.from('foto').remove([lama]);

  profil = { nama: data.nama, jabatan: data.jabatan, foto: data.foto };
  gambarBlok();
  gambarRuang();
  kabar('ready', 'Foto terhapus',
    'Kanan atas kembali memakai lingkaran berisi inisial.');
}

// --------------------------------------------------------------- pintu masuk

// Dipanggil sesudah sesi ditemukan maupun sesudah login, dengan user dari
// Supabase. Blok di kanan atas digambar DULU dari email, sebelum barisnya
// diambil: email sudah pasti ada, dan blok yang kosong selama pengambilan
// terbaca sebagai blok yang gagal.
export async function muatProfil(user) {
  akun = { id: user.id, email: user.email || '' };
  // Keadaan dikosongkan dulu. Tanpa ini, keluar lalu masuk dengan akun lain
  // akan menampilkan foto dan jabatan orang sebelumnya sampai pengambilan
  // selesai.
  profil = { nama: null, jabatan: null, foto: null };
  gambarBlok();
  gambarRuang();

  let data = null;
  let galat = null;
  try {
    // maybeSingle, bukan single: single menganggap "tidak ada baris" sebagai
    // galat PGRST116, dan di sini tidak ada baris adalah keadaan yang wajar,
    // bukan kegagalan. Halaman tidak boleh menampilkan galat untuk itu.
    const r = await supabase.from('profil')
      .select('nama, jabatan, foto').eq('id', akun.id).maybeSingle();
    if (r.error) throw r.error;
    data = r.data;
  } catch (e) {
    galat = e;
  }

  if (galat) {
    // Pengambilan yang gagal tidak mengosongkan blok di kanan atas: email
    // tetap tampil, dan sebabnya ditulis di ruang Profil, satu-satunya tempat
    // yang memang membicarakan profil.
    kabar('error', 'Gagal mengambil profil',
      terjemah(galat.message || String(galat)));
    return;
  }

  if (!data) {
    // Belum ada barisnya. Ini keadaan yang berlaku sekarang untuk semua akun,
    // dan ia dikatakan apa adanya, bukan sebagai galat.
    kabar('empty', 'Profil belum pernah diisi',
      'Kanan atas memakai alamat email akun ini dan lingkaran berisi inisial. ' +
      'Menyimpan pertama kali membuat barisnya.');
    return;
  }

  profil = { nama: data.nama, jabatan: data.jabatan, foto: data.foto };
  gambarBlok();
  gambarRuang();
}

siapkanMenu();
