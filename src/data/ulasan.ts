import { supabase } from '../lib/supabase';

export interface Ulasan {
  id: number;
  nama: string;
  isi: string;
}

let cache: Ulasan[] | null = null;

// Hanya baris ber-`tampil = true` yang diambil, dan penyaringannya dilakukan
// di sisi basis data, bukan di sini. Kebijakan RLS tabel ini memang sudah
// menolak baris tersembunyi untuk pembaca anonim, tapi build situs TIDAK
// boleh bergantung pada itu sendirian: satu hari kebijakannya diubah untuk
// alasan lain, dan ulasan yang belum disetujui pemiliknya langsung tayang
// tanpa ada yang menyentuh berkas ini. Dua lapis yang sama-sama menyaring
// lebih murah daripada satu ulasan tayang sebelum waktunya.
//
// Diurutkan dari yang terbaru. `id` ikut jadi pengurut kedua karena dua
// ulasan yang disimpan pada detik yang sama akan punya `dibuat` identik, dan
// urutan tanpa pemutus seri bisa berbeda di tiap build.
//
// Tabel yang kosong BUKAN galat di sini, berbeda dari src/data/foto.ts yang
// menggagalkan build saat tabelnya kosong. Dua puluh posisi foto memang harus
// ada barisnya; ulasan tidak. Nol ulasan adalah keadaan yang sah dan memang
// keadaan sekarang, dan halaman /ulasan punya keadaan kosong sendiri untuk
// itu. Build yang gagal karena belum ada klien yang menulis ulasan akan
// menghentikan seluruh situs karena hal yang bukan kesalahan siapa pun.
export async function getUlasan(): Promise<Ulasan[]> {
  if (cache) return cache;

  const { data, error } = await supabase
    .from('ulasan')
    .select('id, nama, isi')
    .eq('tampil', true)
    .order('dibuat', { ascending: false })
    .order('id', { ascending: false });

  if (error) {
    throw new Error('Gagal mengambil data ulasan dari Supabase: ' + error.message);
  }

  cache = (data || []) as Ulasan[];
  return cache;
}
