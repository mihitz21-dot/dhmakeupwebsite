"""Gerbang untuk halaman /admin: lima ruang kerja CMS, tanpa kata sandi.

    python tools/verify/check_admin.py http://127.0.0.1:8899

Satu argumen alamat server yang menyajikan hasil build, sama seperti
check_browser.py. Keluar dengan kode 0 kalau lulus, bukan 0 kalau gagal.

KENAPA GERBANG INI ADA
----------------------
Sebelas pemeriksa lain di folder ini tidak satu pun menyentuh /admin:
check_browser.py dan check_interactions.py memegang daftar tujuh halaman
publik yang dipatok keras. Jadi seluruh CMS, yaitu ruang Dashboard, Foto,
Pengaturan, Profil, dan Ulasan, hanya pernah diuji sekali saat dibuat, dengan
skrip sementara di folder scratchpad yang tidak ikut masuk repo dan tidak akan
pernah dijalankan siapa pun lagi.

TANPA KATA SANDI, DAN TANPA BASIS DATA SUNGGUHAN
------------------------------------------------
Gerbang ini TIDAK punya kredensial dan tidak boleh punya. Seluruh panggilan ke
/auth/v1/, /rest/v1/, dan /storage/v1/ dicegat Playwright dan dijawab data
tiruan di berkas ini. Akibatnya siapa pun bisa menjalankannya tanpa akun, dan
tidak ada satu pun baris basis data sungguhan yang dibaca atau ditulis.

Batas yang ikut datang dari pilihan itu: yang diuji adalah ANTARMUKA, bukan
jalur tulis sungguhan ke Supabase. Bahwa sebuah ulasan benar-benar tersimpan,
bahwa aturan akses baris menolak orang luar, dan bahwa pemicu `diperbarui`
mengisi kolomnya, semuanya di luar jangkauan berkas ini. Yang itu diukur
check_keamanan.py dan check_keamanan_foto.py terhadap project sungguhan.

Pengukur TAP dan CONTRAST DIIMPOR dari check_browser.py, tidak disalin:
dua pengukur kontras di satu repo akan berbeda hasilnya suatu hari.
"""
import json
import os
import re
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from check_browser import TAP, CONTRAST  # noqa: E402

from playwright.sync_api import sync_playwright  # noqa: E402

AKAR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# Akar kode yang dipindai pemeriksaan statis. Bisa dialihkan lewat
# CHECK_ADMIN_AKAR, dan satu-satunya pemakainya adalah
# tools/verify/mutasi_check_admin.py: mutasi harus dikerjakan pada SALINAN
# src/, bukan pada berkas repo, dan tanpa pengalihan ini kedua pemeriksaan
# statis di bawah tidak bisa dibuktikan bisa merah sama sekali.
AKAR = os.environ.get('CHECK_ADMIN_AKAR') or AKAR

# --------------------------------------------------------------- data tiruan

# Teks paling mungkin merusak, bukan teks yang rapi. Tiga bahaya sekaligus:
# sebuah <script>, sebuah <img onerror> yang BENAR-BENAR berjalan kalau teks
# ini pernah masuk lewat innerHTML, lalu tanda kutip dan ampersand yang
# merusak atribut. XSSPROBE di belakangnya adalah penanda kontrol positif:
# gerbang ini mewajibkan penanda itu terlihat di halaman, supaya mock yang
# gagal tidak membuat pemeriksaan XSS lulus tanpa menguji apa pun.
JAHAT = ('<script>window.__xss_skrip=1</script>'
         '<img src=x onerror="window.__xss_gambar=1">'
         ' "kutip" \'tunggal\' & ampersand <b>tebal</b> XSSPROBE')

PENANDA = 'XSSPROBE'

SLOT = [
    'hero', 'beranda-01', 'beranda-02', 'beranda-03', 'beranda-04',
    'acara-01', 'acara-02', 'acara-03', 'acara-04', 'acara-05',
    'plat-01', 'plat-02', 'plat-03', 'plat-04', 'plat-05',
    'plat-06', 'plat-07', 'plat-08', 'plat-09',
    'perias',
]

KATEGORI = ['soft-glam', 'natural', 'adat', 'anak', 'photoshoot', 'proses']


def foto_berisi():
    """Dua puluh baris foto: sebagian terisi, sebagian masih null.

    Campuran itu disengaja. Baris yang terisi menggambar <img> beserta tombol
    Hapus; baris yang null menggambar kotak "belum diisi" tanpa tombol Hapus.
    Keduanya harus ada di satu halaman supaya kedua cabang itu teruji.
    """
    baris = []
    for i, slot in enumerate(SLOT):
        terisi = i % 2 == 0
        r = {
            'slot': slot,
            'berkas': ('%s-1700000000000.jpg' % slot) if terisi else None,
            'alt': (JAHAT if terisi else None),
            'lebar': 800 if terisi else None,
            'tinggi': 1000 if terisi else None,
            # Keterangan boleh kosong menurut aturan ruang Foto, jadi
            # null-nya ikut diuji di baris yang fotonya ADA.
            'keterangan': (JAHAT if i % 4 == 0 else None),
            'diperbarui': '2026-11-%02dT03:04:05Z' % (i + 1),
        }
        if slot.startswith('plat-'):
            r['kategori'] = KATEGORI[i % len(KATEGORI)]
        else:
            r['kategori'] = None
        baris.append(r)
    return baris


DATA = {
    # Semua tabel kosong, dan profil belum punya baris. Inilah keadaan repo
    # hari ini, dan inilah yang membuat lingkaran inisial teruji: nama dan
    # jabatan kosong, jadi blok kanan atas jatuh ke email dan inisialnya.
    'kosong': {
        'pengaturan': {
            'id': 1, 'whatsapp': None, 'instagram': None, 'email': None,
            'jam_operasional': None, 'dp': None, 'pembatalan': None,
            'area': [], 'diperbarui': None,
        },
        'foto': [],
        'ulasan': [],
        'profil': [],
    },
    # Semua tabel berisi, dan isinya teks yang paling mungkin merusak.
    'berisi': {
        'pengaturan': {
            'id': 1,
            'whatsapp': '085210009795',
            'instagram': JAHAT,
            'email': 'halo@example.com',
            # Dua kolom dibiarkan null walau tabelnya "berisi": kolom yang
            # boleh kosong memang bisa null sementara kolom lain terisi, dan
            # itu keadaan yang paling sering terjadi sungguhan.
            'jam_operasional': None,
            'dp': JAHAT,
            'pembatalan': None,
            'area': ['Solo', 'Yogyakarta & "sekitarnya"', JAHAT],
            'diperbarui': '2026-12-01T10:00:00Z',
        },
        'foto': foto_berisi(),
        'ulasan': [
            {'id': 1, 'nama': JAHAT, 'isi': JAHAT, 'tampil': False},
            # Nama null: kartu harus tetap tergambar, dan blok konfirmasi
            # hapus harus berbunyi "tanpa nama", bukan "null".
            {'id': 2, 'nama': None, 'isi': 'Hasilnya rapi & tahan lama.',
             'tampil': True},
            {'id': 3, 'nama': 'Rani', 'isi': 'Riasannya "natural" sekali.',
             'tampil': True},
        ],
        'profil': [{'nama': JAHAT, 'jabatan': JAHAT,
                    'foto': 'profil-palsu-1700000000000.jpg'}],
    },
}

# PNG 1x1 transparan. Dipakai menjawab seluruh permintaan ke bucket, supaya
# tidak ada satu byte pun diminta dari Supabase sungguhan dan <img> tetap
# memuat tanpa galat konsol.
PNG = bytes.fromhex(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489'
    '0000000a49444154789c6300010000050001'
    '0d0a2db40000000049454e44ae426082')

PENGGUNA = {
    'id': '00000000-0000-4000-8000-000000000001',
    'aud': 'authenticated',
    'role': 'authenticated',
    'email': 'pemilik@example.com',
    'email_confirmed_at': '2026-01-01T00:00:00Z',
    'phone': '',
    'confirmed_at': '2026-01-01T00:00:00Z',
    'last_sign_in_at': '2026-12-01T00:00:00Z',
    'app_metadata': {'provider': 'email', 'providers': ['email']},
    'user_metadata': {},
    'identities': [],
    'created_at': '2026-01-01T00:00:00Z',
    'updated_at': '2026-12-01T00:00:00Z',
    'is_anonymous': False,
}

SESI = {
    'access_token': 'token-tiruan-tanpa-arti',
    'token_type': 'bearer',
    'expires_in': 3600,
    'expires_at': 4070908800,
    'refresh_token': 'refresh-tiruan-tanpa-arti',
    'user': PENGGUNA,
}

# Pesan galat login persis seperti yang dikirim Supabase: bahasa Inggris
# mentah. Seluruh gunanya ada di situ. Halaman admin WAJIB menerjemahkannya;
# kalau yang muncul di layar masih kalimat ini, gerbangnya merah.
INGGRIS = 'Invalid login credentials'

GALAT_AUTH = {
    'code': 400,
    'error_code': 'invalid_credentials',
    'msg': INGGRIS,
    'error': 'invalid_grant',
    'error_description': INGGRIS,
    'message': INGGRIS,
}


def pasang_mock(page, modus, keadaan):
    """Mencegat seluruh lalu lintas Supabase. Tidak ada yang lolos ke jaringan.

    `keadaan['auth']` dipindah pemanggil dari 'galat' ke 'sukses', supaya satu
    halaman yang sama bisa menguji kata sandi salah lalu login yang berhasil
    tanpa memuat ulang apa pun.
    """
    data = DATA[modus]

    def auth(route):
        if keadaan['auth'] == 'galat':
            route.fulfill(status=400, content_type='application/json',
                          body=json.dumps(GALAT_AUTH))
            return
        route.fulfill(status=200, content_type='application/json',
                      body=json.dumps(SESI))

    def rest(route):
        req = route.request
        jalur = urllib.parse.urlparse(req.url).path
        tabel = jalur.rsplit('/', 1)[-1]
        if tabel not in data:
            # Tabel yang tidak dikenali TIDAK dijawab kosong diam-diam: itu
            # akan menyembunyikan permintaan baru yang lupa dimasukkan ke
            # berkas ini. Ia dijawab galat, dan galatnya terbaca di layar.
            route.fulfill(status=500, content_type='application/json',
                          body=json.dumps({'message':
                                           'tabel tiruan tidak ada: ' + tabel}))
            return
        isi = data[tabel]
        # .single() mengirim Accept: application/vnd.pgrst.object+json dan
        # menunggu SATU objek. maybeSingle() mengirim Accept biasa dan
        # mengurus senarainya sendiri, termasuk senarai kosong.
        objek = 'vnd.pgrst.object+json' in (req.headers.get('accept') or '')
        if objek and isinstance(isi, list):
            isi = isi[0] if isi else None
        if not objek and not isinstance(isi, list):
            isi = [isi]
        route.fulfill(status=200, content_type='application/json',
                      body=json.dumps(isi))

    def storage(route):
        route.fulfill(status=200, content_type='image/png', body=PNG)

    page.route('**/auth/v1/**', auth)
    page.route('**/rest/v1/**', rest)
    page.route('**/storage/v1/**', storage)
    # Peramban meminta /favicon.ico sendiri, dan 404-nya menjadi galat konsol
    # yang tidak ada hubungannya dengan halaman ini.
    page.route('**/favicon.ico',
               lambda r: r.fulfill(status=200, content_type='image/png',
                                   body=PNG))


# --------------------------------------------------------------- pengukur DOM

# Luberan yang DIPOTONG diam-diam. scrollWidth sama dengan innerWidth tidak
# membuktikan apa pun sendirian: halaman ini pernah meluber sampai 1295 piksel
# di layar 390 tanpa menyentuh scrollWidth, karena sebuah leluhur
# ber-overflow:hidden memotongnya. Jadi tepi kanan elemen terlebar DI DALAM
# tiap kartu diukur dan dibandingkan dengan tepi kanan kartunya.
#
# Satu pengecualian, dan hanya satu: subtree yang berada di dalam wadah
# ber-overflow-x auto atau scroll. Di sana isi yang lebih lebar dari wadahnya
# MEMANG dirancang begitu, dan orang bisa menggulungnya; baris tab di ruang
# Foto dan baris menu di lebar ponsel keduanya seperti itu. overflow:hidden
# TIDAK dikecualikan, karena justru itulah luberan yang dipotong diam-diam.
TEPI = """() => {
  const sel = '.adm-kartu, .adm-kotak, .adm-ulasan-kartu, .adm-foto-baris,' +
    ' .adm-login, .adm-ruang, .adm-tabpanel, .adm-profil-form, .adm-panduan';
  const digulung = (anak, batas) => {
    let n = anak.parentElement;
    while (n && n !== batas.parentElement) {
      const ox = getComputedStyle(n).overflowX;
      if (ox === 'auto' || ox === 'scroll') return true;
      n = n.parentElement;
    }
    return false;
  };
  const buruk = [];
  for (const w of document.querySelectorAll(sel)) {
    const rw = w.getBoundingClientRect();
    if (rw.width === 0 || rw.height === 0) continue;
    let maks = null;
    for (const anak of w.querySelectorAll('*')) {
      const cs = getComputedStyle(anak);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (cs.position === 'fixed' || cs.position === 'absolute') continue;
      if (digulung(anak, w)) continue;
      const r = anak.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (maks === null || r.right > maks.r) {
        maks = {r: r.right, tag: anak.tagName,
                kelas: (anak.className || '').toString().slice(0, 40)};
      }
    }
    if (maks && maks.r > rw.right + 1) {
      buruk.push({wadah: (w.className || '').toString().slice(0, 32),
                  tepiWadah: Math.round(rw.right),
                  tepiAnak: Math.round(maks.r),
                  anak: maks.tag + '.' + maks.kelas});
    }
  }
  return buruk;
}"""

# Penanda fokus. Fokus dipindahkan dengan Tab sungguhan, bukan element.focus(),
# karena :focus-visible di site.css hanya berlaku untuk fokus dari papan ketik.
# Yang diwajibkan: outline yang terlihat ATAU box-shadow. Kolom isian di situs
# ini memang memakai box-shadow dan outline:none, jadi menuntut outline saja
# akan salah menuduh.
FOKUS = """() => {
  const e = document.activeElement;
  if (!e || e === document.body) return null;
  const c = getComputedStyle(e);
  const outline = c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0;
  const bayang = c.boxShadow && c.boxShadow !== 'none';
  return {
    tag: e.tagName,
    kelas: (e.className || '').toString().slice(0, 40),
    id: e.id || '',
    teks: (e.textContent || e.value || e.type || '').trim().slice(0, 24),
    tampak: !!(outline || bayang),
  };
}"""

# Bukti bahwa teks bebas tidak pernah menjadi markup. Ini pemeriksaan
# terpenting di berkas ini: isi ulasan adalah satu-satunya tempat di seluruh
# situs yang menerima tulisan bebas dari luar, dan halaman yang menerimanya
# juga memuat tombol hapus.
XSS = """() => {
  const panel = document.getElementById('adm-panel');
  const imgAneh = [...document.querySelectorAll('img')]
    .filter(i => {
      const s = i.getAttribute('src') || '';
      return s === 'x' || /\\/x$/.test(s) || s.startsWith('data:text');
    })
    .map(i => i.getAttribute('src'));
  return {
    skripBerjalan: window.__xss_skrip !== undefined,
    gambarBerjalan: window.__xss_gambar !== undefined,
    onerror: document.querySelectorAll('[onerror]').length,
    skripDiPanel: panel ? panel.querySelectorAll('script').length : -1,
    tebalDiPanel: panel ? panel.querySelectorAll('b, i, u').length : -1,
    imgAneh: imgAneh,
  };
}"""

# Butir menu yang masih redup. Ia <span ber-aria-disabled>, bukan <button>,
# jadi ia memang tidak bisa diklik dan tidak bisa dicapai Tab. Keduanya
# dibuktikan, bukan dipercaya.
REDUP = """() => {
  const butir = [...document.querySelectorAll('.adm-nav__btn--redup')];
  const hasil = [];
  for (const b of butir) {
    b.focus();
    hasil.push({
      tag: b.tagName,
      teks: (b.textContent || '').trim().slice(0, 30),
      aria: b.getAttribute('aria-disabled'),
      tabindex: b.getAttribute('tabindex'),
      tabIndexProp: b.tabIndex,
      menerimaFokus: document.activeElement === b,
    });
  }
  if (document.activeElement && document.activeElement.blur) {
    document.activeElement.blur();
  }
  return hasil;
}"""

# --------------------------------------------------------------- ruang

# nav: id tombol menu samping, null kalau ruangnya tidak punya butir menu.
# Ruang Profil memang tidak punya: jalan masuknya lewat blok profil kanan atas.
RUANG = [
    ('dashboard', 'nav-dashboard'),
    ('foto', 'nav-foto'),
    ('pengaturan', 'nav-pengaturan'),
    ('ulasan', 'nav-ulasan'),
    ('profil', None),
]

LEBAR = [390, 1440]

# Jumlah baris foto per kelompok, sama dengan GRUP di admin-foto.js. Ditulis
# sebagai angka di sini DENGAN SENGAJA: kalau daftarnya di sana berubah,
# gerbang ini harus merah dan memaksa orang melihat perubahannya, bukan
# mengikutinya diam-diam.
KELOMPOK_FOTO = [
    ('adm-foto-beranda', 5),
    ('adm-foto-acara', 5),
    ('adm-foto-portofolio', 9),
    ('adm-foto-tentang', 1),
]


def tenang(page):
    """Menunggu seluruh transisi CSS selesai sebelum warna diukur.

    Tanpa ini pengukur kontras membaca warna DI TENGAH transisi. Butir menu
    samping memakai `transition: background var(--t), color var(--t)`, jadi
    butir yang baru saja kehilangan keadaan aktifnya sedang memudar dari rose
    ke transparan saat diukur, dan latar rgba ber-alpha 0,004 terbaca sebagai
    rose pekat oleh CONTRAST. Yang dilaporkan jadi kegagalan kontras yang
    tidak pernah dilihat manusia mana pun.
    """
    try:
        page.wait_for_function(
            '() => document.getAnimations().every('
            'a => a.playState !== "running")', timeout=3000)
    except Exception:
        pass
    page.wait_for_timeout(120)


def buka_ruang(page, nama, nav):
    if nav:
        page.click('#' + nav)
    else:
        # Satu-satunya jalan ke ruang Profil, dan dengan membukanya lewat
        # jalan itu, menu kanan atas ikut teruji.
        page.click('#adm-profil-btn')
        page.click('#adm-profil-ubah')
    page.wait_for_selector('#ruang-' + nama, state='visible')
    tenang(page)


def periksa_tergambar(page, nama, modus, lapor):
    """Ruangnya benar-benar BERISI, bukan cuma ada judulnya.

    Tanpa ini, satu ruang yang gagal diisi tetap lulus semua pengukuran lain:
    kartu yang tidak pernah digambar tidak punya target sentuh kecil dan tidak
    punya teks berkontras rendah.
    """
    if nama == 'dashboard':
        # Kartu "Status perubahan" memang jatuh ke keadaan galat saat tabelnya
        # kosong, dan itu BENAR: tanpa satu pun waktu perubahan di basis data,
        # tidak ada yang bisa dibandingkan dengan penanda build, dan kartu
        # berangka karangan lebih buruk daripada kartu yang mengaku tidak
        # tahu. Jadi yang diwajibkan berbeda per modus, bukan "selalu siap".
        wajib = {'foto': 'siap', 'pengaturan': 'siap', 'dibangun': 'siap',
                 'status': 'siap' if modus == 'berisi' else 'galat'}
        for k, harus in wajib.items():
            state = page.get_attribute('#kartu-' + k, 'data-state')
            nilai = page.inner_text('#nilai-' + k).strip()
            if state != harus:
                lapor('kartu %s berkeadaan %s, seharusnya %s, nilai=%r'
                      % (k, state, harus, nilai))
            if not nilai or nilai == 'Memuat':
                lapor('kartu %s tidak pernah selesai dihitung, nilai=%r'
                      % (k, nilai))
        for w in ['adm-perlu-isi', 'adm-terbaru-isi']:
            if page.eval_on_selector(
                    '#' + w, 'e => e.children.length') == 0:
                lapor('panel #%s kosong' % w)
    elif nama == 'foto':
        for wadah, jumlah in KELOMPOK_FOTO:
            n = page.eval_on_selector(
                '#' + wadah,
                "e => e.querySelectorAll('.adm-foto-baris').length")
            if n != jumlah:
                lapor('kelompok #%s punya %d baris, seharusnya %d'
                      % (wadah, n, jumlah))
    elif nama == 'pengaturan':
        if page.query_selector('#adm-form') is None:
            lapor('formulir pengaturan tidak tergambar')
            return
        n = page.eval_on_selector(
            '#adm-form', "e => e.querySelectorAll('input').length")
        if n != 7:
            lapor('formulir pengaturan punya %d kolom, seharusnya 7' % n)
    elif nama == 'ulasan':
        if page.query_selector('#adm-ulasan-form') is None:
            lapor('formulir tambah ulasan tidak tergambar')
        n = page.eval_on_selector(
            '#adm-ulasan-isi',
            "e => e.querySelectorAll('.adm-ulasan-kartu').length")
        harus = len(DATA[modus]['ulasan'])
        if n != harus:
            lapor('daftar ulasan punya %d kartu, seharusnya %d' % (n, harus))
        if harus == 0 and page.query_selector(
                '#adm-ulasan-isi .outcome[data-state="empty"]') is None:
            lapor('tabel ulasan kosong tapi keadaan kosongnya tidak tergambar')
    elif nama == 'profil':
        if page.query_selector('#adm-profil-form') is None:
            lapor('formulir profil tidak tergambar')
            return
        if modus == 'kosong':
            # Nama dan jabatan kosong, jadi inilah keadaan yang menggambar
            # lingkaran inisial. Kalau ia hilang, blok kanan atas berubah jadi
            # kotak kosong yang terbaca sebagai blok yang gagal memuat.
            for w in ['adm-profil-foto', 'adm-profil-besar']:
                t = page.eval_on_selector(
                    '#' + w,
                    "e => { const i = e.querySelector('.adm-avatar__inisial');"
                    " return i ? i.textContent.trim() : ''; }")
                if not t:
                    lapor('lingkaran inisial di #%s kosong' % w)

    # Kotak galat di mana pun berarti sebuah pengambilan gagal. Di gerbang ini
    # seluruh pengambilan dijawab data tiruan, jadi kotak galat berarti
    # halamannya meminta sesuatu yang belum ada di berkas ini, dan itu harus
    # terlihat, bukan lolos.
    galat = page.eval_on_selector_all(
        '#ruang-' + nama + ' .outcome[data-state="error"]',
        'xs => xs.map(x => x.textContent.trim().slice(0, 120))')
    for g in galat:
        lapor('kotak galat di layar: %r' % g)


def sapu_tab(page, nama, lapor, mulai=None, batas=25):
    """Tab berurutan, lalu dua hal diukur sekaligus.

    Satu, tiap perhentian Tab punya penanda fokus yang terlihat. Dua, tidak
    satu pun butir menu redup pernah menjadi perhentian Tab.

    `mulai` adalah id simpul tempat sapuan dimulai. Tanpa itu sapuan selalu
    berangkat dari awal dokumen dan, dengan batas 25 perhentian, selalu
    berhenti di menu samping serta blok profil tanpa pernah sampai ke kendali
    di dalam ruang yang sedang diperiksa. Dengan judul ruang sebagai titik
    berangkat, sapuan masuk ke kendali ruang itu. Menu samping sendiri disapu
    sekali per sesi dengan `mulai=None`.
    """
    if mulai:
        page.evaluate(
            """(id) => { const e = document.getElementById(id);
                 e.tabIndex = -1; e.focus(); }""", mulai)
    else:
        page.evaluate(
            "() => { if (document.activeElement && "
            "document.activeElement.blur) document.activeElement.blur();"
            " document.body.focus(); }")
    terlihat = []
    for _ in range(batas):
        page.keyboard.press('Tab')
        info = page.evaluate(FOKUS)
        if info is None:
            continue
        kunci = info['tag'] + '.' + info['kelas'] + '#' + info['id']
        if kunci in terlihat:
            break
        terlihat.append(kunci)
        if 'adm-nav__btn--redup' in info['kelas']:
            lapor('butir menu redup %r bisa dicapai Tab' % info['teks'])
        if not info['tampak']:
            lapor('penanda fokus tidak terlihat pada %s %r'
                  % (kunci, info['teks']))
    # Kontrol positif untuk sapuan ini sendiri. Sapuan yang tidak pernah
    # berhenti di satu kendali pun akan melaporkan nol masalah, dan nol
    # masalah dari pengukur yang tidak mengukur apa pun adalah kebohongan.
    if len(terlihat) < 4:
        lapor('sapuan Tab hanya menemukan %d perhentian, terlalu sedikit '
              'untuk membuktikan apa pun' % len(terlihat))


def periksa_redup(page, lapor):
    butir = page.evaluate(REDUP)
    if len(butir) != 3:
        lapor('butir menu redup ada %d, seharusnya 3' % len(butir))
    for b in butir:
        if b['tag'] != 'SPAN':
            lapor('butir redup %r digambar sebagai <%s>, bukan <span>'
                  % (b['teks'], b['tag'].lower()))
        if b['aria'] != 'true':
            lapor('butir redup %r tanpa aria-disabled="true"' % b['teks'])
        if b['tabindex'] is not None or b['tabIndexProp'] >= 0:
            lapor('butir redup %r bisa difokus, tabindex=%r'
                  % (b['teks'], b['tabindex']))
        if b['menerimaFokus']:
            lapor('butir redup %r menerima fokus' % b['teks'])

    # Diklik satu per satu. Ruang yang terbuka harus tetap yang sama, dan
    # tidak boleh ada ruang baru yang muncul di baliknya.
    sebelum = page.evaluate(
        "() => [...document.querySelectorAll('.adm-ruang')]"
        ".filter(r => !r.hidden).map(r => r.id).join(',')")
    for i in range(len(butir)):
        page.eval_on_selector_all(
            '.adm-nav__btn--redup',
            '(xs, i) => xs[i].click()', i)
    sesudah = page.evaluate(
        "() => [...document.querySelectorAll('.adm-ruang')]"
        ".filter(r => !r.hidden).map(r => r.id).join(',')")
    if sebelum != sesudah:
        lapor('mengklik butir menu redup memindahkan ruang: %r jadi %r'
              % (sebelum, sesudah))


def periksa_xss(page, lapor):
    h = page.evaluate(XSS)
    if h['skripBerjalan']:
        lapor('<script> dari isi ulasan BERJALAN')
    if h['gambarBerjalan']:
        lapor('<img onerror> dari isi ulasan BERJALAN')
    if h['onerror']:
        lapor('ada %d elemen ber-atribut onerror dari data' % h['onerror'])
    if h['skripDiPanel']:
        lapor('ada %d elemen <script> di dalam #adm-panel' % h['skripDiPanel'])
    if h['tebalDiPanel']:
        lapor('ada %d elemen <b>/<i>/<u> di dalam #adm-panel, '
              'markup dari data' % h['tebalDiPanel'])
    if h['imgAneh']:
        lapor('ada <img> yang src-nya bukan dari bucket: %r' % h['imgAneh'])


def kontrol_positif(page, lapor):
    """Membuktikan teks jahat BENAR-BENAR sampai ke halaman.

    Tanpa ini, mock yang gagal membuat seluruh pemeriksaan XSS di atas lulus
    tanpa menguji satu pun, karena halaman yang kosong juga tidak punya
    <script> dari data.
    """
    ada = page.evaluate(
        """(p) => {
          const teks = document.getElementById('adm-panel').textContent;
          const nilai = [...document.querySelectorAll('input, textarea')]
            .map(e => e.value).join('\\n');
          return {teks: teks.includes(p), nilai: nilai.includes(p)};
        }""", PENANDA)
    if not ada['teks']:
        lapor('kontrol positif gagal: penanda %s tidak muncul sebagai teks, '
              'jadi data tiruan tidak sampai ke halaman' % PENANDA)
    if not ada['nilai']:
        lapor('kontrol positif gagal: penanda %s tidak muncul di satu pun '
              'kolom isian' % PENANDA)


# --------------------------------------------------------------- statis

# Aksaranya ditulis sebagai kode, bukan diketik, supaya satu-satunya em dash
# di repo ini tidak tinggal di dalam pendeteksi em dash. Pencarian cepat
# dengan grep atas seluruh repo karena itu tetap bersih.
EM_DASH = chr(0x2014)


def tanpa_komentar(s):
    """Membuang komentar sebelum kata innerHTML dihitung.

    Ini bukan kerapian. admin-ulasan.js MENJELASKAN di komentar kepalanya
    bahwa tidak ada satu pun innerHTML di berkas itu, dan penghitung yang
    membaca komentar akan menuduhnya memakai innerHTML satu kali. Gerbang
    yang menuduh berkas yang benar akan dimatikan orang.
    """
    s = re.sub(r'/\*.*?\*/', '', s, flags=re.S)
    return '\n'.join(b for b in s.splitlines() if not b.lstrip().startswith('//'))


def pindai_statis(gagal):
    """Dua pemeriksaan yang tidak butuh peramban sama sekali."""
    scripts = os.path.join(AKAR, 'src', 'scripts')

    # Nol innerHTML di keempat berkas yang menggambar data dari basis data.
    for nama in ['admin-foto.js', 'admin-ulasan.js',
                 'admin-dasbor.js', 'admin-profil.js']:
        p = os.path.join(scripts, nama)
        if not os.path.exists(p):
            gagal.append('statis: %s tidak ada' % nama)
            continue
        n = len(re.findall(r'\binnerHTML\b',
                           tanpa_komentar(open(p, encoding='utf-8').read())))
        if n:
            gagal.append('statis: %s memakai innerHTML %d kali' % (nama, n))

    # admin.js masih punya dua pemakaian lama di muatPengaturan(). Keduanya
    # SUDAH ADA sebelum gerbang ini dibuat dan tidak digagalkan di sini, tapi
    # angkanya dipatok supaya ia tidak bisa bertambah diam-diam.
    LAMA = 2
    p = os.path.join(scripts, 'admin.js')
    n = len(re.findall(r'\binnerHTML\b',
                       tanpa_komentar(open(p, encoding='utf-8').read())))
    if n > LAMA:
        gagal.append('statis: admin.js memakai innerHTML %d kali, '
                     'naik dari %d yang sudah ada' % (n, LAMA))
    elif n < LAMA:
        print('CATAT admin.js sekarang memakai innerHTML %d kali, '
              'turun dari %d. Turunkan LAMA di check_admin.py.' % (n, LAMA))
    else:
        print('CATAT admin.js memakai innerHTML %d kali di muatPengaturan(), '
              'sama seperti sebelum gerbang ini ada.' % n)

    # Nol em dash di seluruh src/.
    for akar, _, berkas in os.walk(os.path.join(AKAR, 'src')):
        for b in sorted(berkas):
            p = os.path.join(akar, b)
            try:
                s = open(p, encoding='utf-8').read()
            except (UnicodeDecodeError, OSError):
                continue
            if EM_DASH in s:
                gagal.append('statis: em dash di %s'
                             % os.path.relpath(p, AKAR).replace('\\', '/'))


# --------------------------------------------------------------- utama

def main(base):
    gagal = []
    pindai_statis(gagal)

    with sync_playwright() as p:
        b = p.chromium.launch()
        for modus in ['kosong', 'berisi']:
            for lebar in LEBAR:
                ctx = b.new_context(
                    viewport={'width': lebar, 'height': 900},
                    is_mobile=lebar < 700, has_touch=lebar < 700)
                page = ctx.new_page()
                keadaan = {'auth': 'galat'}
                pasang_mock(page, modus, keadaan)

                konsol = []
                page.on('console', lambda m: konsol.append(
                    m.type + ': ' + m.text) if m.type == 'error' else None)
                page.on('pageerror', lambda e: konsol.append(
                    'pageerror: ' + str(e)))

                tanda = '%s/%d' % (modus, lebar)

                def lapor(teks, tanda=tanda):
                    gagal.append('%s: %s' % (tanda, teks))

                page.goto(base + '/admin', wait_until='networkidle')

                # 1. Layar login.
                if page.is_hidden('#adm-login'):
                    lapor('formulir login tidak terlihat')
                if page.is_visible('#adm-panel'):
                    lapor('panel sudah terlihat sebelum login')
                if page.is_visible('#adm-memuat'):
                    lapor('layar "Memeriksa sesi" tidak pernah hilang')

                # Galat konsol di layar login diperiksa SEBELUM kata sandi
                # salah dicoba, karena percobaan itu memang menghasilkan satu
                # balasan HTTP 400 dan peramban selalu mencatat balasan gagal
                # ke konsol. Itu perilaku peramban, bukan cacat halaman.
                for k in konsol:
                    lapor('galat konsol di layar login: %s' % k[:200])
                konsol.clear()

                # 2. Kata sandi salah. Auth masih di keadaan 'galat'.
                page.fill('#adm-email', 'bukan@contoh.test')
                page.fill('#adm-sandi', 'bukan-kata-sandi')
                page.click('#adm-masuk')
                page.wait_for_function(
                    "() => document.getElementById('adm-login-err')"
                    ".textContent.trim() !== ''")
                pesan = page.inner_text('#adm-login-err').strip()
                if INGGRIS.lower() in pesan.lower():
                    lapor('pesan galat login memuat teks Inggris mentah dari '
                          'Supabase: %r' % pesan)
                if 'kata sandi' not in pesan.lower():
                    lapor('pesan galat login tidak menyebut sebabnya dalam '
                          'bahasa Indonesia: %r' % pesan)
                if page.is_visible('#adm-panel'):
                    lapor('panel terbuka walau login gagal')

                # Satu-satunya galat konsol yang diizinkan di seluruh gerbang
                # ini: balasan 400 dari permintaan login yang memang sengaja
                # ditolak. Apa pun selain itu tetap dilaporkan.
                for k in konsol:
                    if 'status of 400' not in k:
                        lapor('galat konsol saat login gagal: %s' % k[:200])
                konsol.clear()

                # 3. Login yang berhasil, lalu tiap ruang.
                keadaan['auth'] = 'sukses'
                page.click('#adm-masuk')
                page.wait_for_selector('#adm-panel', state='visible')
                page.wait_for_load_state('networkidle')
                tenang(page)

                periksa_redup(page, lapor)
                # Satu sapuan Tab dari awal dokumen, yang melewati menu
                # samping. Sapuan per ruang di bawah berangkat dari judul
                # ruangnya, jadi tanpa sapuan ini menu samping tidak pernah
                # ikut disapu.
                sapu_tab(page, 'menu samping', lapor)

                # Pengukur CONTRAST milik check_browser.py menyapu seluruh
                # `body *`, dan teks di dalam ruang yang tersembunyi ikut
                # tersapu karena computed style anaknya tidak ikut menjadi
                # display:none. Itu justru menambah jangkauan, tapi tanpa
                # penyaring di bawah satu teks berkontras rendah akan
                # dilaporkan sepuluh kali, sekali per ruang per lebar.
                terlihat_kontras = set()

                for nama, nav in RUANG:
                    buka_ruang(page, nama, nav)

                    def lapor_ruang(teks, nama=nama, tanda=tanda):
                        gagal.append('%s /%s: %s' % (tanda, nama, teks))

                    try:
                        periksa_tergambar(page, nama, modus, lapor_ruang)
                    except Exception as e:
                        lapor_ruang('pemeriksaan tergambar meledak: %s'
                                    % str(e).splitlines()[0][:160])

                    # Ruang Foto punya empat tab, dan hanya isi tab yang
                    # aktif yang terlihat. Mengukur tab pertama saja berarti
                    # lima belas baris foto dan satu-satunya <select> di
                    # seluruh halaman, menu kategori di tab Portofolio, tidak
                    # pernah diukur sama sekali.
                    pandangan = (['beranda', 'acara', 'portofolio', 'tentang']
                                 if nama == 'foto' else [None])
                    for tab in pandangan:
                        if tab:
                            page.click('#tab-' + tab)
                            tenang(page)
                        sebut = nama + (('/' + tab) if tab else '')

                        def lapor_pandang(teks, sebut=sebut, tanda=tanda):
                            gagal.append('%s /%s: %s' % (tanda, sebut, teks))

                        kecil = page.evaluate(TAP)
                        if kecil:
                            lapor_pandang('target sentuh di bawah 44px: %s'
                                          % kecil[:8])

                        for bk in page.evaluate(CONTRAST):
                            kunci = '%s|%s|%s' % (bk['t'], bk['color'],
                                                  bk['bg'])
                            if kunci in terlihat_kontras:
                                continue
                            terlihat_kontras.add(kunci)
                            lapor_pandang('kontras di bawah AA: %s' % bk)

                        ow = page.evaluate(
                            '() => document.documentElement.scrollWidth - '
                            'document.documentElement.clientWidth')
                        if ow > 0:
                            lapor_pandang('overflow horizontal %dpx' % ow)

                        tepi = page.evaluate(TEPI)
                        if tepi:
                            lapor_pandang('isi meluber melewati tepi kanan '
                                          'wadahnya: %s' % tepi[:6])

                        sapu_tab(page, sebut, lapor_pandang,
                                 mulai='judul-' + nama)

                        if modus == 'berisi':
                            periksa_xss(page, lapor_pandang)

                if modus == 'berisi':
                    kontrol_positif(page, lapor)

                for k in konsol:
                    lapor('galat konsol di dalam panel: %s' % k[:200])

                ctx.close()
        b.close()

    for g in gagal:
        print('GAGAL', g)
    print('check_admin: %d masalah' % len(gagal))
    return 1 if gagal else 0


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('pakai: python tools/verify/check_admin.py http://127.0.0.1:8899')
        sys.exit(2)
    sys.exit(main(sys.argv[1].rstrip('/')))
