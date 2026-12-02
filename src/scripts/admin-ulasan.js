// Ruang Ulasan: daftar ulasan yang ada, satu formulir tambah, dan per ulasan
// satu saklar tampil, satu tombol simpan, serta satu tombol hapus.
//
// TIDAK ada satu pun innerHTML di berkas ini, dan itu bukan kerapian belaka.
// Isi ulasan adalah teks bebas yang diketik manusia, dan sebagian klien akan
// mengetik tanda kutip, tanda kurung sudut, atau menempel potongan tautan.
// Teks bebas yang dirangkai ke dalam string HTML berubah menjadi markup pada
// ulasan pertama yang memuat tanda kurung sudut, dan yang jebol bukan cuma
// tampilannya: halaman admin ini memuat tombol hapus. Semua teks di bawah
// masuk lewat createElement dan textContent.
import { supabase } from '../lib/supabase';
import {
  terjemah, tulisKabar, pantauBuild, hentikanPantau, buat,
} from './admin-umum.js';

const el = (id) => document.getElementById(id);

// Batas panjang yang sama dipasang dua kali: sebagai atribut maxlength di
// admin.astro supaya peramban menolak lebih dulu, dan di sini supaya teks yang
// masuk lewat jalan lain tetap tertolak dengan pesan yang terbaca. Kolom
// `nama` dan `isi` bertipe text tanpa batas di basis data, jadi batas ini
// sepenuhnya keputusan tampilan: nama 200 karakter memecah kartu di halaman
// publik, dan ulasan 20 ribu karakter bukan ulasan.
const BATAS_NAMA = 80;
const BATAS_ISI = 1200;

// --- waktu server ----------------------------------------------------------
//
// Pemantauan build membandingkan waktu build situs dengan waktu perubahan
// terakhir, dan waktu perubahan itu HARUS datang dari server: jam peramban
// bisa salah, dan kalau salah perbandingannya tidak bisa dipercaya sama
// sekali. Untuk simpan, tambah, dan saklar, waktunya datang dari kolom
// `diperbarui` yang diisi pemicu basis data lalu diminta kembali lewat
// .select().
//
// Penghapusan tidak punya baris yang bisa dimintai kolom itu: barisnya sudah
// tidak ada. Memakai `diperbarui` baris yang baru dihapus justru berbahaya,
// karena nilainya lebih TUA dari saat penghapusan, sehingga build yang
// berjalan sebelum penghapusan akan lolos pemeriksaan dan halaman ini berkata
// "sudah tayang" padahal ulasannya masih terpampang di situs.
//
// Yang dipakai adalah header Date dari situsnya sendiri, server yang sama yang
// nanti menyajikan penanda `dibangun` yang dibandingkan dengan waktu ini.
// Permintaannya HEAD, jadi tidak ada halaman yang diunduh dan tidak ada apa
// pun yang ditulis; alamatnya sama-asal dengan halaman admin, jadi seluruh
// headernya terbaca tanpa urusan CORS. `?t=` beserta cache no-store memakai
// cara yang sama dengan ambilPenanda di admin-umum.js supaya jawabannya datang
// dari server, bukan dari cache peramban.
//
// Jam ini BUKAN jam yang menulis `diperbarui`, dan itu memang kompromi yang
// disengaja. Yang dihindari adalah jam peramban, yang bisa diatur sendiri oleh
// pemakainya dan sering salah berjam-jam; dua jam server di cloud yang
// keduanya tersinkron NTP sudah cukup dekat untuk perbandingan berselang
// menit. Kalau headernya tidak ada, fungsi ini mengembalikan null dan
// pemanggilnya mengaku tidak bisa memantau, bukan jatuh ke jam peramban.
async function waktuServer() {
  try {
    const r = await fetch(location.origin + '/?t=' + Date.now(),
      { method: 'HEAD', cache: 'no-store' });
    const h = r.headers.get('date');
    if (!h) return null;
    const t = new Date(h).getTime();
    return Number.isNaN(t) ? null : new Date(t).toISOString();
  } catch {
    return null;
  }
}

// Satu tempat untuk kalimat "tersimpan tapi build tidak bisa dipantau",
// supaya ketiga jalur perubahan tidak punya tiga kalimat yang sedikit
// berbeda.
function pantauAtauAku(kotak, waktu, judul) {
  if (waktu) {
    tulisKabar(kotak, 'ready', judul,
      'Situs sedang dibangun ulang, sekitar dua menit.');
    pantauBuild(kotak, waktu);
    return;
  }
  hentikanPantau();
  tulisKabar(kotak, 'ready', judul + ', tapi build tidak bisa dipantau',
    'Perubahan sudah masuk basis data dan tidak hilang. Yang tidak bisa ' +
    'dipastikan hanya build ulangnya, karena server tidak memberi waktu ' +
    'penyimpanan. Periksa tab Deployments di Vercel.');
}

// --- kartu -----------------------------------------------------------------

// Kotak kabar milik satu kartu. Tersembunyi sampai ada yang perlu dikatakan,
// supaya daftar ulasan tidak berisi kotak kosong sebanyak ulasannya.
function kabar(id, state, judul, teks) {
  const k = el('ul-kabar-' + id);
  k.hidden = false;
  tulisKabar(k, state, judul, teks);
  return k;
}

function kabarDaftar(state, judul, teks) {
  const k = el('adm-ulasan-kabar-daftar');
  k.hidden = false;
  tulisKabar(k, state, judul, teks);
  return k;
}

// Cip keadaan. Inilah tempat "belum tayang" dikatakan terang-terangan, karena
// inilah kesalahpahaman yang paling mungkin terjadi di ruang ini: pemilik
// situs menyimpan ulasan, melihatnya muncul di daftar, lalu menyangka
// ulasannya sudah terlihat pengunjung. Kolom `tampil` bawaannya false.
function perbaruiCip(id, tampil) {
  const cip = el('ul-cip-' + id);
  cip.setAttribute('data-tampil', tampil ? 'ya' : 'tidak');
  cip.textContent = tampil
    ? 'Tayang, terlihat pengunjung'
    : 'Tersembunyi, belum terlihat pengunjung';

  const saklar = el('ul-saklar-' + id);
  saklar.setAttribute('aria-checked', tampil ? 'true' : 'false');
}

function bidang(id, label, nilai, panjang, baris) {
  const wadah = buat('div', 'field');
  const lab = buat('label', null, label);
  lab.setAttribute('for', id);
  wadah.appendChild(lab);

  let inp;
  if (baris) {
    inp = document.createElement('textarea');
    inp.rows = baris;
  } else {
    inp = document.createElement('input');
    inp.type = 'text';
  }
  inp.id = id;
  inp.maxLength = panjang;
  // Nilai dari basis data dipasang sebagai PROPERTI value, bukan sebagai
  // atribut di dalam sebuah string markup.
  inp.value = nilai === null || nilai === undefined ? '' : String(nilai);
  wadah.appendChild(inp);
  return wadah;
}

// Blok konfirmasi hapus. Ia tinggal di dalam kartunya dan tersembunyi sampai
// tombol Hapus ditekan, bukan dialog bawaan peramban: dialog bawaan tidak
// bisa menyebut dengan jelas ulasan siapa yang akan hilang, dan sebagian
// peramban memberi pengguna kotak centang untuk mematikannya selamanya.
// Penghapusan di sini tidak bisa dibatalkan dan tidak ada catatannya, jadi
// konfirmasinya harus tetap ada setiap kali.
function blokHapus(id, namaAwal) {
  const blok = buat('div', 'adm-ulasan-hapus');
  blok.id = 'ul-konfirmasi-' + id;
  blok.hidden = true;
  blok.setAttribute('role', 'group');

  const judul = buat('p', 'adm-ulasan-hapus__judul');
  judul.id = 'ul-konfirmasi-judul-' + id;
  judul.textContent = 'Hapus ulasan dari ' + namaAwal + '?';
  blok.setAttribute('aria-labelledby', judul.id);
  blok.appendChild(judul);

  blok.appendChild(buat('p', 'adm-ulasan-hapus__teks',
    'Tidak bisa dikembalikan. Tidak ada salinannya di tempat lain, dan tidak ' +
    'ada catatan siapa menghapus apa. Kalau yang kamu mau cuma menurunkannya ' +
    'dari situs, matikan saklar "Tampil di situs" dan ulasannya tetap tersimpan.'));

  const row = buat('div', 'btn-row');
  const ya = buat('button', 'btn btn--primary', 'Ya, hapus permanen');
  ya.type = 'button';
  ya.id = 'ul-hapus-ya-' + id;
  ya.addEventListener('click', () => hapus(id));
  const batal = buat('button', 'btn btn--quiet', 'Batal');
  batal.type = 'button';
  batal.id = 'ul-hapus-batal-' + id;
  batal.addEventListener('click', () => {
    blok.hidden = true;
    el('ul-hapus-' + id).focus();
  });
  row.appendChild(ya);
  row.appendChild(batal);
  blok.appendChild(row);
  return blok;
}

function kartu(baris) {
  const nama = String(
    baris.nama === null || baris.nama === undefined ? '' : baris.nama);
  const wadah = buat('div', 'adm-ulasan-kartu');
  wadah.id = 'ulk-' + baris.id;

  const kop = buat('div', 'adm-ulasan-kartu__kop');
  const cip = buat('span', 'adm-ulasan-cip');
  cip.id = 'ul-cip-' + baris.id;
  kop.appendChild(cip);
  wadah.appendChild(kop);

  wadah.appendChild(bidang('ul-nama-' + baris.id, 'Nama klien', nama, BATAS_NAMA, 0));
  wadah.appendChild(bidang('ul-isi-' + baris.id, 'Isi ulasan', baris.isi, BATAS_ISI, 6));

  const aksi = buat('div', 'adm-ulasan-aksi');

  // Saklar sungguhan, bukan tombol yang tulisannya berganti. role="switch"
  // membuat pembaca layar membacakan labelnya sekali lalu keadaannya
  // terpisah, jadi labelnya tetap "Tampil di situs" di kedua keadaan dan tidak
  // pernah ambigu antara "keadaan sekarang" dan "yang akan terjadi".
  const saklar = buat('button', 'adm-saklar');
  saklar.type = 'button';
  saklar.id = 'ul-saklar-' + baris.id;
  saklar.setAttribute('role', 'switch');
  saklar.setAttribute('aria-checked', 'false');
  saklar.appendChild(buat('span', 'adm-saklar__alur'));
  saklar.appendChild(buat('span', 'adm-saklar__teks', 'Tampil di situs'));
  saklar.addEventListener('click', () => gantiTampil(baris.id));
  aksi.appendChild(saklar);

  const simpan = buat('button', 'btn btn--primary', 'Simpan perubahan');
  simpan.type = 'button';
  simpan.id = 'ul-simpan-' + baris.id;
  simpan.addEventListener('click', () => simpanUbah(baris.id));
  aksi.appendChild(simpan);

  const hapusBtn = buat('button', 'btn btn--quiet', 'Hapus');
  hapusBtn.type = 'button';
  hapusBtn.id = 'ul-hapus-' + baris.id;
  hapusBtn.addEventListener('click', () => {
    el('ul-konfirmasi-' + baris.id).hidden = false;
    el('ul-hapus-batal-' + baris.id).focus();
  });
  aksi.appendChild(hapusBtn);

  wadah.appendChild(aksi);
  wadah.appendChild(blokHapus(baris.id, nama || 'tanpa nama'));

  const k = buat('div', 'outcome');
  k.id = 'ul-kabar-' + baris.id;
  k.setAttribute('data-state', 'empty');
  k.setAttribute('role', 'status');
  k.setAttribute('aria-live', 'polite');
  k.hidden = true;
  wadah.appendChild(k);

  return wadah;
}

// --- daftar ----------------------------------------------------------------

function kotakGalat(judul, teks) {
  const k = buat('div', 'outcome');
  k.setAttribute('data-state', 'error');
  k.appendChild(buat('p', 'outcome__title', judul));
  k.appendChild(buat('p', 'outcome__text', teks));
  return k;
}

// Keadaan kosong yang dirancang, bukan daftar hampa. Tabelnya memang kosong
// sekarang, dan wadah kosong tanpa kalimat terbaca sebagai daftar yang gagal
// dimuat.
function blokKosong() {
  const k = buat('div', 'outcome');
  k.setAttribute('data-state', 'empty');
  k.appendChild(buat('p', 'outcome__title', 'Belum ada satu pun ulasan'));
  k.appendChild(buat('p', 'outcome__text',
    'Tabel ulasan masih kosong, jadi halaman /ulasan sedang menampilkan ' +
    'keadaan kosongnya: judulnya mengaku halaman itu memang dibiarkan ' +
    'kosong, dan di bawahnya ada tautan ke arsip foto. Begitu ada ulasan ' +
    'yang ditayangkan, judul itu ikut berganti sendiri.'));
  k.appendChild(buat('p', 'outcome__text',
    'Pakai formulir di atas untuk memasang yang pertama. Ia masuk sebagai ' +
    'tersembunyi, jadi kamu bisa membaca ulang hasilnya sebelum menayangkannya.'));
  return k;
}

export async function muatUlasan() {
  const wadah = el('adm-ulasan-isi');

  // Seluruh kartu dibangun ulang di sini, termasuk kotak kabarnya. Pemantau
  // yang masih hidup akan menulis ke kotak yang sudah dibuang dari halaman,
  // dan pesannya tidak akan pernah terlihat siapa pun.
  hentikanPantau();
  el('adm-ulasan-kabar-daftar').hidden = true;

  wadah.replaceChildren(buat('p', 'fine', 'Mengambil daftar ulasan...'));

  let data;
  try {
    const r = await supabase
      .from('ulasan')
      .select('id, nama, isi, tampil')
      .order('dibuat', { ascending: false })
      .order('id', { ascending: false });
    if (r.error) throw r.error;
    data = r.data || [];
  } catch (e) {
    wadah.replaceChildren(kotakGalat('Gagal mengambil daftar ulasan',
      terjemah(e.message || String(e))));
    return;
  }

  if (data.length === 0) {
    wadah.replaceChildren(blokKosong());
    return;
  }

  const set = buat('div', 'adm-ulasan-set');
  for (const baris of data) set.appendChild(kartu(baris));
  wadah.replaceChildren(set);
  // Cip dan saklar diisi SESUDAH kartunya masuk DOM, karena perbaruiCip
  // mencari simpulnya lewat getElementById. Fungsi yang sama dipakai di sini
  // dan sesudah saklar ditekan, jadi keadaan awal dan keadaan sesudah
  // perubahan tidak bisa digambar dengan dua aturan yang berbeda.
  for (const baris of data) perbaruiCip(baris.id, baris.tampil === true);
}

// --- ubah ------------------------------------------------------------------

// Nama dan isi dibaca serta diperiksa di satu tempat, supaya formulir tambah
// dan tombol simpan per kartu tidak bisa punya aturan yang berbeda.
// Mengembalikan null kalau ada yang belum sah; kabarnya sudah ditulis.
function bacaIsian(kolomNama, kolomIsi, tulis) {
  const nama = kolomNama.value.trim();
  if (!nama) {
    tulis('error', 'Nama klien belum diisi',
      'Ulasan tanpa nama tidak bisa ditayangkan: pengunjung tidak punya cara ' +
      'menilai siapa yang menulisnya. Nama depan saja sudah cukup.');
    kolomNama.focus();
    return null;
  }
  if (nama.length > BATAS_NAMA) {
    tulis('error', 'Nama klien terlalu panjang',
      'Paling banyak ' + BATAS_NAMA + ' karakter, sekarang ' + nama.length + '.');
    kolomNama.focus();
    return null;
  }

  const isi = kolomIsi.value.trim();
  if (!isi) {
    tulis('error', 'Isi ulasan belum diisi',
      'Tulis kalimat klien apa adanya, tanpa dirapikan sampai berubah artinya.');
    kolomIsi.focus();
    return null;
  }
  if (isi.length > BATAS_ISI) {
    tulis('error', 'Isi ulasan terlalu panjang',
      'Paling banyak ' + BATAS_ISI + ' karakter, sekarang ' + isi.length + '.');
    kolomIsi.focus();
    return null;
  }

  return { nama, isi };
}

async function simpanUbah(id) {
  const tulis = (s, j, t) => { kabar(id, s, j, t); };
  const muatan = bacaIsian(el('ul-nama-' + id), el('ul-isi-' + id), tulis);
  if (!muatan) return;

  const tombol = el('ul-simpan-' + id);
  tombol.disabled = true;
  kabar(id, 'empty', 'Menyimpan', 'Mengirim ke basis data.');

  try {
    const s = await supabase.from('ulasan')
      .update(muatan).eq('id', id).select('diperbarui').single();
    if (s.error) throw s.error;
    tombol.disabled = false;
    // Judul kartu di blok konfirmasi hapus menyebut namanya, jadi ia ikut
    // diperbarui. Tanpa ini, membetulkan salah ketik pada nama membuat
    // konfirmasi hapus menyebut nama yang sudah tidak ada lagi di kolomnya.
    const judul = el('ul-konfirmasi-judul-' + id);
    judul.textContent = 'Hapus ulasan dari ' + (muatan.nama || 'tanpa nama') + '?';
    pantauAtauAku(el('ul-kabar-' + id),
      s.data ? s.data.diperbarui : null, 'Tersimpan');
  } catch (e) {
    tombol.disabled = false;
    kabar(id, 'error', 'Gagal menyimpan', terjemah(e.message || String(e)));
  }
}

async function gantiTampil(id) {
  const saklar = el('ul-saklar-' + id);
  const sekarang = saklar.getAttribute('aria-checked') === 'true';
  const tujuan = !sekarang;

  saklar.disabled = true;
  kabar(id, 'empty', tujuan ? 'Menayangkan' : 'Menyembunyikan',
    'Mengirim ke basis data.');

  try {
    // Keadaan baru dibaca kembali dari server lewat .select, bukan dianggap
    // sama dengan yang dikirim. Kalau kebijakan basis data menolak sebagian
    // perubahan, cip di layar tidak boleh berkata "tayang" sementara barisnya
    // masih tersembunyi.
    const s = await supabase.from('ulasan')
      .update({ tampil: tujuan }).eq('id', id)
      .select('tampil, diperbarui').single();
    if (s.error) throw s.error;

    saklar.disabled = false;
    const jadi = s.data ? s.data.tampil === true : tujuan;
    perbaruiCip(id, jadi);
    pantauAtauAku(el('ul-kabar-' + id), s.data ? s.data.diperbarui : null,
      jadi ? 'Sekarang tayang' : 'Sekarang tersembunyi');
  } catch (e) {
    saklar.disabled = false;
    // Cip dikembalikan ke keadaan sebelumnya. Tanpa ini saklar yang gagal
    // tetap tampak berpindah, dan pemilik situs akan menyangka ulasannya
    // sudah turun dari situs padahal masih tayang.
    perbaruiCip(id, sekarang);
    kabar(id, 'error', 'Gagal mengubah keadaan tampil',
      terjemah(e.message || String(e)));
  }
}

async function hapus(id) {
  const ya = el('ul-hapus-ya-' + id);
  ya.disabled = true;
  kabar(id, 'empty', 'Menghapus', 'Mengirim ke basis data.');

  try {
    // Waktu server diambil SEBELUM penghapusan, bukan sesudahnya: waktu yang
    // lebih awal dari penghapusan paling-paling membuat pemantauan menunggu
    // satu putaran lebih lama, sedangkan waktu yang lebih akhir bisa membuat
    // build yang benar dianggap belum membawa perubahan ini selamanya.
    const waktu = await waktuServer();

    const r = await supabase.from('ulasan').delete().eq('id', id).select('id');
    if (r.error) throw r.error;
    // Kebijakan basis data yang menolak penghapusan TIDAK selalu
    // mengembalikan galat: ia bisa saja menyaring barisnya sehingga nol baris
    // terhapus sementara r.error tetap null. Tanpa pemeriksaan ini halaman
    // akan berkata "terhapus" padahal ulasannya masih ada.
    if (!r.data || r.data.length === 0) {
      ya.disabled = false;
      kabar(id, 'error', 'Tidak ada yang terhapus',
        'Basis data tidak menghapus satu baris pun. Biasanya itu berarti ' +
        'sesinya sudah berakhir. Muat ulang halaman ini lalu masuk lagi.');
      return;
    }

    // Daftar digambar ulang dulu supaya kartunya hilang, kabarnya ditulis
    // sesudah itu, dan ditulis ke kotak kabar milik DAFTAR: kartu yang memuat
    // kotak kabarnya sendiri sudah tidak ada lagi di halaman.
    await muatUlasan();
    pantauAtauAku(kabarDaftar('ready', 'Terhapus', ''), waktu, 'Terhapus');
  } catch (e) {
    ya.disabled = false;
    kabar(id, 'error', 'Gagal menghapus', terjemah(e.message || String(e)));
  }
}

// --- tambah ----------------------------------------------------------------

async function tambah(e) {
  e.preventDefault();
  const kotak = el('adm-ulasan-kabar');
  const tulis = (s, j, t) => { tulisKabar(kotak, s, j, t); };
  const kolomNama = el('adm-ulasan-nama');
  // id-nya adm-ulasan-tulis, BUKAN adm-ulasan-isi. Yang kedua milik wadah
  // daftar di bawah, dan dua simpul ber-id sama membuat getElementById
  // mengembalikan yang pertama di urutan dokumen: kartu ulasan akan
  // disisipkan ke dalam textarea ini dan tidak satu pun terlihat.
  const kolomIsi = el('adm-ulasan-tulis');

  const muatan = bacaIsian(kolomNama, kolomIsi, tulis);
  if (!muatan) return;

  const tombol = el('adm-ulasan-simpan');
  tombol.disabled = true;
  tulisKabar(kotak, 'empty', 'Menyimpan', 'Mengirim ke basis data.');

  let data;
  try {
    // `tampil` TIDAK dikirim. Bawaannya false di basis data, dan
    // membiarkannya begitu berarti hanya ada satu tempat yang menentukan
    // bahwa ulasan baru tidak langsung tayang.
    const r = await supabase.from('ulasan')
      .insert(muatan).select('id, diperbarui').single();
    if (r.error) throw r.error;
    data = r.data;
  } catch (err) {
    tombol.disabled = false;
    tulisKabar(kotak, 'error', 'Gagal menyimpan ulasan baru',
      terjemah(err.message || String(err)));
    return;
  }

  tombol.disabled = false;
  kolomNama.value = '';
  kolomIsi.value = '';

  // Daftar digambar ulang dulu, kabarnya ditulis sesudah itu. muatUlasan
  // menghentikan pemantauan yang sedang jalan, jadi urutan yang dibalik akan
  // membatalkan pemantauan yang baru saja dimulai.
  await muatUlasan();
  const waktu = data ? data.diperbarui : null;
  if (waktu) {
    tulisKabar(kotak, 'ready', 'Tersimpan sebagai TERSEMBUNYI',
      'Ulasan ini belum terlihat pengunjung. Ia sudah ada di daftar di bawah; ' +
      'nyalakan saklar "Tampil di situs" di kartunya kalau sudah mau ' +
      'ditayangkan. Situs sedang dibangun ulang, sekitar dua menit.');
    pantauBuild(kotak, waktu);
  } else {
    hentikanPantau();
    tulisKabar(kotak, 'ready', 'Tersimpan sebagai TERSEMBUNYI, build tidak dipantau',
      'Ulasan ini sudah masuk basis data dan belum terlihat pengunjung. ' +
      'Server tidak memberi waktu penyimpanan, jadi build ulangnya tidak bisa ' +
      'dipastikan dari sini. Periksa tab Deployments di Vercel.');
  }
}

el('adm-ulasan-form').addEventListener('submit', tambah);
