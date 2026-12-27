import { Op } from 'sequelize';
import { KategoriMenu, Menu } from '../models/index.js';

const kirim = (res, status, message, data) =>
    res.status(status).json({ success: status < 400, message, data });

const aman = (fn) => async (req, res) => {
    try {
        if (req.params.id && !/^\d+$/.test(req.params.id)) return kirim(res, 400, 'ID harus berupa angka');
        await fn(req, res);
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') return kirim(res, 409, 'Nama kategori sudah ada');
        console.error(error);
        kirim(res, 500, 'Terjadi kesalahan pada server');
    }
};

const cari = (id) => KategoriMenu.findOne({ where: { id, aktif: true } });

export const daftar = aman(async (req, res) => {
    const { search = '' } = req.query;
    const data = await KategoriMenu.findAll({
        where: { aktif: true, nama_kategori: { [Op.iLike]: `%${search}%` } },
        order: [['nama_kategori', 'ASC']]
    });
    kirim(res, 200, 'Daftar kategori menu', data);
});

export const detail = aman(async (req, res) => {
    const kategori = await cari(req.params.id);
    if (!kategori) return kirim(res, 404, 'Kategori tidak ditemukan');
    kirim(res, 200, 'Detail kategori', kategori);
});

export const tambah = aman(async (req, res) => {
    const nama = String(req.body?.nama_kategori || '').trim();
    if (!nama) return kirim(res, 400, 'Nama kategori wajib diisi');
    const data = await KategoriMenu.create({ nama_kategori: nama, deskripsi: req.body.deskripsi });
    kirim(res, 201, 'Kategori ditambahkan', data);
});

export const ubah = aman(async (req, res) => {
    const { nama_kategori, deskripsi } = req.body || {};
    if (nama_kategori !== undefined && !String(nama_kategori).trim()) return kirim(res, 400, 'Nama kategori tidak boleh kosong');
    const kategori = await cari(req.params.id);
    if (!kategori) return kirim(res, 404, 'Kategori tidak ditemukan');
    await kategori.update({ nama_kategori: nama_kategori === undefined ? undefined : String(nama_kategori).trim(), deskripsi });
    kirim(res, 200, 'Kategori diperbarui', kategori);
});

export const hapus = aman(async (req, res) => {
    const kategori = await cari(req.params.id);
    if (!kategori) return kirim(res, 404, 'Kategori tidak ditemukan');
    if (await Menu.count({ where: { kategori_id: kategori.id } })) {
        await kategori.update({ aktif: false });
        return kirim(res, 200, 'Kategori dinonaktifkan karena masih dipakai menu');
    }
    await kategori.destroy();
    kirim(res, 200, 'Kategori dihapus');
});
