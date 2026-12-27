import express from 'express';

const spec = {
    openapi: '3.0.3',
    info: { title: 'Pelayanan Kasir Warung API', version: '1.0.0' },
    components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
    security: [{ bearerAuth: [] }],
    paths: {}
};

function skema(v) {
    if (Array.isArray(v)) return { type: 'array', items: skema(v[0]) };
    if (typeof v === 'object') return { type: 'object', properties: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, skema(x)])) };
    return { type: typeof v, example: v };
}

function api(method, path, tag, summary, { body, query = [], publik = false, ok = 200, peran = false } = {}) {
    const kode = { [ok]: 'Berhasil', 500: 'Kesalahan server' };
    if (body) kode[400] = 'Input tidak valid';
    if (!publik) kode[401] = 'Token tidak valid';
    if (peran) kode[403] = 'Tidak punya izin';
    if (path.includes('{id}')) kode[404] = 'Data tidak ditemukan';

    const parameters = query.map(name => ({ name, in: 'query', schema: { type: 'string' } }));
    if (path.includes('{id}')) parameters.push({ name: 'id', in: 'path', required: true, schema: { type: 'integer' } });

    spec.paths[path] ??= {};
    spec.paths[path][method] = {
        tags: [tag],
        summary: peran ? summary + ' (khusus PEMILIK)' : summary,
        parameters,
        ...(publik && { security: [] }),
        ...(body && { requestBody: { required: true, content: { 'application/json': { schema: skema(body) } } } }),
        responses: Object.fromEntries(Object.entries(kode).map(([k, description]) => [k, {
            description,
            content: { 'application/json': { schema: skema({ success: Number(k) < 300, message: description }) } }
        }]))
    };
}

const P = true;
api('post', '/api/auth/register', 'Auth', 'Daftar akun', { publik: true, ok: 201, body: { nama: 'Uji', username: 'uji', password: 'Ujicoba123', peran: 'KASIR' } });
api('post', '/api/auth/login', 'Auth', 'Login', { publik: true, body: { username: 'pemilik', password: 'Pemilik123!' } });
api('post', '/api/auth/refresh', 'Auth', 'Perbarui token', { publik: true, body: { refreshToken: 'tempel_refresh_token' } });
api('post', '/api/auth/logout', 'Auth', 'Logout', { publik: true });
api('get', '/api/auth/profile', 'Auth', 'Profil');
api('get', '/api/users', 'Pengguna', 'Daftar pengguna', { peran: P });
api('post', '/api/users', 'Pengguna', 'Tambah pengguna', { peran: P, ok: 201, body: { nama: 'Kasir Dua', username: 'kasir2', password: 'Kasir123!' } });
api('put', '/api/users/{id}', 'Pengguna', 'Ubah pengguna', { peran: P, body: { nama: 'Kasir Demo', aktif: true } });
api('delete', '/api/users/{id}', 'Pengguna', 'Nonaktifkan pengguna', { peran: P });
api('get', '/api/menu-categories', 'Kategori Menu', 'Daftar kategori menu');
api('post', '/api/menu-categories', 'Kategori Menu', 'Tambah kategori menu', { ok: 201, body: { nama_kategori: 'Camilan' } });
api('get', '/api/menus', 'Menu', 'Daftar dan cari menu', { query: ['search', 'kategori_id', 'tersedia'] });
api('get', '/api/menus/{id}', 'Menu', 'Detail menu');
api('post', '/api/menus', 'Menu', 'Tambah menu', { ok: 201, body: { kategori_id: 1, nama_menu: 'Soto', harga: 13000, stok: 20 } });
api('put', '/api/menus/{id}', 'Menu', 'Ubah menu', { body: { harga: 16000 } });
api('delete', '/api/menus/{id}', 'Menu', 'Hapus menu');
api('get', '/api/transactions', 'Transaksi', 'Daftar dan cari transaksi', { query: ['search', 'tanggal', 'status', 'metode_pembayaran'] });
api('get', '/api/transactions/{id}', 'Transaksi', 'Detail transaksi');
api('post', '/api/transactions', 'Transaksi', 'Buat transaksi', { ok: 201, body: { items: [{ menu_id: 1, jumlah: 2 }], metode_pembayaran: 'TUNAI', jumlah_bayar: 50000 } });
api('delete', '/api/transactions/{id}', 'Transaksi', 'Batalkan transaksi', { peran: P, body: { alasan_batal: 'Salah input' } });
api('get', '/api/expense-categories', 'Kategori Pengeluaran', 'Daftar dan cari', { query: ['search'] });
api('post', '/api/expense-categories', 'Kategori Pengeluaran', 'Tambah', { peran: P, ok: 201, body: { nama_kategori: 'Listrik' } });
api('put', '/api/expense-categories/{id}', 'Kategori Pengeluaran', 'Ubah', { peran: P, body: { nama_kategori: 'Operasional Harian' } });
api('delete', '/api/expense-categories/{id}', 'Kategori Pengeluaran', 'Hapus', { peran: P });
api('get', '/api/expenses', 'Pengeluaran', 'Daftar dan cari', { query: ['search', 'tanggal'] });
api('post', '/api/expenses', 'Pengeluaran', 'Catat pengeluaran', { ok: 201, body: { kategori_id: 1, keterangan: 'Beli telur', jumlah: 30000 } });
api('put', '/api/expenses/{id}', 'Pengeluaran', 'Ubah', { peran: P, body: { jumlah: 80000 } });
api('delete', '/api/expenses/{id}', 'Pengeluaran', 'Batalkan', { peran: P });
api('get', '/api/cash-closings', 'Tutup Kas', 'Rekap harian', { query: ['tanggal'] });
api('post', '/api/cash-closings', 'Tutup Kas', 'Tutup kas', { ok: 201, body: { saldo_awal: 100000, uang_fisik: 100000 } });
api('post', '/api/cash-closings/{id}/reopen', 'Tutup Kas', 'Buka kembali kas', { peran: P, body: { alasan_buka_kembali: 'Transaksi susulan' } });
api('get', '/api/reports/summary', 'Laporan', 'Ringkasan laporan', { peran: P, query: ['from', 'to'] });

api('get', '/api/menu-categories/{id}', 'Kategori Menu', 'Detail kategori menu');
api('put', '/api/menu-categories/{id}', 'Kategori Menu', 'Ubah kategori menu', { peran: true, body: { nama_kategori: 'Snack' } });
api('delete', '/api/menu-categories/{id}', 'Kategori Menu', 'Hapus kategori menu', { peran: true });
spec.paths['/api/menu-categories'].get.parameters.push({ name: 'search', in: 'query', schema: { type: 'string' } });

const cdn = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14';
const router = express.Router();
router.get('/openapi.json', (req, res) => res.json(spec));
router.get('/', (req, res) => {
    res.removeHeader('Content-Security-Policy');
    res.send(`<!doctype html><meta charset="utf-8"><title>API Docs</title>
<link rel="stylesheet" href="${cdn}/swagger-ui.css"><div id="ui"></div>
<script src="${cdn}/swagger-ui-bundle.js"></script>
<script>SwaggerUIBundle({ url: '/api-docs/openapi.json', dom_id: '#ui' });</script>`);
});

export default router;
