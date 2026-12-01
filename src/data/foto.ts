import { supabase } from '../lib/supabase';
import { bersih } from './site';

export interface Foto {
  slot: string;
  berkas: string | null;
  alt: string | null;
  lebar: number | null;
  tinggi: number | null;
  /** Tulisan di bawah foto. Boleh kosong: berarti foto tanpa tulisan. */
  keterangan: string | null;
  /** Kategori saringan portofolio. Wajib sah untuk slot plat-*. */
  kategori: string | null;
}

// Keenam kategori saringan portofolio, nilai beserta labelnya. Satu-satunya
// tempat daftar ini ditulis: halaman portofolio memakai nilainya sebagai
// atribut data-look yang dibaca src/scripts/site.js, dan halaman admin
// memakai pasangan nilai-label ini untuk mengisi menu pilihannya. Kalau
// daftar ini ditulis dua kali, salah satunya pasti ketinggalan, dan akibatnya
// foto menghilang dari halaman tanpa pesan apa pun.
//
// Nilainya TIDAK boleh diubah sembarangan: src/scripts/site.js membandingkan
// data-look dengan atribut data-filter di tombol saringan. Mengganti satu
// nilai di sini tanpa mengganti tombolnya di portofolio.astro membuat
// fotonya tak pernah terjaring.
export const KATEGORI: readonly (readonly [string, string])[] = [
  ['soft-glam', 'Soft glam'],
  ['natural', 'Natural'],
  ['adat', 'Adat'],
  ['anak', 'Kids makeup'],
  ['photoshoot', 'Photoshoot'],
  ['proses', 'Di balik layar'],
];

export const KATEGORI_NILAI: readonly string[] = KATEGORI.map(([n]) => n);

export function kategoriSah(nilai: string | null | undefined): boolean {
  return nilai !== null && nilai !== undefined && KATEGORI_NILAI.includes(nilai);
}

// Ketiga rasio yang tersedia di site.css, beserta nilai lebar dibagi tinggi.
// Aturannya ditulis eksplisit supaya hasilnya sama setiap kali, bukan
// bergantung pada urutan pemeriksaan di dalam kode.
const RASIO: [string, number][] = [
  ['4:6', 700 / 1050],
  ['4:5', 800 / 1000],
  ['16:12', 960 / 720],
];

export function bingkai(lebar: number | null, tinggi: number | null): string {
  if (!lebar || !tinggi || tinggi <= 0) return '4:5';
  const r = lebar / tinggi;
  let pilih = RASIO[0];
  for (const kandidat of RASIO) {
    if (Math.abs(kandidat[1] - r) < Math.abs(pilih[1] - r)) pilih = kandidat;
  }
  return pilih[0];
}

let cache: Map<string, Foto> | null = null;

export async function getFoto(): Promise<Map<string, Foto>> {
  if (cache) return cache;

  const { data, error } = await supabase
    .from('foto')
    .select('slot, berkas, alt, lebar, tinggi, keterangan, kategori');

  if (error) {
    throw new Error('Gagal mengambil data foto dari Supabase: ' + error.message);
  }
  if (!data || data.length === 0) {
    throw new Error('Tabel foto kosong. Jalankan SQL di docs/supabase-setup-2b.md.');
  }

  const peta = new Map<string, Foto>(
    data.map((r) => [
      r.slot,
      {
        ...(r as Foto),
        // Dirapikan di satu tempat supaya halaman tidak perlu lagi menebak
        // beda antara null, string kosong, dan string berisi spasi.
        keterangan: bersih(r.keterangan),
        kategori: bersih(r.kategori),
      },
    ]),
  );

  // Build digagalkan di sini, bukan dibiarkan lolos dengan nilai cadangan.
  // Kategori di luar keenam nama yang dikenali tombol saringan membuat
  // fotonya tidak terjaring oleh tombol mana pun, TERMASUK tombol "Semua",
  // karena site.js menyembunyikan tiap figure yang data-look-nya tidak cocok
  // dan hanya "all" yang melewatkan semuanya. Akibatnya foto itu hilang dari
  // halaman tanpa jejak, dan pemilik situs tidak diberi tahu apa pun. Lebih
  // baik build berhenti sambil menyebut slot dan nilainya.
  const buruk = [...peta.values()]
    .filter((f) => f.slot.startsWith('plat-') && !kategoriSah(f.kategori))
    .map((f) => '  ' + f.slot + ': ' + JSON.stringify(f.kategori));
  if (buruk.length > 0) {
    throw new Error(
      'Kategori foto tidak sah di ' + buruk.length + ' slot portofolio:\n' +
      buruk.join('\n') + '\n' +
      'Nilai yang dikenali tombol saringan di /portofolio hanya: ' +
      KATEGORI_NILAI.join(', ') + '. ' +
      'Perbaiki lewat menu Kategori di halaman admin, tab Portofolio.',
    );
  }

  cache = peta;
  return cache;
}
