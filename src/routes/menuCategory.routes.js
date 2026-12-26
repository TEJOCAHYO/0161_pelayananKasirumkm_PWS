import express from 'express';
import pool from '../../config/database.js';
import { autentikasi, hanyaPeran } from '../middleware/auth.middleware.js';

const router = express.Router();
router.use(autentikasi);
const pemilik = hanyaPeran('PEMILIK');

const formatCategory = (row) => ({
    id: Number(row.id),
    nama_kategori: row.nama_kategori,
    deskripsi: row.deskripsi ?? null,
    aktif: Boolean(row.aktif),
    created_at: row.created_at ?? null,
    updated_at: row.updated_at ?? null
});

async function cariKategori(id) {
    const result = await pool.query(
        'SELECT * FROM kategori_menu WHERE id = $1 AND aktif = true',
        [id]
    );
    return result.rows[0] ? formatCategory(result.rows[0]) : null;
}

function bacaInput(body) {
    return {
        nama: String(body.nama_kategori || '').trim(),
        deskripsi: body.deskripsi ? String(body.deskripsi).trim() : null
    };
}

function gagal(res, error, message) {
    if (error?.code === '23505') {
        return res.status(409).json({ success: false, message: 'Nama kategori sudah terdaftar' });
    }
    console.error(error);
    return res.status(500).json({ success: false, message });
}

const tidakAda = (res) =>
    res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });

const namaKosong = (res) =>
    res.status(400).json({ success: false, message: 'Nama kategori wajib diisi' });

router.get('/', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM kategori_menu WHERE aktif = true AND nama_kategori ILIKE $1 ORDER BY nama_kategori ASC',
            [`%${req.query.search || ''}%`]
        );
        return res.json({ success: true, data: result.rows.map(formatCategory) });
    } catch (error) {
        return gagal(res, error, 'Gagal memuat kategori menu');
    }
});

router.post('/', pemilik, async (req, res) => {
    const { nama, deskripsi } = bacaInput(req.body);
    if (!nama) return namaKosong(res);

    try {
        const lama = await pool.query(
            'SELECT id FROM kategori_menu WHERE nama_kategori = $1 AND aktif = false LIMIT 1',
            [nama]
        );
        let id = lama.rows[0]?.id;
        if (id) {
            await pool.query(
                'UPDATE kategori_menu SET aktif = true, deskripsi = $1, updated_at = NOW() WHERE id = $2',
                [deskripsi, id]
            );
        } else {
            const insertResult = await pool.query(
                'INSERT INTO kategori_menu (nama_kategori, deskripsi, aktif) VALUES ($1, $2, true) RETURNING id',
                [nama, deskripsi]
            );
            id = insertResult.rows[0].id;
        }
        return res.status(201).json({
            success: true,
            message: 'Kategori menu berhasil ditambahkan',
            data: await cariKategori(id)
        });
    } catch (error) {
        return gagal(res, error, 'Gagal menambahkan kategori menu');
    }
});

router.put('/:id', pemilik, async (req, res) => {
    const { nama, deskripsi } = bacaInput(req.body);
    if (!nama) return namaKosong(res);

    try {
        const result = await pool.query(
            'UPDATE kategori_menu SET nama_kategori = $1, deskripsi = $2, updated_at = NOW() WHERE id = $3 AND aktif = true',
            [nama, deskripsi, req.params.id]
        );
        if (result.rowCount === 0) return tidakAda(res);
        return res.json({
            success: true,
            message: 'Kategori menu berhasil diperbarui',
            data: await cariKategori(req.params.id)
        });
    } catch (error) {
        return gagal(res, error, 'Gagal memperbarui kategori menu');
    }
});

router.delete('/:id', pemilik, async (req, res) => {
    try {
        const dipakai = await pool.query(
            'SELECT 1 FROM menu WHERE kategori_id = $1 AND aktif = true LIMIT 1',
            [req.params.id]
        );
        if (dipakai.rows.length > 0) {
            return res.status(409).json({ success: false, message: 'Kategori masih dipakai oleh menu' });
        }
        const result = await pool.query(
            'UPDATE kategori_menu SET aktif = false, updated_at = NOW() WHERE id = $1',
            [req.params.id]
        );
        if (result.rowCount === 0) return tidakAda(res);
        return res.json({ success: true, message: 'Kategori menu berhasil dihapus' });
    } catch (error) {
        return gagal(res, error, 'Gagal menghapus kategori menu');
    }
});

export default router;
