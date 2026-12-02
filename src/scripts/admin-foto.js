import { supabase } from '../lib/supabase';
import {
  terjemah, tulisKabar, pantauBuild, hentikanPantau, buat,
} from './admin-umum.js';
import { KATEGORI, kategoriSah } from '../data/foto';
import { kecilkan } from './kecilkan.js';

// Nama posisi dalam bahasa manusia. Urutannya menentukan urutan tampil.
// Unsur pertama tiap kelompok adalah id wadahnya di admin.astro: tiap
// kelompok digambar ke wadahnya sendiri, satu per tab, bukan semuanya ke satu
// wadah. Label tab yang dilihat pemilik situs ditulis di admin.astro.
//
// Diekspor karena panel "Yang masih perlu diisi" di Dashboard menyebut
// posisi foto dengan nama yang sama persis. Daftar ini TIDAK boleh ditulis
// ulang di sana: dua daftar yang sama di dua berkas akan berbeda suatu hari,
// dan yang pertama salah adalah yang tidak pernah dibuka orang.
export const GRUP = [
  // Nama gaya riasan sengaja TIDAK lagi ditulis di label kelompok beranda dan
  // portofolio. Keterangan dan kategori sekarang diisi pemilik situs, jadi
  // label mati seperti "Portofolio 01, Soft glam" akan berbohong begitu ia
  // mengganti isinya. Yang tinggal di label adalah posisinya di halaman,
  // satu-satunya hal yang memang tidak berubah.
  ['adm-foto-beranda', [
    ['hero', 'Foto utama'],
    ['beranda-01', 'Pilihan 01'],
    ['beranda-02', 'Pilihan 02'],
    ['beranda-03', 'Pilihan 03'],
    ['beranda-04', 'Pilihan 04'],
  ]],
  ['adm-foto-acara', [
    ['acara-01', 'Wedding'],
    ['acara-02', 'Lamaran'],
    ['acara-03', 'Pre-wedding'],
    ['acara-04', 'Wisuda'],
    ['acara-05', 'Photoshoot'],
  ]],
  ['adm-foto-portofolio', [
    ['plat-01', 'Portofolio 01'],
    ['plat-02', 'Portofolio 02'],
    ['plat-03', 'Portofolio 03'],
    ['plat-04', 'Portofolio 04'],
    ['plat-05', 'Portofolio 05'],
    ['plat-06', 'Portofolio 06'],
    ['plat-07', 'Portofolio 07'],
    ['plat-08', 'Portofolio 08'],
    ['plat-09', 'Portofolio 09'],
  ]],
  ['adm-foto-tentang', [
    ['perias', 'Foto perias'],
  ]],
];

const el = (id) => document.getElementById(id);
let alamatBucket = '';

// Alamat berkas di bucket publik. Dirangkai di satu tempat saja: panel "Foto
// terbaru" di Dashboard menggambar pratinjau dari bucket yang sama, dan
// alamat yang dirangkai dua kali akan menyimpang begitu salah satunya
// dibetulkan.
export function alamatFoto(berkas) {
  return import.meta.env.PUBLIC_SUPABASE_URL.replace(/\/+$/, '') +
    '/storage/v1/object/public/foto/' + berkas;
}

// Satu kolom isian teks beserta labelnya. Dipakai tiga kali per baris, jadi
// ditulis sekali di sini.
function bidangTeks(id, label, nilai, petunjukId, petunjuk) {
  const bidang = buat('div', 'field');
  const lab = buat('label', null, label);
  lab.setAttribute('for', id);
  const inp = buat('input');
  inp.type = 'text'; inp.id = id;
  inp.value = nilai || '';
  bidang.appendChild(lab); bidang.appendChild(inp);
  if (petunjuk) {
    const p = buat('p', 'field__hint', petunjuk);
    p.id = petunjukId;
    inp.setAttribute('aria-describedby', petunjukId);
    bidang.appendChild(p);
  }
  return bidang;
}

// Kategori dipasang sebagai MENU PILIHAN, bukan isian bebas. Nilainya dibaca
// src/scripts/site.js sebagai atribut data-look untuk menyaring galeri, dan
// nama ketujuh yang diketik sendiri tidak akan cocok dengan tombol saringan
// mana pun, termasuk "Semua". Fotonya hilang dari halaman tanpa pesan apa
// pun. Menu pilihan membuat kesalahan itu tidak mungkin diketik.
//
// Daftar pilihannya diimpor dari src/data/foto.ts, daftar yang sama yang
// dipakai halaman portofolio, jadi menu ini tidak bisa menyimpang darinya.
function bidangKategori(slot, nilai) {
  const id = 'kat-' + slot;
  const bidang = buat('div', 'field');
  const lab = buat('label', null, 'Kategori saringan di halaman portofolio');
  lab.setAttribute('for', id);
  const pilih = document.createElement('select');
  pilih.id = id;

  // Nilai yang belum sah tidak ditimpa diam-diam oleh pilihan pertama:
  // pilihan kosong ditambahkan dan terpilih, supaya pemilik situs melihat
  // bahwa slot ini memang belum punya kategori dan harus memilih satu.
  if (!kategoriSah(nilai)) {
    const kosong = document.createElement('option');
    kosong.value = '';
    kosong.textContent = 'Belum dipilih';
    pilih.appendChild(kosong);
  }
  for (const [n, label] of KATEGORI) {
    const o = document.createElement('option');
    o.value = n;
    o.textContent = label;
    pilih.appendChild(o);
  }
  pilih.value = kategoriSah(nilai) ? nilai : '';

  const hint = buat('p', 'field__hint',
    'Menentukan tombol saringan mana yang memunculkan foto ini. Wajib dipilih: ' +
    'tanpa kategori, fotonya tidak muncul di halaman portofolio dan situs gagal dibangun.');
  hint.id = 'kat-hint-' + slot;
  pilih.setAttribute('aria-describedby', hint.id);

  bidang.appendChild(lab); bidang.appendChild(pilih); bidang.appendChild(hint);
  return bidang;
}

function baris(slot, nama, data) {
  const wadah = buat('div', 'adm-foto-baris');
  wadah.id = 'fb-' + slot;

  if (data.berkas) {
    const img = buat('img');
    img.src = alamatBucket + data.berkas;
    img.alt = data.alt || '';
    img.width = 72; img.height = 90;
    wadah.appendChild(img);
  } else {
    wadah.appendChild(buat('div', 'adm-foto-kosong', 'belum diisi'));
  }

  const kanan = buat('div');
  kanan.appendChild(buat('p', 'fine', nama));

  // Dua tulisan dengan dua pekerjaan berbeda, jadi labelnya menyebut
  // pekerjaannya, bukan sama-sama "keterangan foto". Teks alt dibacakan
  // pembaca layar kepada orang yang tidak bisa melihat fotonya dan tidak
  // pernah terlihat di halaman; keterangan justru terlihat semua orang,
  // tercetak di bawah foto.
  kanan.appendChild(bidangTeks(
    'alt-' + slot, 'Teks alt untuk pembaca layar, wajib diisi', data.alt,
    'alt-hint-' + slot,
    'Tidak terlihat di halaman. Dibacakan untuk orang yang tidak bisa melihat foto, jadi gambarkan isinya.',
  ));
  kanan.appendChild(bidangTeks(
    'ket-' + slot, 'Keterangan yang tercetak di bawah foto, boleh dikosongkan', data.keterangan,
    'ket-hint-' + slot,
    'Terlihat semua pengunjung. Dikosongkan berarti foto tampil tanpa tulisan.',
  ));
  if (slot.startsWith('plat-')) {
    kanan.appendChild(bidangKategori(slot, data.kategori));
  }

  const aksi = buat('div', 'adm-foto-aksi');
  const berkas = buat('input');
  berkas.type = 'file'; berkas.accept = 'image/*,.heic,.heif'; berkas.id = 'file-' + slot;
  const simpan = buat('button', 'btn btn--primary', 'Unggah');
  simpan.type = 'button'; simpan.id = 'unggah-' + slot;
  simpan.addEventListener('click', () => unggah(slot));
  aksi.appendChild(berkas); aksi.appendChild(simpan);

  // Tombol kedua menyimpan tulisannya saja. Tanpa ini, membetulkan satu salah
  // ketik di keterangan menuntut pemilik situs mengunggah ulang fotonya, dan
  // itu memaksanya mencari lagi berkas aslinya yang mungkin sudah tidak ada
  // di ponselnya.
  const simpanTeks = buat('button', 'btn btn--line', 'Simpan tulisan saja');
  simpanTeks.type = 'button'; simpanTeks.id = 'tulisan-' + slot;
  simpanTeks.addEventListener('click', () => simpanTulisan(slot));
  aksi.appendChild(simpanTeks);

  if (data.berkas) {
    const hapus = buat('button', 'btn btn--quiet', 'Hapus');
    hapus.type = 'button';
    hapus.addEventListener('click', () => hapusFoto(slot));
    aksi.appendChild(hapus);
  }
  kanan.appendChild(aksi);

  const kabar = buat('div', 'outcome');
  kabar.id = 'kabar-' + slot;
  kabar.setAttribute('data-state', 'empty');
  kabar.setAttribute('role', 'status');
  kabar.setAttribute('aria-live', 'polite');
  kabar.hidden = true;
  kanan.appendChild(kabar);

  wadah.appendChild(kanan);
  return wadah;
}

export async function muatFoto() {
  const wadah = GRUP.map(([id]) => el(id));

  // Seluruh baris dibangun ulang di sini, termasuk kotak kabarnya. Pemantau
  // yang masih hidup akan menulis ke kotak yang sudah dibuang dari halaman,
  // jadi pesannya tidak akan pernah terlihat siapa pun. Lebih baik
  // dihentikan daripada dibiarkan menengok situs tanpa tempat bicara.
  hentikanPantau();

  wadah.forEach((w) => {
    w.replaceChildren(buat('p', 'fine', 'Mengambil data foto...'));
  });

  alamatBucket = alamatFoto('');

  let data;
  try {
    const r = await supabase.from('foto')
      .select('slot, berkas, alt, lebar, tinggi, keterangan, kategori');
    if (r.error) throw r.error;
    data = r.data;
  } catch (e) {
    // Kabar galat ditulis ke SETIAP wadah, bukan ke satu wadah saja. Isi tab
    // yang tidak aktif tersembunyi, jadi kabar yang hanya ditulis di satu tab
    // akan membuat empat tab lain tampak kosong tanpa sebab.
    const sebab = terjemah(e.message || String(e));
    wadah.forEach((w) => {
      const k = buat('div', 'outcome');
      k.setAttribute('data-state', 'error');
      k.appendChild(buat('p', 'outcome__title', 'Gagal mengambil data foto'));
      k.appendChild(buat('p', 'outcome__text', sebab));
      w.replaceChildren(k);
    });
    return;
  }

  const peta = new Map(data.map((r) => [r.slot, r]));
  GRUP.forEach(([, isi], i) => {
    const w = wadah[i];
    w.replaceChildren();
    for (const [slot, nama] of isi) {
      w.appendChild(baris(slot, nama, peta.get(slot) || {}));
    }
  });
}

function kabar(slot, state, judul, teks) {
  const k = el('kabar-' + slot);
  k.hidden = false;
  tulisKabar(k, state, judul, teks);
  return k;
}

// Ketiga nilai tulisan dibaca dan diperiksa di satu tempat, supaya tombol
// Unggah dan tombol Simpan tulisan saja tidak bisa punya aturan yang berbeda.
// Mengembalikan null kalau ada yang belum sah; kabarnya sudah ditulis.
function tulisan(slot) {
  const alt = el('alt-' + slot).value.trim();
  if (!alt) {
    kabar(slot, 'error', 'Teks alt wajib diisi',
      'Pembaca layar membacakannya untuk orang yang tidak bisa melihat foto. Satu kalimat pendek sudah cukup.');
    el('alt-' + slot).focus();
    return null;
  }

  // Keterangan sengaja TIDAK diwajibkan. Perannya dekoratif: foto tanpa
  // keterangan tetap tampil utuh, hanya tanpa tulisan di bawahnya, dan
  // halaman memang tidak menggambar baris kosong untuk itu. Teks alt lain
  // perkara, itu satu-satunya cara orang yang tidak bisa melihat foto tahu
  // isinya, jadi yang itu tetap wajib.
  const ket = el('ket-' + slot).value.trim();

  const muatan = { alt, keterangan: ket === '' ? null : ket };

  const pilih = el('kat-' + slot);
  if (pilih) {
    if (!kategoriSah(pilih.value)) {
      kabar(slot, 'error', 'Kategori belum dipilih',
        'Tanpa kategori, foto ini tidak muncul di tombol saringan mana pun di halaman portofolio, ' +
        'dan situs akan gagal dibangun. Pilih satu kategori dulu.');
      pilih.focus();
      return null;
    }
    muatan.kategori = pilih.value;
  }

  return muatan;
}

async function unggah(slot) {
  const berkas = el('file-' + slot).files[0];
  const tombol = el('unggah-' + slot);

  const teks = tulisan(slot);
  if (!teks) return;
  if (!berkas) {
    kabar(slot, 'error', 'Belum ada berkas dipilih', 'Pilih satu foto dulu.');
    return;
  }

  tombol.disabled = true;
  kabar(slot, 'empty', 'Menyiapkan foto', 'Mengecilkan sebelum dikirim.');

  let hasil;
  try {
    hasil = await kecilkan(berkas);
  } catch (e) {
    tombol.disabled = false;
    kabar(slot, 'error', 'Foto ditolak', e.message);
    return;
  }

  const nama = slot + '-' + Date.now() + '.jpg';
  kabar(slot, 'empty', 'Mengunggah',
    Math.round(hasil.blob.size / 1024) + ' KB, ' + hasil.lebar + ' kali ' + hasil.tinggi + ' piksel.');

  try {
    const u = await supabase.storage.from('foto')
      .upload(nama, hasil.blob, { contentType: 'image/jpeg' });
    if (u.error) throw u.error;

    const lama = (await supabase.from('foto').select('berkas').eq('slot', slot).single()).data;

    const s = await supabase.from('foto')
      .update({ ...teks, berkas: nama, lebar: hasil.lebar, tinggi: hasil.tinggi })
      .eq('slot', slot).select('diperbarui').single();
    if (s.error) throw s.error;

    // Berkas lama dihapus SESUDAH baris menunjuk yang baru. Kalau urutannya
    // dibalik dan penyimpanan gagal, situs kehilangan fotonya.
    if (lama && lama.berkas && lama.berkas !== nama) {
      await supabase.storage.from('foto').remove([lama.berkas]);
    }

    tombol.disabled = false;
    const k = kabar(slot, 'ready', 'Tersimpan', 'Situs sedang dibangun ulang, sekitar dua menit.');
    if (s.data && s.data.diperbarui) {
      // Halaman hanya bisa memantau satu build sekaligus. Mengunggah foto
      // berikutnya memindahkan pemantauan ke baris yang baru, dan baris yang
      // tadi dipantau diberi pesan pelepasan oleh pantauBuild, bukan
      // dibiarkan menggantung selamanya di "Tersimpan".
      pantauBuild(k, s.data.diperbarui);
    } else {
      kabar(slot, 'ready', 'Tersimpan, tapi build tidak bisa dipantau',
        'Perubahan sudah masuk basis data. Periksa situs beberapa menit lagi.');
    }
  } catch (e) {
    tombol.disabled = false;
    kabar(slot, 'error', 'Gagal mengunggah', terjemah(e.message || String(e)));
  }
}

// Menyimpan tulisan tanpa menyentuh berkas, kolom lebar, maupun tinggi.
// Dipisah dari unggah() karena inilah bedanya: tidak ada berkas yang
// diminta, tidak ada berkas lama yang dihapus, dan foto yang sudah tayang
// tetap di tempatnya.
async function simpanTulisan(slot) {
  const teks = tulisan(slot);
  if (!teks) return;

  const tombol = el('tulisan-' + slot);
  tombol.disabled = true;
  kabar(slot, 'empty', 'Menyimpan tulisan', 'Mengirim ke basis data.');

  try {
    const s = await supabase.from('foto')
      .update(teks).eq('slot', slot).select('diperbarui').single();
    if (s.error) throw s.error;

    tombol.disabled = false;
    const k = kabar(slot, 'ready', 'Tersimpan',
      'Situs sedang dibangun ulang, sekitar dua menit.');
    if (s.data && s.data.diperbarui) {
      pantauBuild(k, s.data.diperbarui);
    } else {
      kabar(slot, 'ready', 'Tersimpan, tapi build tidak bisa dipantau',
        'Perubahan sudah masuk basis data. Periksa situs beberapa menit lagi.');
    }
  } catch (e) {
    tombol.disabled = false;
    kabar(slot, 'error', 'Gagal menyimpan tulisan', terjemah(e.message || String(e)));
  }
}

async function hapusFoto(slot) {
  try {
    const lama = (await supabase.from('foto').select('berkas').eq('slot', slot).single()).data;
    // Keterangan ikut dikosongkan karena ia menggambarkan foto yang baru saja
    // dibuang, sama seperti teks alt. Kategori TIDAK ikut dikosongkan, dan itu
    // disengaja: ia menggambarkan posisinya di saringan portofolio, bukan
    // fotonya, dan mengosongkannya akan menggagalkan build situs.
    const s = await supabase.from('foto')
      .update({ berkas: null, alt: null, lebar: null, tinggi: null, keterangan: null })
      .eq('slot', slot).select('diperbarui').single();
    if (s.error) throw s.error;
    if (lama && lama.berkas) {
      await supabase.storage.from('foto').remove([lama.berkas]);
    }
    // Daftar dibangun ulang dulu supaya pratinjaunya hilang, kabarnya ditulis
    // sesudah itu. Tanpa kabar ini, menghapus foto tidak memberi tanda apa
    // pun padahal ia juga memicu build ulang.
    await muatFoto();
    const k = kabar(slot, 'ready', 'Terhapus',
      'Situs sedang dibangun ulang, sekitar dua menit.');
    if (s.data && s.data.diperbarui) {
      pantauBuild(k, s.data.diperbarui);
    } else {
      kabar(slot, 'ready', 'Terhapus, tapi build tidak bisa dipantau',
        'Perubahan sudah masuk basis data. Periksa situs beberapa menit lagi.');
    }
  } catch (e) {
    kabar(slot, 'error', 'Gagal menghapus', terjemah(e.message || String(e)));
  }
}
