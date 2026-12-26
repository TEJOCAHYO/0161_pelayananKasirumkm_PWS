import express from 'express';
import pool from '../../config/database.js';
import { autentikasi, hanyaPeran } from '../middleware/auth.middleware.js';

const router = express.Router();
router.use(autentikasi);

// GET /api/expenses?search=&tanggal=
router.get('/', async (req, res) => {
    const { search = '', tanggal } = req.query;
    const params = [`%${search}%`, `%${search}%`];
    let query = `
        SELECT e.*, k.nama_kategori, p.nama AS nama_pencatat
        FROM pengeluaran e
        LEFT JOIN kategori_pengeluaran k ON k.id = e.kategori_id
        LEFT JOIN pengguna p ON p.id = e.pengguna_id
        WHERE e.status = 'AKTIF' AND (e.keterangan LIKE ? OR COALESCE(k.nama_kategori, '') LIKE ?)
    `;
    if (tanggal) {
        params.push(tanggal);
        query += ` AND DATE(CONVERT_TZ(e.tanggal, '+00:00', '+07:00')) = ?`;
    }
    query += ` ORDER BY e.tanggal DESC`;

    try {
        const [rows] = await pool.query(query, params);
        return res.json({ success: true, data: rows });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Gagal memuat pengeluaran' });
    }
});

// POST /api/expenses
router.post('/', async (req, res) => {
    const { kategori_id, keterangan, jumlah, sumber_dana = 'KAS_TUNAI', pemasok = null, bukti_foto_path = null, tanggal } = req.body;
    if (!keterangan || Number(jumlah) <= 0 || isNaN(Number(jumlah))) {
        return res.status(400).json({ success: false, message: 'Keterangan wajib diisi dan nominal harus lebih dari 0' });
    }
    try {
        const [insertResult] = await pool.query(
            `INSERT INTO pengeluaran (kategori_id, pengguna_id, keterangan, jumlah, sumber_dana, pemasok, bukti_foto_path, tanggal, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, NOW()), 'AKTIF')`,
            [kategori_id || null, req.user.id, String(keterangan).trim(), Number(jumlah), sumber_dana, pemasok, bukti_foto_path, tanggal || null]
        );
        const [rows] = await pool.query(`SELECT * FROM pengeluaran WHERE id = ?`, [insertResult.insertId]);
        const created = rows[0];

        await pool.query(
            `INSERT INTO log_aktivitas (pengguna_id, entitas, entitas_id, aksi, aktivitas)
             VALUES (?, 'pengeluaran', ?, 'CREATE', ?)`,
            [req.user.id, created.id, `Mencatat pengeluaran Rp${jumlah}: ${keterangan}`]
        );
        return res.status(201).json({ success: true, message: 'Pengeluaran berhasil dicatat', data: created });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Gagal menyimpan pengeluaran' });
    }
});

// PUT /api/expenses/:id
router.put('/:id', hanyaPeran('PEMILIK'), async (req, res) => {
    const { kategori_id, keterangan, jumlah, sumber_dana, pemasok, bukti_foto_path } = req.body;
    try {
        const [updateResult] = await pool.query(
            `UPDATE pengeluaran
             SET kategori_id = COALESCE(?, kategori_id),
                 keterangan = COALESCE(?, keterangan),
                 jumlah = COALESCE(?, jumlah),
                 sumber_dana = COALESCE(?, sumber_dana),
                 pemasok = COALESCE(?, pemasok),
                 bukti_foto_path = COALESCE(?, bukti_foto_path),
                 updated_at = NOW()
             WHERE id = ?`,
            [kategori_id ?? null, keterangan ?? null, jumlah ?? null, sumber_dana ?? null, pemasok ?? null, bukti_foto_path ?? null, req.params.id]
        );
        if (updateResult.affectedRows === 0) return res.status(404).json({ success: false, message: 'Pengeluaran tidak ditemukan' });

        const [rows] = await pool.query(`SELECT * FROM pengeluaran WHERE id = ?`, [req.params.id]);
        await pool.query(
            `INSERT INTO log_aktivitas (pengguna_id, entitas, entitas_id, aksi, aktivitas)
             VALUES (?, 'pengeluaran', ?, 'UPDATE', ?)`,
            [req.user.id, req.params.id, `Mengubah pengeluaran ID ${req.params.id}`]
        );
        return res.json({ success: true, message: 'Pengeluaran diperbarui', data: rows[0] });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Gagal memperbarui pengeluaran' });
    }
});

// DELETE /api/expenses/:id - Soft delete
router.delete('/:id', hanyaPeran('PEMILIK'), async (req, res) => {
    const { alasan_batal = 'Dibatalkan oleh Pemilik' } = req.body || {};
    try {
        const [updateResult] = await pool.query(
            `UPDATE pengeluaran
             SET status = 'DIBATALKAN', alasan_batal = ?, dibatalkan_at = NOW(), updated_at = NOW()
             WHERE id = ?`,
            [alasan_batal, req.params.id]
        );
        if (updateResult.affectedRows === 0) return res.status(404).json({ success: false, message: 'Pengeluaran tidak ditemukan' });

        const [rows] = await pool.query(`SELECT * FROM pengeluaran WHERE id = ?`, [req.params.id]);
        await pool.query(
            `INSERT INTO log_aktivitas (pengguna_id, entitas, entitas_id, aksi, aktivitas)
             VALUES (?, 'pengeluaran', ?, 'CANCEL', ?)`,
            [req.user.id, req.params.id, `Membatalkan pengeluaran ID ${req.params.id}: ${alasan_batal}`]
        );
        return res.json({ success: true, message: 'Pengeluaran dibatalkan', data: rows[0] });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Gagal membatalkan pengeluaran' });
    }
});

export default router;