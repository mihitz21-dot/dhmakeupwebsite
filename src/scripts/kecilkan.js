// Mengecilkan foto di peramban sebelum diunggah. Berkas kamera 3 sampai 8 MB
// jadi sekitar 200 sampai 400 KB. Tiga sebabnya: unggah tetap berhasil walau
// sinyal lemah, kuota Storage 1 GB tidak cepat habis, dan pengunjung berkuota
// terbatas tidak perlu mengunduh foto raksasa untuk bingkai kecil.
export const MAKS_SISI = 1600;
export const MAKS_BYTE = 500 * 1024;
export const MUTU = 0.82;

export function ukuranBaru(lebar, tinggi, maks = MAKS_SISI) {
  if (!lebar || !tinggi) return { lebar: 0, tinggi: 0 };
  const sisi = Math.max(lebar, tinggi);
  if (sisi <= maks) return { lebar, tinggi };
  const skala = maks / sisi;
  return {
    lebar: Math.max(1, Math.round(lebar * skala)),
    tinggi: Math.max(1, Math.round(tinggi * skala)),
  };
}

// Batas sisi terpanjang bisa diturunkan per pemakaian lewat argumen kedua.
// Bawaannya tetap MAKS_SISI (1600), jadi kedua puluh posisi foto situs dan
// kedua berkas ujinya tidak berubah sama sekali. Yang membutuhkannya adalah
// foto profil: ia hanya pernah digambar sebagai lingkaran selebar 40 piksel di
// kanan atas dan 96 piksel di ruang Profil, jadi 1600 piksel berarti
// mengunggah dan mengunduh ulang sekitar dua puluh kali piksel yang akan
// benar-benar terlihat.
// HEIC adalah format bawaan kamera iPhone. Hanya Safari yang bisa
// mendekodenya; Chrome dan Firefox, baik di Windows maupun Android, tidak
// bisa, dan createImageBitmap melemparkannya sebagai "tidak bisa dibaca".
//
// Pendeteksiannya TIDAK boleh bersandar pada file.type saja. Windows dan
// sebagian Android mengirim type KOSONG untuk berkas .heic, karena sistemnya
// sendiri tidak mengenal format itu, jadi justru di tempat yang paling
// membutuhkan pengubahan inilah type-nya paling sering hilang. Nama berkas
// adalah petunjuk terakhir.
const HEIC_NAMA = /\.(heic|heif)$/i;

export function perluHeic(file) {
  if (!file) return false;
  const jenis = (file.type || '').toLowerCase();
  if (jenis === 'image/heic' || jenis === 'image/heif') return true;
  // Nama hanya dipakai kalau type-nya kosong. Berkas ber-type 'image/jpeg'
  // yang kebetulan bernama 'foto.heic.jpg' bukan HEIC, dan mengubahnya
  // hanya akan gagal.
  return jenis === '' && HEIC_NAMA.test(file.name || '');
}

export async function kecilkan(file, maks = MAKS_SISI) {
  if (!file) {
    throw new Error('Berkas ini bukan gambar.');
  }

  // Pustaka pengubah HEIC berukuran 1,3 MB dan sengaja diimpor di dalam sini,
  // bukan di atas berkas. Impor di atas berarti setiap pembukaan halaman
  // admin mengunduh 1,3 MB itu walau fotonya JPG biasa, atau walau pemiliknya
  // cuma mengganti nomor WhatsApp.
  let sumber = file;
  if (perluHeic(file)) {
    try {
      const { default: heic2any } = await import('heic2any');
      const keluar = await heic2any({
        blob: file, toType: 'image/jpeg', quality: 0.92,
      });
      // Berkas HEIC bisa memuat beberapa gambar sekaligus, misalnya dari mode
      // beruntun, dan pustakanya mengembalikan larik untuk kasus itu.
      sumber = Array.isArray(keluar) ? keluar[0] : keluar;
    } catch {
      throw new Error('Foto HEIC ini gagal diubah ke JPG di peramban. ' +
        'Simpan ulang sebagai JPG lewat aplikasi Foto, lalu unggah lagi.');
    }
  } else if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Berkas ini bukan gambar.');
  }

  let bitmap;
  try {
    // createImageBitmap menghormati metadata arah putar dari ponsel, sehingga
    // foto tidak tiba-tiba miring setelah diunggah.
    bitmap = await createImageBitmap(sumber, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Gambar tidak bisa dibaca. Coba simpan ulang sebagai JPG lalu unggah lagi.');
  }

  const { lebar, tinggi } = ukuranBaru(bitmap.width, bitmap.height, maks);
  const kanvas = document.createElement('canvas');
  kanvas.width = lebar;
  kanvas.height = tinggi;
  const ctx = kanvas.getContext('2d');
  // Kanvas dimulai transparan dan JPEG tidak mengenal transparansi, sehingga
  // bagian transparan jatuh ke HITAM saat disimpan. Bucket menerima PNG, jadi
  // tanpa alas putih ini sebuah PNG berlatar transparan akan tampil berlatar
  // hitam di situs, dan sebabnya tidak akan jelas bagi siapa pun.
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, lebar, tinggi);
  ctx.drawImage(bitmap, 0, 0, lebar, tinggi);
  bitmap.close();

  const blob = await new Promise((res) => kanvas.toBlob(res, 'image/jpeg', MUTU));
  if (!blob) throw new Error('Gagal menyiapkan gambar di peramban ini.');
  if (blob.size > MAKS_BYTE) {
    throw new Error(
      'Hasilnya masih ' + Math.round(blob.size / 1024) + ' KB, lebih dari batas ' +
      Math.round(MAKS_BYTE / 1024) + ' KB. Coba foto dengan ukuran lebih kecil.'
    );
  }
  return { blob, lebar, tinggi };
}
