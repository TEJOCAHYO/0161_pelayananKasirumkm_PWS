import express from 'express';
import pool from '../../config/database.js';
import { autentikasi, hanyaPeran } from '../middleware/auth.middleware.js';

const router = express.Router();
router.use(autentikasi);

router.get('/', async (req, res) => {
    const { search = '' } = req.query;
    try {
        const [rows] = await pool.query(
            `SELECT id, nama_kategori, deskripsi, aktif
             FROM kategori_pengeluaran
             WHERE aktif = true AND nama_kategori LIKE ?
             ORDER BY nama_kategori ASC`,
            [`%${search}%`]
        );
        return res.json({ success: true, data: rows });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Gagal memuat kategori pengeluaran' });
    }
});

router.post('/', hanyaPeran('PEMILIK'), async (req, res) => {
    const { nama_kategori, deskripsi = null } = req.body;
    if (!nama_kategori) return res.status(400).json({ success: false, message: 'Nama kategori wajib diisi' });
    try {
        const [insertResult] = await pool.query(
            `INSERT INTO kategori_pengeluaran (nama_kategori, deskripsi, aktif)
             VALUES (?, ?, true)`,
            [String(nama_kategori).trim(), deskripsi]
        );
        const [rows] = await pool.query(
            `SELECT * FROM kategori_pengeluaran WHERE id = ?`,
            [insertResult.insertId]
        );
        return res.status(201).json({ success: true, message: 'Kategori pengeluaran ditambahkan', data: rows[0] });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'Nama kategori sudah ada' });
        return res.status(500).json({ success: false, message: 'Gagal menambah kategori pengeluaran' });
    }
});

router.put('/:id', hanyaPeran('PEMILIK'), async (req, res) => {
    const { nama_kategori, deskripsi } = req.body;
    try {
        const [updateResult] = await pool.query(
            `UPDATE kategori_pengeluaran SET nama_kategori = ?, deskripsi = ?, updated_at = NOW()
             WHERE id = ?`,
            [String(nama_kategori).trim(), deskripsi ?? null, req.params.id]
        );
        if (updateResult.affectedRows === 0) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
        const [rows] = await pool.query(
            `SELECT * FROM kategori_pengeluaran WHERE id = ?`,
            [req.params.id]
        );
        return res.json({ success: true, message: 'Kategori diperbarui', data: rows[0] });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Gagal memperbarui kategori' });
    }
});

router.delete('/:id', hanyaPeran('PEMILIK'), async (req, res) => {
    const { id } = req.params;
    try {
        const [usedRows] = await pool.query(`SELECT 1 FROM pengeluaran WHERE kategori_id = ? LIMIT 1`, [id]);
        if (usedRows.length > 0) {
            await pool.query(`UPDATE kategori_pengeluaran SET aktif = false, updated_at = NOW() WHERE id = ?`, [id]);
            return res.json({ success: true, message: 'Kategori dinonaktifkan karena sudah digunakan' });
        }
        const [delResult] = await pool.query(`DELETE FROM kategori_pengeluaran WHERE id = ?`, [id]);
        if (delResult.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
        }
        return res.json({ success: true, message: 'Kategori dihapus' });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Gagal menghapus kategori' });
    }
});

export default router;