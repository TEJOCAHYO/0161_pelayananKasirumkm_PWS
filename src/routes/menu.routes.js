import express from 'express';
import pool from '../../config/database.js';
import { autentikasi, hanyaPeran } from '../middleware/auth.middleware.js';

const router = express.Router();
router.use(autentikasi);
const pemilik = hanyaPeran('PEMILIK');

// Kolom aktif (penanda soft delete) tidak dikirim ke aplikasi
const formatMenu = ({ aktif, ...row }) => ({ ...row, tersedia: Boolean(row.tersedia) });

const SELECT_MENU = `
    SELECT m.*, k.nama_kategori
    FROM menu m
    LEFT JOIN kategori_menu k ON k.id = m.kategori_id
    WHERE m.aktif = true`;

async function cariMenu(id) {
    const [rows] = await pool.query(`${SELECT_MENU} AND m.id = ?`, [id]);
    return rows[0] ? formatMenu(rows[0]) : null;
}

function parseTersedia(tersedia, status, defaultValue) {
    if (tersedia !== undefined && tersedia !== null) {
        return String(tersedia).toLowerCase() === 'true';
    }
    if (status !== undefined && status !== null) {
        return String(status).toLowerCase() !== 'habis';
    }
    return defaultValue;
}

const gagal = (res, error, message) => {
    console.error(error);
    return res.status(500).json({ success: false, message });
};

const tidakAda = (res) =>
    res.status(404).json({ success: false, message: 'Menu tidak ditemukan' });

// READ + SEARCH (pemilik dan kasir)
router.get('/', async (req, res) => {
    const { search = '', kategori_id, tersedia, status } = req.query;
    let query = `${SELECT_MENU} AND m.nama_menu LIKE ?`;
    const params = [`%${search}%`];

    if (kategori_id) {
        query += ' AND m.kategori_id = ?';
        params.push(kategori_id);
    }
    const filter = parseTersedia(tersedia || undefined, status || undefined, null);
    if (filter !== null) {
        query += ' AND m.tersedia = ?';
        params.push(filter);
    }
    query += ' ORDER BY m.nama_menu ASC';

    try {
        const [rows] = await pool.query(query, params);
        return res.json({ success: true, message: 'Daftar menu berhasil diambil', data: rows.map(formatMenu) });
    } catch (error) {
        return gagal(res, error, 'Gagal mengambil daftar menu');
    }
});

router.get('/:id', async (req, res) => {
    try {
        const menu = await cariMenu(req.params.id);
        return menu ? res.json({ success: true, data: menu }) : tidakAda(res);
    } catch (error) {
        return gagal(res, error, 'Gagal mengambil detail menu');
    }
});

// CREATE (pemilik)
router.post('/', pemilik, async (req, res) => {
    const {
        kategori_id,
        nama_menu,
        deskripsi = null,
        harga,
        harga_modal = null,
        stok = 0,
        tersedia,
        status,
        foto_path = null
    } = req.body;

    const namaTrimmed = String(nama_menu || '').trim();
    const hargaNum = Number(harga);

    if (!namaTrimmed || !(hargaNum > 0)) {
        return res.status(400).json({
            success: false,
            message: 'Nama menu wajib diisi dan harga jual harus lebih dari 0'
        });
    }

    const kategoriId = kategori_id ? Number(kategori_id) : null;
    const hargaModalNum = harga_modal === null || harga_modal === '' ? null : Number(harga_modal);
    const stokNum = Number(stok) || 0;
    const tersediaVal = Boolean(parseTersedia(tersedia, status, true));

    try {
        if (kategoriId !== null) {
            const kat = await pool.query(
                'SELECT id FROM kategori_menu WHERE id = $1 LIMIT 1',
                [kategoriId]
            );
            if (kat.rows.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: `Kategori menu dengan id ${kategoriId} tidak ditemukan`
                });
            }
        }

        const result = await pool.query(
            `INSERT INTO menu (
                kategori_id, nama_menu, deskripsi, harga, harga_modal, stok, tersedia, foto_path, aktif
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
             RETURNING id`,
            [
                kategoriId,
                namaTrimmed,
                deskripsi,
                hargaNum,
                hargaModalNum,
                stokNum,
                tersediaVal,
                foto_path
            ]
        );

        const newId = result.rows[0]?.id;
        return res.status(201).json({
            success: true,
            message: 'Menu berhasil ditambahkan',
            data: await cariMenu(newId)
        });
    } catch (error) {
        return gagal(res, error, 'Gagal menambahkan menu');
    }
});

// UPDATE (pemilik)
router.put('/:id', pemilik, async (req, res) => {
    const { kategori_id, nama_menu, deskripsi, harga, harga_modal, stok, tersedia, status, foto_path } = req.body;

    if (harga !== undefined && !(Number(harga) > 0)) {
        return res.status(400).json({ success: false, message: 'Harga jual harus lebih dari 0' });
    }

    try {
        const [result] = await pool.query(
            `UPDATE menu
             SET kategori_id = COALESCE(?, kategori_id),
                 nama_menu = COALESCE(?, nama_menu),
                 deskripsi = COALESCE(?, deskripsi),
                 harga = COALESCE(?, harga),
                 harga_modal = COALESCE(?, harga_modal),
                 stok = COALESCE(?, stok),
                 tersedia = COALESCE(?, tersedia),
                 foto_path = COALESCE(?, foto_path),
                 updated_at = NOW()
             WHERE id = ? AND aktif = true`,
            [kategori_id ?? null, nama_menu ?? null, deskripsi ?? null, harga ?? null, harga_modal ?? null,
                stok ?? null, parseTersedia(tersedia, status, null), foto_path ?? null, req.params.id]
        );
        if (result.affectedRows === 0) return tidakAda(res);
        return res.json({ success: true, message: 'Menu berhasil diperbarui', data: await cariMenu(req.params.id) });
    } catch (error) {
        return gagal(res, error, 'Gagal memperbarui menu');
    }
});

// DELETE (pemilik)
router.delete('/:id', pemilik, async (req, res) => {
    const { id } = req.params;
    try {
        const [used] = await pool.query('SELECT 1 FROM detail_transaksi WHERE menu_id = ? LIMIT 1', [id]);
        const [result] = used.length > 0
            ? await pool.query('UPDATE menu SET aktif = false, tersedia = false, updated_at = NOW() WHERE id = ?', [id])
            : await pool.query('DELETE FROM menu WHERE id = ?', [id]);
        if (result.affectedRows === 0) return tidakAda(res);
        return res.json({ success: true, message: 'Menu berhasil dihapus' });
    } catch (error) {
        return gagal(res, error, 'Gagal menghapus menu');
    }
});

export default router;
