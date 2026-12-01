// Ruang Dashboard: empat kartu angka ditambah tiga panel di bawahnya.
//
// Semua yang ditampilkan di sini DIHITUNG, bukan diperkirakan. Kalau sebuah
// angka belum datang, kartunya berkata "Memuat"; kalau pengambilannya gagal,
// kartunya berkata gagal beserta sebabnya. Tidak ada kartu yang jatuh ke nol
// saat datanya tidak ada, karena nol palsu tidak bisa dibedakan dari nol yang
// benar, dan pemilik situs akan menyangka fotonya hilang.
//
// Keempat kartu, panel "Yang masih perlu diisi", dan panel "Foto terbaru"
// sama-sama hidup dari isi tabel foto. Tabel itu diambil SEKALI di
// muatDasbor() lalu dibagikan ke ketiganya; tidak ada panel yang mengambil
// sendiri. Satu permintaan yang dibagi juga berarti ketiganya tidak pernah
// bisa menunjukkan angka dari dua saat yang berbeda.
import { supabase } from '../lib/supabase';
import { terjemah, tayang, ambilPenanda, buat } from './admin-umum.js';
// GRUP adalah satu-satunya daftar posisi foto di proyek ini, daftar yang sama
// yang menggambar ruang Foto. Panel di bawah menyebut posisi dengan nama dari
// daftar itu, tidak dengan salinannya.
import { GRUP, alamatFoto } from './admin-foto.js';
// Pemindah ruang dan pemindah tab milik admin.js dipakai apa adanya. Tombol
// di panel ini TIDAK punya logika perpindahan sendiri.
import { pilihRuang, pilihTab, KOLOM } from './admin.js';

const el = (id) => document.getElementById(id);

// Tujuh kolom yang bisa diisi pemilik situs lewat formulir Pengaturan: enam
// kolom teks dari admin.js ditambah `area`, yang di sana ditangani terpisah
// karena tipenya text[]. Labelnya diambil dari daftar yang sama dengan
// formulirnya, jadi panel ini tidak bisa menyebut nama kolom yang sudah
// diganti di formulir. Label `area` dipendekkan: di formulir ia berbunyi
// "Area layanan, pisahkan dengan koma", dan petunjuk cara mengisi itu tidak
// ada gunanya di dalam daftar yang hanya menyebut apa yang belum diisi.
function kolomPengaturan() {
  return KOLOM.map(([k, label]) => [k, label]).concat([['area', 'Area layanan']]);
}

const JUMLAH_SLOT = 20;

// Paling banyak enam pratinjau di panel "Foto terbaru". Lebih dari itu
// panelnya berubah jadi galeri kedua, dan galeri yang sesungguhnya ada di
// ruang Foto.
const BATAS_TERBARU = 6;

// Satu kartu punya tiga keadaan dan hanya tiga: memuat, siap, galat. Judul
// dan catatan dipasang lewat textContent, jadi nilai dari basis data maupun
// pesan galat tidak pernah bisa berubah jadi markup.
function kartu(nama, state, nilai, catatan) {
  el('kartu-' + nama).setAttribute('data-state', state);
  el('nilai-' + nama).textContent = nilai;
  el('catatan-' + nama).textContent = catatan || '';
}

function memuatSemua() {
  for (const n of ['foto', 'pengaturan', 'dibangun', 'status']) {
    kartu(n, 'memuat', 'Memuat', 'Sedang diambil.');
  }
  el('adm-perlu-isi').replaceChildren(
    buat('p', 'adm-kotak__kabar', 'Menghitung posisi yang masih kosong.'));
  el('adm-terbaru-isi').replaceChildren(
    buat('p', 'adm-kotak__kabar', 'Mengambil daftar foto.'));
}

// Waktu dari basis data dan dari penanda build sama-sama ISO 8601 dalam UTC.
// Ditulis ulang ke waktu lokal peramban supaya pemilik situs membacanya
// dalam jamnya sendiri, bukan jam server.
function waktuLokal(iso) {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return null;
  return t.toLocaleString('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

// Tanggal pendek untuk keterangan pratinjau: tanpa jam, bulan disingkat.
// Satu kolom pratinjau cuma sekitar 74 piksel, dan tanggal lengkap beserta
// jamnya terpecah jadi empat baris di bawah gambar sekecil itu. Jam penuh
// tetap dipakai di kartu angka, tempatnya memang muat.
function tanggalPendek(iso) {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return null;
  return t.toLocaleDateString('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

// Waktu perubahan terbaru dari kedua tabel. Yang dibandingkan dengan penanda
// build adalah yang PALING BARU di antara keduanya: satu perubahan yang belum
// terbawa build sudah cukup untuk membuat situs tertinggal.
function terbaru(daftar) {
  let maks = null;
  for (const v of daftar) {
    if (!v) continue;
    const t = new Date(v).getTime();
    if (Number.isNaN(t)) continue;
    if (maks === null || t > maks) maks = t;
  }
  return maks === null ? null : new Date(maks).toISOString();
}

function sebab(r) {
  const e = r && r.error;
  return terjemah((e && e.message) || String(e));
}

// Kotak galat di dalam panel. Bentuknya .outcome yang sama dengan kotak galat
// di seluruh admin, jadi kegagalan di panel ini terbaca sama dengan kegagalan
// di tempat lain.
function kotakGalat(judul, teks) {
  const k = buat('div', 'outcome');
  k.setAttribute('data-state', 'error');
  k.appendChild(buat('p', 'outcome__title', judul));
  k.appendChild(buat('p', 'outcome__text', teks));
  return k;
}

// Nama tab dari id wadah kelompok: 'adm-foto-beranda' menjadi 'beranda'.
// Pasangan id-ke-tab ini sudah menjadi aturan di admin.astro dan admin.js.
const kunciGrup = (idWadah) => idWadah.replace(/^adm-foto-/, '');

// Label kelompok DIBACA dari tombol tab yang sudah ada di ruang Foto, tidak
// ditulis ulang di sini. Dengan begitu "Kategori acara" cuma tertulis di satu
// tempat, dan mengganti nama tab langsung mengganti nama kelompok di panel
// ini juga.
function labelGrup(kunci) {
  const t = el('tab-' + kunci);
  return t ? t.textContent.trim() : kunci;
}

// Satu kelompok di panel "Yang masih perlu diisi": namanya, berapa yang
// kosong, daftar namanya, dan satu tombol yang membawa ke tempat mengisinya.
function blokPerlu(nama, hitungan, daftar, idTombol, teksTombol, aksi) {
  const blok = buat('div', 'adm-perlu__grup');

  const kop = buat('div', 'adm-perlu__kop');
  kop.appendChild(buat('p', 'adm-perlu__nama', nama));
  kop.appendChild(buat('p', 'adm-perlu__angka', hitungan));
  blok.appendChild(kop);

  const ul = buat('ul', 'adm-perlu__daftar');
  for (const teks of daftar) ul.appendChild(buat('li', null, teks));
  blok.appendChild(ul);

  const tombol = buat('button', 'btn btn--quiet adm-perlu__btn', teksTombol);
  tombol.type = 'button';
  tombol.id = idTombol;
  tombol.addEventListener('click', aksi);
  blok.appendChild(tombol);

  return blok;
}

// --- panel 1: yang masih perlu diisi ---------------------------------------
//
// Daftar posisi foto yang kolom `berkas`-nya masih null, dikelompokkan sama
// dengan tab di ruang Foto, ditambah kolom pengaturan yang masih kosong.
// Kelompok yang sudah penuh TIDAK digambar: panel ini daftar pekerjaan, dan
// pekerjaan yang sudah selesai tidak perlu tempat.
function gambarPerlu(rFoto, rSet) {
  const anak = [];
  let adaPekerjaan = false;
  let semuaTerbaca = true;

  if (rFoto.error || !rFoto.data) {
    semuaTerbaca = false;
    anak.push(kotakGalat('Posisi foto tidak bisa dihitung', sebab(rFoto)));
  } else {
    const peta = new Map(rFoto.data.map((r) => [r.slot, r]));
    for (const [idWadah, isi] of GRUP) {
      const kunci = kunciGrup(idWadah);
      const kosong = isi.filter(([slot]) => {
        const b = peta.get(slot);
        return !b || b.berkas === null || b.berkas === undefined;
      });
      if (kosong.length === 0) continue;
      adaPekerjaan = true;
      const label = labelGrup(kunci);
      anak.push(blokPerlu(
        label,
        kosong.length + ' dari ' + isi.length + ' belum ada fotonya',
        kosong.map(([, n]) => n),
        'buka-foto-' + kunci,
        'Buka ' + label,
        () => { pilihRuang('foto'); pilihTab(kunci, true); },
      ));
    }
  }

  if (rSet.error || !rSet.data) {
    semuaTerbaca = false;
    anak.push(kotakGalat('Kolom pengaturan tidak bisa dihitung', sebab(rSet)));
  } else {
    const d = rSet.data;
    const kolom = kolomPengaturan();
    const kosong = kolom.filter(([k]) => {
      const v = d[k];
      if (v === null || v === undefined) return true;
      // `area` bertipe text[]. Senarai kosong bukan "terisi": halaman kontak
      // tidak menggambar satu pun area darinya.
      if (Array.isArray(v)) return v.length === 0;
      return String(v).trim() === '';
    });
    if (kosong.length > 0) {
      adaPekerjaan = true;
      anak.push(blokPerlu(
        'Pengaturan',
        kosong.length + ' dari ' + kolom.length + ' kolom masih kosong',
        kosong.map(([, label]) => label),
        'buka-pengaturan',
        'Buka Pengaturan',
        () => { pilihRuang('pengaturan'); el('nav-pengaturan').focus(); },
      ));
    }
  }

  // Kalau semuanya sudah terisi, panel ini berganti jadi satu kalimat.
  // Panel kosong tanpa kalimat terbaca sebagai panel yang gagal memuat.
  if (!adaPekerjaan && semuaTerbaca) {
    const kolom = kolomPengaturan().length;
    anak.push(buat('p', 'adm-kotak__kabar',
      'Semua ' + JUMLAH_SLOT + ' posisi foto dan ' + kolom +
      ' kolom pengaturan sudah terisi, jadi tidak ada yang perlu diisi lagi.'));
  }

  el('adm-perlu-isi').replaceChildren(...anak);
}

// --- panel 3: foto terbaru -------------------------------------------------
//
// Pratinjau foto yang sudah diunggah, terbaru di depan menurut kolom
// `diperbarui`, paling banyak enam.
function gambarTerbaru(rFoto) {
  const wadah = el('adm-terbaru-isi');

  if (rFoto.error || !rFoto.data) {
    wadah.replaceChildren(
      kotakGalat('Daftar foto tidak bisa diambil', sebab(rFoto)));
    return;
  }

  const nama = new Map();
  for (const [, isi] of GRUP) {
    for (const [slot, label] of isi) nama.set(slot, label);
  }

  const jam = (v) => {
    const t = v ? new Date(v).getTime() : NaN;
    return Number.isNaN(t) ? 0 : t;
  };
  const terisi = rFoto.data
    .filter((r) => r.berkas !== null && r.berkas !== undefined)
    .sort((a, b) => jam(b.diperbarui) - jam(a.diperbarui))
    .slice(0, BATAS_TERBARU);

  // Keadaan kosong ini bukan kecelakaan, dan sekarang inilah keadaan yang
  // sebenarnya: belum satu pun foto diunggah. Yang digambar satu kalimat yang
  // mengatakan begitu, bukan enam kotak hampa yang terbaca sebagai foto yang
  // gagal dimuat.
  if (terisi.length === 0) {
    wadah.replaceChildren(buat('p', 'adm-kotak__kabar',
      'Belum ada foto yang diunggah, jadi di sini masih kosong sampai foto pertama masuk.'));
    return;
  }

  const set = buat('div', 'adm-terbaru-set');
  for (const r of terisi) {
    const fig = buat('figure', 'adm-terbaru__item');
    const img = buat('img');
    img.src = alamatFoto(r.berkas);
    // Teks alt foto diisi pemilik situs dan WAJIB di ruang Foto, jadi
    // biasanya ada. Kalau belum ada, alt dikosongkan, bukan diisi nama
    // posisinya: nama posisi sudah tertulis sebagai keterangan di bawah
    // pratinjau, dan pembaca layar tidak perlu mendengarnya dua kali.
    img.alt = r.alt || '';
    img.width = 80; img.height = 100;
    img.loading = 'lazy';
    fig.appendChild(img);

    const cap = buat('figcaption', 'adm-terbaru__ket');
    cap.appendChild(buat('span', 'adm-terbaru__nama', nama.get(r.slot) || r.slot));
    const w = r.diperbarui ? tanggalPendek(r.diperbarui) : null;
    if (w) cap.appendChild(buat('span', 'adm-terbaru__jam', w));
    fig.appendChild(cap);

    set.appendChild(fig);
  }
  wadah.replaceChildren(set);
}

// --- aksi cepat ------------------------------------------------------------
//
// Dua tombol yang tujuannya tetap, jadi pendengarnya dipasang sekali saat
// modul dimuat, bukan setiap kali Dashboard dihitung ulang. Tombol "Lihat
// situs" tidak ada di sini: ia tautan ber-target _blank di admin.astro, dan
// tautan yang memang tautan tidak perlu JavaScript.
function siapkanAksi() {
  el('aksi-unggah').addEventListener('click', () => {
    pilihRuang('foto');
    el('nav-foto').focus();
  });
  el('aksi-kontak').addEventListener('click', () => {
    pilihRuang('pengaturan');
    el('nav-pengaturan').focus();
  });
}

export async function muatDasbor() {
  memuatSemua();

  // Dua pengambilan basis data dan satu pengambilan penanda berjalan
  // berbarengan. Masing-masing ditangkap sendiri, jadi satu yang gagal tidak
  // ikut mengosongkan kartu yang lain.
  //
  // Kolom `alt` ikut diminta di sini untuk pratinjau panel "Foto terbaru".
  // Itu satu kolom tambahan di permintaan yang SUDAH ada, bukan permintaan
  // baru: jumlah permintaan ke Supabase saat panel dibuka tidak berubah.
  const [rFoto, rSet, penanda] = await Promise.all([
    supabase.from('foto').select('slot, berkas, alt, diperbarui')
      .then((r) => r, (e) => ({ error: e })),
    supabase.from('pengaturan').select('*').eq('id', 1).single()
      .then((r) => r, (e) => ({ error: e })),
    ambilPenanda(location.origin),
  ]);

  // --- kartu 1: foto terisi ---
  let waktuFoto = null;
  if (rFoto.error || !rFoto.data) {
    kartu('foto', 'galat', 'Gagal diambil', sebab(rFoto));
  } else {
    const terisi = rFoto.data.filter((r) => r.berkas !== null && r.berkas !== undefined).length;
    waktuFoto = terbaru(rFoto.data.map((r) => r.diperbarui));
    kartu('foto', 'siap', terisi + ' dari ' + JUMLAH_SLOT,
      terisi === JUMLAH_SLOT
        ? 'Semua posisi foto sudah ada isinya.'
        : (JUMLAH_SLOT - terisi) + ' posisi masih kosong.');
  }

  // --- kartu 2: pengaturan terisi ---
  let waktuSet = null;
  if (rSet.error || !rSet.data) {
    kartu('pengaturan', 'galat', 'Gagal diambil', sebab(rSet));
  } else {
    const d = rSet.data;
    const kolom = kolomPengaturan();
    const terisi = kolom.filter(([k]) => {
      const v = d[k];
      if (v === null || v === undefined) return false;
      // `area` bertipe text[]. Senarai kosong bukan "terisi": halaman kontak
      // tidak menggambar satu pun area darinya.
      if (Array.isArray(v)) return v.length > 0;
      return String(v).trim() !== '';
    }).length;
    waktuSet = d.diperbarui || null;
    kartu('pengaturan', 'siap', terisi + ' dari ' + kolom.length,
      terisi === kolom.length
        ? 'Ketujuh kolom sudah diisi.'
        : (kolom.length - terisi) + ' kolom masih kosong.');
  }

  // --- kartu 3: situs terakhir dibangun ---
  // Penanda diambil dari situs yang SEDANG TAYANG, bukan dari basis data,
  // jadi ia memang membuktikan build mana yang dilihat pengunjung.
  const jam = penanda ? waktuLokal(penanda) : null;
  if (!penanda) {
    kartu('dibangun', 'galat', 'Gagal diambil',
      'Penanda build tidak terbaca dari halaman depan situs. Situsnya mungkin sedang dibangun ulang.');
  } else if (!jam) {
    kartu('dibangun', 'galat', 'Tidak terbaca',
      'Penanda build ada tapi isinya bukan tanggal yang sah: ' + penanda);
  } else {
    kartu('dibangun', 'siap', jam, 'Waktu build yang sekarang dilihat pengunjung.');
  }

  // --- kartu 4: status perubahan ---
  // Kartu ini hanya boleh bicara kalau KEDUA sisinya ada. Tanpa penanda,
  // tayang() mengembalikan false, dan false di sini berarti "ada perubahan
  // menunggu" padahal yang terjadi cuma penandanya tidak terbaca. Itu
  // dipisahkan jadi keadaan galat sendiri.
  const ubah = terbaru([waktuFoto, waktuSet]);
  if (rFoto.error && rSet.error) {
    kartu('status', 'galat', 'Gagal diambil',
      'Kedua tabel tidak bisa dibaca, jadi tidak ada yang bisa dibandingkan.');
  } else if (!penanda) {
    kartu('status', 'galat', 'Tidak bisa dibandingkan',
      'Penanda build tidak terbaca, jadi halaman ini tidak tahu build mana yang sedang tayang.');
  } else if (!ubah) {
    kartu('status', 'galat', 'Tidak bisa dibandingkan',
      'Tidak ada satu pun waktu perubahan di basis data untuk dibandingkan dengan build.');
  } else if (tayang(penanda, ubah)) {
    kartu('status', 'siap', 'Semua perubahan sudah tayang',
      'Build terakhir dibangun sesudah perubahan terakhir.');
  } else {
    kartu('status', 'siap', 'Ada perubahan menunggu build',
      'Perubahan terakhir ' + (waktuLokal(ubah) || ubah) +
      ' belum terbawa build yang sekarang tayang.');
  }

  // Ketiga panel di bawah kartu dibangun dari hasil yang SAMA, tanpa satu pun
  // pengambilan tambahan.
  gambarPerlu(rFoto, rSet);
  gambarTerbaru(rFoto);
}

siapkanAksi();
