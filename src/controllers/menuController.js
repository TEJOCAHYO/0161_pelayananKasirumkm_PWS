import { Op } from 'sequelize';
import { sequelize, Menu, KategoriMenu } from '../models/index.js';

const kirim = (res, status, message, data) =>
    res.status(status).json({ success: status < 400, message, data });

const KOLOM = ['kategori_id', 'nama_menu', 'deskripsi', 'harga', 'harga_modal', 'stok', 'foto_path', 'tersedia'];

function periksa(body, baru) {
    const { nama_menu, harga, stok } = body;
    if ((baru || nama_menu !== undefined) && !String(nama_menu || '').trim()) return 'Nama menu wajib diisi';
    if ((baru || harga !== undefined) && !(Number(harga) > 0)) return 'Harga harus lebih dari 0';
    if (stok !== undefined && !(Number.isInteger(Number(stok)) && Number(stok) >= 0)) return 'Stok harus bilangan bulat, minimal 0';
    return null;
}

const ambil = (body) => Object.fromEntries(KOLOM.filter((k) => body[k] !== undefined).map((k) => [k, body[k]]));

// Membungkus handler agar semua error ditangani di satu tempat
const aman = (fn) => async (req, res) => {
    try {
        if (req.params.id && !/^\d+$/.test(req.params.id)) return kirim(res, 400, 'ID harus berupa angka');
        await fn(req, res);
    } catch (error) {
        if (error.name === 'SequelizeForeignKeyConstraintError') return kirim(res, 400, 'Kategori tidak ditemukan');
        console.error(error);
        kirim(res, 500, 'Terjadi kesalahan pada server');
    }
};

export const daftar = aman(async (req, res) => {
    const { search = '', kategori_id, tersedia } = req.query;
    const where = { aktif: true, nama_menu: { [Op.iLike]: `%${search}%` } };
    if (kategori_id) where.kategori_id = Number(kategori_id) || 0;
    if (tersedia) where.tersedia = tersedia === 'true';
    const data = await Menu.findAll({ where, include: KategoriMenu, order: [['nama_menu', 'ASC']] });
    kirim(res, 200, 'Daftar menu', data);
});

export const detail = aman(async (req, res) => {
    const menu = await Menu.findByPk(req.params.id, { include: KategoriMenu });
    if (!menu) return kirim(res, 404, 'Menu tidak ditemukan');
    kirim(res, 200, 'Detail menu', menu);
});

export const tambah = aman(async (req, res) => {
    const body = req.body || {};
    const salah = periksa(body, true);
    if (salah) return kirim(res, 400, salah);
    kirim(res, 201, 'Menu ditambahkan', await Menu.create(ambil(body)));
});

export const ubah = aman(async (req, res) => {
    const body = req.body || {};
    const salah = periksa(body, false);
    if (salah) return kirim(res, 400, salah);
    const menu = await Menu.findByPk(req.params.id);
    if (!menu) return kirim(res, 404, 'Menu tidak ditemukan');
    kirim(res, 200, 'Menu diperbarui', await menu.update(ambil(body)));
});

export const hapus = aman(async (req, res) => {
    const menu = await Menu.findByPk(req.params.id);
    if (!menu) return kirim(res, 404, 'Menu tidak ditemukan');
    const [terpakai] = await sequelize.query(
        'SELECT 1 FROM detail_transaksi WHERE menu_id = :id LIMIT 1',
        { replacements: { id: menu.id } }
    );
    if (terpakai.length) {
        // Soft delete supaya riwayat transaksi tetap utuh
        await menu.update({ aktif: false, tersedia: false });
        return kirim(res, 200, 'Menu dinonaktifkan karena punya riwayat transaksi');
    }
    await menu.destroy();
    kirim(res, 200, 'Menu dihapus');
});
