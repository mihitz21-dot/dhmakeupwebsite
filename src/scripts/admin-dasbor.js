// Empat kartu angka di ruang Dashboard.
//
// Semua yang ditampilkan di sini DIHITUNG, bukan diperkirakan. Kalau sebuah
// angka belum datang, kartunya berkata "Memuat"; kalau pengambilannya gagal,
// kartunya berkata gagal beserta sebabnya. Tidak ada kartu yang jatuh ke nol
// saat datanya tidak ada, karena nol palsu tidak bisa dibedakan dari nol yang
// benar, dan pemilik situs akan menyangka fotonya hilang.
import { supabase } from '../lib/supabase';
import { terjemah, tayang, ambilPenanda } from './admin-umum.js';

const el = (id) => document.getElementById(id);

// Tujuh kolom yang bisa diisi pemilik situs lewat formulir Pengaturan.
// Daftarnya sama dengan KOLOM di admin.js ditambah `area`, yang di sana
// ditangani terpisah karena tipenya text[].
const KOLOM7 = [
  'whatsapp', 'instagram', 'email', 'jam_operasional', 'dp', 'pembatalan', 'area',
];

const JUMLAH_SLOT = 20;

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

export async function muatDasbor() {
  memuatSemua();

  // Dua pengambilan basis data dan satu pengambilan penanda berjalan
  // berbarengan. Masing-masing ditangkap sendiri, jadi satu yang gagal tidak
  // ikut mengosongkan kartu yang lain.
  const [rFoto, rSet, penanda] = await Promise.all([
    supabase.from('foto').select('slot, berkas, diperbarui')
      .then((r) => r, (e) => ({ error: e })),
    supabase.from('pengaturan').select('*').eq('id', 1).single()
      .then((r) => r, (e) => ({ error: e })),
    ambilPenanda(location.origin),
  ]);

  // --- kartu 1: foto terisi ---
  let waktuFoto = null;
  if (rFoto.error || !rFoto.data) {
    kartu('foto', 'galat', 'Gagal diambil',
      terjemah((rFoto.error && rFoto.error.message) || String(rFoto.error)));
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
    kartu('pengaturan', 'galat', 'Gagal diambil',
      terjemah((rSet.error && rSet.error.message) || String(rSet.error)));
  } else {
    const d = rSet.data;
    const terisi = KOLOM7.filter((k) => {
      const v = d[k];
      if (v === null || v === undefined) return false;
      // `area` bertipe text[]. Senarai kosong bukan "terisi": halaman kontak
      // tidak menggambar satu pun area darinya.
      if (Array.isArray(v)) return v.length > 0;
      return String(v).trim() !== '';
    }).length;
    waktuSet = d.diperbarui || null;
    kartu('pengaturan', 'siap', terisi + ' dari ' + KOLOM7.length,
      terisi === KOLOM7.length
        ? 'Ketujuh kolom sudah diisi.'
        : (KOLOM7.length - terisi) + ' kolom masih kosong.');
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
}
