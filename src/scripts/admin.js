import { supabase } from '../lib/supabase';
import {
  terjemah, tulisKabar, kabarPenuh,
  pantauBuild, hentikanPantau,
} from './admin-umum.js';
import { muatFoto } from './admin-foto.js';
import { muatDasbor } from './admin-dasbor.js';
import { muatProfil } from './admin-profil.js';
import { muatUlasan } from './admin-ulasan.js';

const el = (id) => document.getElementById(id);

const tampil = (id, ya) => { el(id).hidden = !ya; };

function keadaan(nama) {
  tampil('adm-memuat', nama === 'memuat');
  tampil('adm-login', nama === 'login');
  tampil('adm-panel', nama === 'panel');
}

// Menu samping. Tiap nama dipakai dua kali: id tombolnya `nav-<nama>` dan id
// bagian isinya `ruang-<nama>`. Urutannya sama dengan MENU di admin.astro.
//
// Butir menu yang masih redup (Layanan & Paket, Booking, Halaman Website)
// SENGAJA tidak ada di sini. Butir itu digambar sebagai <span>
// ber-aria-disabled di admin.astro, bukan sebagai tombol, jadi tidak ada
// yang bisa diklik dan tidak ada ruang yang bisa dibuka di baliknya.
// Ulasan sudah TIDAK redup lagi: ruangnya ada, jadi namanya masuk daftar di
// bawah dan butirnya digambar sebagai tombol.
// Ruang Profil ikut di sini, tapi ia TIDAK punya butir di menu samping:
// jalan masuknya satu, lewat "Ubah profil" di blok profil kanan atas. Karena
// itu pilihRuang dan siapkanRuang di bawah memeriksa dulu apakah tombol
// menunya ada, bukan menganggap setiap ruang pasti punya satu.
const RUANG = ['dashboard', 'foto', 'pengaturan', 'ulasan', 'profil'];

// Hanya satu ruang yang terlihat sekaligus. aria-current menandai yang
// sedang dibuka untuk pembaca layar; kelas menandainya untuk mata.
//
// Diekspor supaya tombol di panel Dashboard memakai pemindah ruang yang SAMA
// dengan menu samping, bukan salinannya. Dua pemindah ruang berarti dua
// definisi "ruang mana yang terbuka", dan suatu hari keduanya akan berbeda.
export function pilihRuang(nama) {
  RUANG.forEach((n) => {
    const aktif = n === nama;
    const tombol = el('nav-' + n);
    if (tombol) {
      tombol.classList.toggle('is-aktif', aktif);
      if (aktif) tombol.setAttribute('aria-current', 'page');
      else tombol.removeAttribute('aria-current');
    }
    el('ruang-' + n).hidden = !aktif;
  });
  // Catatan "apa pun yang disimpan di sini membangun ulang situs" berlaku
  // untuk Foto dan Pengaturan, dan ia memang benar di sana. Di ruang Profil ia
  // bohong: tabel profil tidak dibaca saat situs dibangun dan tidak punya
  // webhook, jadi menyimpannya tidak memicu build apa pun. Catatan yang salah
  // lebih buruk daripada tidak ada catatan.
  el('adm-nota').hidden = nama === 'profil';
}

function siapkanRuang() {
  RUANG.forEach((nama) => {
    const tombol = el('nav-' + nama);
    if (tombol) tombol.addEventListener('click', () => pilihRuang(nama));
  });
  // Keadaan awal ditegaskan dari JavaScript, bukan dipercayakan ke markup,
  // supaya markup dan logika tidak bisa berbeda diam-diam.
  pilihRuang('dashboard');
}

// Kelompok foto di dalam ruang Foto. Tiap nama dipakai dua kali: id tombolnya
// `tab-<nama>` dan id wadah isinya `panel-<nama>`. Nama wadah di dalamnya
// dipasangkan dengan GRUP di admin-foto.js.
const TAB = ['beranda', 'acara', 'portofolio', 'tentang'];

// Hanya isi tab aktif yang terlihat. tabindex diputar supaya satu baris tab
// menjadi satu perhentian Tab, bukan empat, sesuai pola tab ARIA: masuk
// dengan Tab, pindah dengan panah.
//
// Diekspor dengan alasan yang sama dengan pilihRuang: tombol "Buka Beranda"
// dan kawan-kawannya di Dashboard harus membuka tab kelompok lewat pemindah
// yang sudah ada di sini.
export function pilihTab(nama, fokus) {
  TAB.forEach((n) => {
    const aktif = n === nama;
    const tombol = el('tab-' + n);
    tombol.setAttribute('aria-selected', aktif ? 'true' : 'false');
    tombol.tabIndex = aktif ? 0 : -1;
    el('panel-' + n).hidden = !aktif;
  });
  if (fokus) el('tab-' + nama).focus();
}

function siapkanTab() {
  TAB.forEach((nama, i) => {
    const tombol = el('tab-' + nama);
    tombol.addEventListener('click', () => pilihTab(nama, false));
    tombol.addEventListener('keydown', (e) => {
      let tujuan = -1;
      if (e.key === 'ArrowRight') tujuan = (i + 1) % TAB.length;
      else if (e.key === 'ArrowLeft') tujuan = (i - 1 + TAB.length) % TAB.length;
      else if (e.key === 'Home') tujuan = 0;
      else if (e.key === 'End') tujuan = TAB.length - 1;
      if (tujuan < 0) return;
      // Panah kiri dan kanan di dalam baris tab tidak boleh ikut menggulung
      // halaman atau memindahkan kursor teks.
      e.preventDefault();
      pilihTab(TAB[tujuan], true);
    });
  });
  // Keadaan awal ditegaskan dari JavaScript, bukan dipercayakan ke markup,
  // supaya markup dan logika tidak bisa berbeda diam-diam.
  pilihTab('beranda', false);
}

// Enam kolom bertipe text. Kolom area ditangani terpisah karena tipenya
// text[] di basis data, jadi formulir ini punya tujuh kolom: enam di sini
// ditambah satu kolom area.
//
// Diekspor karena panel "Yang masih perlu diisi" di Dashboard menyebut kolom
// yang masih kosong dengan label yang sama dengan label di formulir ini.
export const KOLOM = [
  ['whatsapp',        'Nomor WhatsApp',        'tel'],
  ['instagram',       'Username Instagram',    'text'],
  ['email',           'Alamat email',          'email'],
  ['jam_operasional', 'Jam balas',             'text'],
  ['dp',              'Nominal DP',            'text'],
  ['pembatalan',      'Kebijakan pembatalan',  'text'],
];

async function muatPengaturan() {
  const isi = el('adm-isi');
  isi.innerHTML = '<p class="fine">Mengambil pengaturan...</p>';

  let data;
  try {
    const hasil = await supabase
      .from('pengaturan').select('*').eq('id', 1).single();
    if (hasil.error) throw hasil.error;
    data = hasil.data;
  } catch (e) {
    kabarPenuh(isi, 'error', 'Gagal mengambil pengaturan',
      terjemah(e.message || String(e)));
    return;
  }

  // Markup disisipkan dengan value kosong. Nilainya diisi sesudah markup
  // masuk ke DOM, sebagai properti, bukan sebagai teks HTML.
  const baris = KOLOM.map(([k, label, tipe]) =>
    '<div class="field"><label for="f-' + k + '">' + label + '</label>' +
    '<input type="' + tipe + '" id="f-' + k + '" name="' + k + '"></div>'
  ).join('');

  isi.innerHTML =
    '<form id="adm-form" class="form" novalidate>' +
      '<div class="adm-baris">' + baris + '</div>' +
      '<div class="field"><label for="f-area">Area layanan, pisahkan dengan koma</label>' +
      '<input type="text" id="f-area" name="area"></div>' +
      '<div class="adm-bar"><div class="btn-row">' +
      '<button class="btn btn--primary" type="submit" id="adm-simpan">Simpan</button>' +
      '</div></div>' +
    '</form>' +
    '<div id="adm-hasil" class="outcome" data-state="empty" role="status" aria-live="polite">' +
    '<p class="outcome__title">Belum ada perubahan</p></div>';

  KOLOM.forEach(([k]) => {
    el('f-' + k).value =
      data[k] === null || data[k] === undefined ? '' : String(data[k]);
  });
  el('f-area').value = (data.area || []).join(', ');

  el('adm-form').addEventListener('submit', simpan);
}

// Kolom yang dikosongkan admin dikembalikan menjadi null, bukan string
// kosong, karena Kontak.astro hanya menggambar cip "belum diisi" saat
// nilainya persis null.
function kosongJadiNull(v) {
  const t = v.trim();
  return t === '' ? null : t;
}

async function simpan(e) {
  e.preventDefault();
  const tombol = el('adm-simpan');
  const hasil = el('adm-hasil');

  const muatan = {};
  KOLOM.forEach(([k]) => { muatan[k] = kosongJadiNull(el('f-' + k).value); });
  muatan.area = el('f-area').value.split(',')
    .map((s) => s.trim()).filter(Boolean);

  if (muatan.area.length === 0) {
    tulisKabar(hasil, 'error', 'Area layanan tidak boleh kosong',
      'Build akan gagal kalau area kosong.');
    el('f-area').focus();
    return;
  }

  tombol.disabled = true;
  tulisKabar(hasil, 'empty', 'Menyimpan', '');

  let galat = null;
  let diperbarui = null;
  try {
    // `diperbarui` diisi pemicu basis data setiap baris berubah. Nilainya
    // diminta kembali karena pemantauan build butuh waktu penyimpanan dari
    // jam server, bukan jam peramban: jam peramban bisa salah, dan kalau
    // salah perbandingannya tidak bisa dipercaya sama sekali.
    const res = await supabase
      .from('pengaturan').update(muatan).eq('id', 1)
      .select('diperbarui').single();
    galat = res.error;
    diperbarui = res.data ? res.data.diperbarui : null;
  } catch (err) {
    galat = err;
  }

  tombol.disabled = false;

  if (galat) {
    tulisKabar(hasil, 'error', 'Gagal menyimpan',
      terjemah(galat.message || String(galat)));
    return;
  }

  // Tanpa waktu simpan dari server tidak ada yang bisa dibandingkan. Halaman
  // ini TIDAK diam-diam jatuh ke "penandanya beda berarti sudah tayang",
  // karena penanda yang beda belum membuktikan build itu membawa perubahan
  // yang baru disimpan. Lebih baik mengaku tidak bisa memantau.
  if (!diperbarui) {
    hentikanPantau();
    tulisKabar(hasil, 'ready', 'Tersimpan, tapi build tidak bisa dipantau',
      'Perubahan sudah masuk basis data. Server tidak mengembalikan waktu ' +
      'penyimpanan, jadi halaman ini tidak bisa memastikan build mana yang ' +
      'membawa perubahanmu. Periksa tab Deployments di Vercel.');
    return;
  }

  tulisKabar(hasil, 'ready', 'Tersimpan',
    'Situs sedang dibangun ulang, sekitar dua menit.');
  pantauBuild(hasil, diperbarui);
}

// Satu pintu masuk untuk seluruh isi panel, dipakai sesudah sesi ditemukan
// maupun sesudah login. Dashboard didahulukan karena itu ruang yang terbuka
// pertama; dua ruang lain diisi di belakangnya.
async function muatPanel(user) {
  // Profil didahulukan di antrean asinkron karena blok di kanan atas adalah
  // satu-satunya bagian panel yang sudah terlihat sebelum ruang mana pun
  // selesai diisi, dan yang terbaca di sana saat ini cuma "Memuat profil".
  const profil = muatProfil(user);
  muatDasbor();
  await muatPengaturan();
  await muatFoto();
  await muatUlasan();
  await profil;
}

async function mulai() {
  keadaan('memuat');
  // Tanpa try/catch, Supabase yang tidak terjangkau membuat halaman ini
  // berhenti selamanya di tulisan "Memeriksa sesi", dan satu-satunya
  // petunjuknya cuma di konsol peramban. Tier gratis Supabase memang dijeda
  // setelah tujuh hari tanpa aktivitas, jadi keadaan ini akan benar-benar
  // terjadi. Lebih baik jatuh ke formulir login dengan sebab yang terbaca.
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (data.session) {
      keadaan('panel');
      await muatPanel(data.session.user);
      return;
    }
    keadaan('login');
  } catch (e) {
    keadaan('login');
    el('adm-login-err').textContent =
      'Tidak bisa memeriksa sesi. ' + terjemah(e.message || String(e));
  }
}

el('adm-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const tombol = el('adm-masuk');
  const galat = el('adm-login-err');
  galat.textContent = '';
  tombol.disabled = true;
  tombol.textContent = 'Masuk...';

  // Dua jalur di bawah ini bisa MELEMPAR, bukan sekadar mengembalikan galat,
  // dan keduanya meninggalkan halaman dalam keadaan yang tidak bisa dipulihkan
  // pemakainya sendiri:
  //
  //   signInWithPassword melempar -> tombol tinggal selamanya disabled
  //     bertuliskan "Masuk...", dan satu-satunya jalan keluar memuat ulang
  //     halaman. Jalur ini mungkin tidak pernah tercapai karena auth-js
  //     mengubah kegagalan jaringan menjadi galat yang dikembalikan, tapi
  //     "mungkin tidak pernah" bukan alasan membiarkannya.
  //
  //   muatPanel melempar -> panel sudah terlanjur ditampilkan sebelum isinya
  //     dimuat, jadi pemiliknya melihat ruang kosong tanpa penjelasan. Ini
  //     JAUH lebih mudah terjadi: muatPanel membaca empat tabel sekaligus, dan
  //     project Supabase tier gratis memang dijeda setelah tujuh hari sepi.
  let data;
  try {
    const r = await supabase.auth.signInWithPassword({
      email: el('adm-email').value.trim(),
      password: el('adm-sandi').value,
    });
    if (r.error) {
      tombol.disabled = false;
      tombol.textContent = 'Masuk';
      galat.textContent = 'Gagal masuk. ' + terjemah(r.error.message);
      el('adm-email').focus();
      return;
    }
    data = r.data;
  } catch (err) {
    tombol.disabled = false;
    tombol.textContent = 'Masuk';
    galat.textContent = 'Gagal masuk. ' + terjemah(err.message || String(err));
    el('adm-email').focus();
    return;
  }

  tombol.disabled = false;
  tombol.textContent = 'Masuk';

  try {
    keadaan('panel');
    await muatPanel(data.user);
  } catch (err) {
    // Sesinya sendiri SAH; yang gagal cuma memuat isinya. Jadi jangan
    // melemparkan pemiliknya kembali ke layar login seolah sandinya salah.
    keadaan('login');
    galat.textContent =
      'Masuk berhasil, tapi isi ruang kerja gagal dimuat. ' +
      terjemah(err.message || String(err)) + ' Coba masuk lagi sebentar lagi.';
  }
});

el('adm-keluar').addEventListener('click', async () => {
  // Pemantau yang dibiarkan hidup akan terus menengok situs dan menulis
  // pesan ke panel sesudah sesinya berakhir.
  hentikanPantau();
  await supabase.auth.signOut();
  keadaan('login');
});

// Keempat kartu Dashboard memotret keadaan saat halaman dibuka. Sesudah
// sebuah build selesai, angkanya basi sampai halaman dimuat ulang, jadi ada
// satu tombol yang menghitungnya lagi tanpa memuat ulang seisi panel.
el('adm-segarkan').addEventListener('click', async () => {
  const tombol = el('adm-segarkan');
  tombol.disabled = true;
  await muatDasbor();
  tombol.disabled = false;
});

siapkanRuang();
siapkanTab();
mulai();
