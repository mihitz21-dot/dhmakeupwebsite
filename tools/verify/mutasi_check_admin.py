"""Membuktikan check_admin.py bisa MERAH.

    python tools/verify/mutasi_check_admin.py <folder-scratchpad>/mut [dist] [src]

Gerbang yang tidak pernah bisa gagal lebih buruk daripada tidak ada gerbang.
Skrip ini menyuntikkan kerusakan satu per satu, lalu memastikan check_admin.py
benar-benar menangkapnya.

Polanya mengikuti tools/verify/mutasi_check_static.py dan mutasi_check_foto.py,
termasuk bagian yang paling mudah dilupakan: tiap mutasi diperiksa benar-benar
MENDARAT dengan membaca ulang berkasnya DARI DISK sebelum gerbang dijalankan.
Tanpa itu, mutasi yang polanya tidak cocok akan tampak sebagai gerbang yang
gagal menangkap, padahal yang tidak bekerja adalah skrip uji ini sendiri.

Semua mutasi dikerjakan pada SALINAN di folder kerja, tidak satu pun pada
berkas repo. Dua jenis salinan:

  situs/ : salinan folder dist, disajikan server HTTP sendiri di port acak.
           Di sinilah markup, CSS, dan JavaScript hasil build dirusak.
  kode/  : salinan folder src, dialihkan ke check_admin.py lewat
           CHECK_ADMIN_AKAR. Di sinilah kedua pemeriksaan statis dirusak.

Juga ada KONTROL POSITIF: salinan yang tidak disentuh harus HIJAU. Tanpa itu,
gerbang yang selalu merah, atau server yang tidak pernah menyala, akan tampak
sebagai sebelas mutasi yang "tertangkap" semuanya.
"""
import glob
import io
import os
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
GERBANG = os.path.join(HERE, 'check_admin.py')
REPO = os.path.dirname(os.path.dirname(HERE))

WORK = os.path.abspath(sys.argv[1])
DIST = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 \
    else os.path.join(REPO, 'dist')
SRC = os.path.abspath(sys.argv[3]) if len(sys.argv) > 3 \
    else os.path.join(REPO, 'src')

SITUS = os.path.join(WORK, 'situs')
KODE = os.path.join(WORK, 'kode')

# Berkas sasaran di dalam salinan dist. Namanya memuat hash isi, jadi
# dicari dengan pola, bukan ditulis mati.
JS = '_astro/admin.astro_astro_type_script_index_0_lang.*.js'
CSS = '_astro/admin.*.css'
HTML = 'admin/index.html'

# Jangkar penyuntikan aturan CSS. Dipilih karena ia muncul TEPAT SEKALI di
# bundel, jadi mutasi tidak bisa mendarat di tempat yang salah.
JANGKAR = '.adm-kartu-ulang{margin-top:var(--s-3)}'

# (nama, jenis, pola berkas, dari, ke)
#   jenis 'situs' merusak hasil build; jenis 'kode' merusak salinan src.
KASUS = [
    # 1. Sebuah tombol dikecilkan di bawah 44 piksel. Yang dipilih tombol
    #    "Hitung ulang" di Dashboard, karena ia satu-satunya tombol di ruang
    #    itu dan tingginya memang tepat 44 di kode yang sehat.
    ('tombol 18px', 'situs', CSS, JANGKAR,
     '#adm-segarkan{min-height:0!important;height:18px!important;'
     'padding:0!important;line-height:1!important;overflow:hidden!important}'
     + JANGKAR),

    # 2. Teks dibuat berkontras rendah. #cfcac8 di atas kertas putih
    #    menghasilkan sekitar 1,6:1, jauh di bawah AA 4,5.
    ('teks kontras rendah', 'situs', CSS, JANGKAR,
     '.adm-ruang__sub{color:#cfcac8!important}' + JANGKAR),

    # 3. Butir menu redup dibuat bisa difokus. Satu atribut, dan butir yang
    #    "memang tidak bisa dicapai Tab" berhenti benar.
    ('butir redup bisa difokus', 'situs', HTML,
     'adm-nav__btn--redup" aria-disabled="true"',
     'adm-nav__btn--redup" tabindex="0" aria-disabled="true"'),

    # 4. Pesan galat login dikembalikan ke teks Inggris mentah. Kuncinya di
    #    tabel terjemahan dirusak, jadi pencarian gagal dan yang tampil di
    #    layar adalah kalimat asli dari Supabase.
    ('galat login kembali Inggris', 'situs', JS,
     'Invalid login credentials":', 'Invalid login credentialsX":'),

    # 5. Sebuah ruang dibuat gagal tergambar. Wadah daftar ulasan kehilangan
    #    id-nya, jadi muatUlasan() menulis ke null.
    ('ruang Ulasan gagal tergambar', 'situs', HTML,
     'id="adm-ulasan-isi"', 'id="adm-ulasan-isi-rusak"'),

    # 6. textContent diganti innerHTML di satu tempat yang menggambar teks
    #    bebas: judul blok konfirmasi hapus, yang menyebut nama klien.
    #    Inilah mutasi terpenting di berkas ini.
    ('innerHTML di judul hapus ulasan', 'situs', JS,
     'r.textContent=`Hapus ulasan dari `+t+`?`',
     'r.innerHTML=`Hapus ulasan dari `+t+`?`'),

    # 7. Tempat kedua yang menggambar teks bebas: nama profil di kanan atas.
    ('innerHTML di nama profil', 'situs', JS,
     'adm-profil-nama`).textContent=bo()',
     'adm-profil-nama`).innerHTML=bo()'),

    # 8. Luberan yang DIPOTONG diam-diam: isi kotak dibuat 1200 piksel di
    #    dalam kotak ber-overflow:hidden. scrollWidth halaman tidak berubah
    #    sama sekali, jadi hanya pengukuran tepi kanan yang bisa melihatnya.
    #    Ini mutasi yang membuktikan separuh kedua pemeriksaan "tidak
    #    meluber" memang bekerja, bukan hiasan.
    ('luberan dipotong diam-diam', 'situs', CSS, JANGKAR,
     '.adm-kotak{overflow:hidden!important}'
     '.adm-kotak__judul{width:1200px!important}' + JANGKAR),

    # 9. Pemeriksaan statis innerHTML. Dikerjakan pada salinan src/, bukan
    #    pada berkas repo.
    ('innerHTML masuk admin-ulasan.js', 'kode', 'scripts/admin-ulasan.js',
     "const el = (id) => document.getElementById(id);",
     "const el = (id) => document.getElementById(id);\n"
     "function bocor(w, t) { w.innerHTML = t; }"),

    # 10. Pemeriksaan statis em dash.
    ('em dash masuk src/', 'kode', 'scripts/admin-umum.js',
     'export function terjemah(pesan) {',
     'export function terjemah(pesan) {' + chr(10)
     + '  // satu em dash ' + chr(0x2014) + ' di sini'),
]


def port_bebas():
    s = socket.socket()
    s.bind(('127.0.0.1', 0))
    p = s.getsockname()[1]
    s.close()
    return p


def matikan(srv):
    srv.terminate()
    try:
        srv.wait(timeout=10)
    except subprocess.TimeoutExpired:
        srv.kill()


def nyalakan(folder):
    """Server HTTP untuk satu salinan. Port diminta dari sistem, jadi tidak
    pernah bertabrakan dengan 8080 yang kadang dipakai pemilik situs."""
    port = port_bebas()
    srv = subprocess.Popen(
        [sys.executable, '-m', 'http.server', str(port),
         '--bind', '127.0.0.1', '--directory', folder],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    alamat = 'http://127.0.0.1:%d' % port
    for _ in range(100):
        try:
            urllib.request.urlopen(alamat + '/admin/', timeout=1).read(1)
            return srv, alamat
        except (urllib.error.URLError, OSError):
            time.sleep(0.1)
    matikan(srv)
    raise RuntimeError('server tidak menyala untuk ' + folder)


def salin():
    if os.path.exists(WORK):
        shutil.rmtree(WORK)
    os.makedirs(WORK)
    shutil.copytree(DIST, SITUS)
    shutil.copytree(SRC, KODE)


def cari(akar, pola):
    hasil = sorted(glob.glob(os.path.join(akar, pola)))
    if len(hasil) != 1:
        return None
    return hasil[0]


def jalankan(alamat, akar_kode):
    env = dict(os.environ)
    env['CHECK_ADMIN_AKAR'] = akar_kode
    r = subprocess.run([sys.executable, GERBANG, alamat],
                       capture_output=True, text=True, cwd=REPO, env=env)
    baris = [b for b in r.stdout.strip().splitlines() if b.strip()]
    return r.returncode, (baris[-1] if baris else '(kosong)')


def mutasikan(jenis, pola, dari, ke):
    """Mengembalikan (galat, None) atau (None, jalur). Mutasi diverifikasi
    MENDARAT dengan membaca ulang berkasnya dari disk."""
    akar = SITUS if jenis == 'situs' else KODE
    # Akar kode dipakai gerbang sebagai akar REPO, bukan akar src, jadi
    # salinan src harus duduk di bawah nama 'src'.
    jalur = cari(akar, pola)
    if jalur is None:
        return 'berkas %r tidak ketemu tepat satu di %s' % (pola, akar), None
    asli = io.open(jalur, encoding='utf-8').read()
    baru = asli.replace(dari, ke, 1)
    if baru == asli:
        return 'MUTASI TIDAK MENDARAT, pola tidak cocok', None
    io.open(jalur, 'w', encoding='utf-8', newline='').write(baru)
    di_disk = io.open(jalur, encoding='utf-8').read()
    if di_disk == asli or ke not in di_disk:
        return 'berkas di disk tidak berubah', None
    return None, jalur


def siapkan_akar_kode():
    """Gerbang memindai <akar>/src/scripts/..., jadi salinan src diberi
    induk bernama apa saja dengan anak bernama 'src'."""
    induk = os.path.join(WORK, 'akar')
    if os.path.exists(induk):
        shutil.rmtree(induk)
    os.makedirs(induk)
    shutil.copytree(KODE, os.path.join(induk, 'src'))
    return induk


hasil = []


def lapor(nama, benar, akhir):
    print('  %s %s -> %s' % ('bagus ' if benar else 'LOLOS ', nama, akhir))
    hasil.append(benar)


# --- kontrol positif: salinan yang tidak disentuh harus HIJAU ---------------
salin()
srv, alamat = nyalakan(SITUS)
try:
    kode, akhir = jalankan(alamat, siapkan_akar_kode())
finally:
    matikan(srv)
hijau = kode == 0 and akhir.endswith('check_admin: 0 masalah')
lapor('salinan utuh (kontrol positif, harus HIJAU)', hijau, akhir)
if not hijau:
    print('BERHENTI: kontrol positif gagal, jadi sebelas mutasi di bawah '
          'tidak membuktikan apa pun.')
    print('mutasi_check_admin: 0 dari %d sesuai harapan' % len(hasil))
    sys.exit(1)

# --- mutasi ----------------------------------------------------------------
for nama, jenis, pola, dari, ke in KASUS:
    salin()
    galat, _ = mutasikan(jenis, pola, dari, ke)
    if galat:
        print('  ??     %s: %s' % (nama, galat))
        hasil.append(False)
        continue
    srv, alamat = nyalakan(SITUS)
    try:
        kode, akhir = jalankan(alamat, siapkan_akar_kode())
    finally:
        matikan(srv)
    merah = kode != 0 and not akhir.endswith('check_admin: 0 masalah')
    lapor(nama, merah, akhir)

if os.path.exists(WORK):
    shutil.rmtree(WORK, ignore_errors=True)

tangkap = sum(hasil)
print('mutasi_check_admin: %d dari %d sesuai harapan' % (tangkap, len(hasil)))
sys.exit(0 if all(hasil) else 1)
