import express from 'express';
import pool from '../../config/database.js';
import { autentikasi, hanyaPeran } from '../middleware/auth.middleware.js';

const router = express.Router();
router.use(autentikasi);

// GET /api/cash-closings?tanggal=YYYY-MM-DD
router.get('/', async (req, res) => {
    const tanggal = req.query.tanggal || new Date().toISOString().slice(0, 10);
    try {
        const [existingRows] = await pool.query(
            `SELECT * FROM tutup_kas WHERE tanggal = ? LIMIT 1`,
            [tanggal]
        );

        const [salesRows] = await pool.query(
            `SELECT
                CAST(COUNT(*) AS UNSIGNED) AS jumlah_transaksi,
                COALESCE(SUM(total), 0) AS total_penjualan,
                COALESCE(SUM(CASE WHEN metode_pembayaran = 'TUNAI' THEN total ELSE 0 END), 0) AS penjualan_tunai,
                COALESCE(SUM(CASE WHEN metode_pembayaran = 'TRANSFER' THEN total ELSE 0 END), 0) AS penjualan_transfer,
                COALESCE(SUM(CASE WHEN metode_pembayaran = 'QRIS' THEN total ELSE 0 END), 0) AS penjualan_qris
             FROM sales_transactions
             WHERE status = 'SELESAI'
               AND DATE(CONVERT_TZ(tanggal, '+00:00', '+07:00')) = ?`,
            [tanggal]
        );

        const [expRows] = await pool.query(
            `SELECT
                COALESCE(SUM(jumlah), 0) AS total_pengeluaran,
                COALESCE(SUM(CASE WHEN sumber_dana = 'KAS_TUNAI' THEN jumlah ELSE 0 END), 0) AS pengeluaran_tunai
             FROM pengeluaran
             WHERE status = 'AKTIF'
               AND DATE(CONVERT_TZ(tanggal, '+00:00', '+07:00')) = ?`,
            [tanggal]
        );

        return res.json({
            success: true,
            data: {
                tanggal,
                tutup_kas: existingRows[0] || null,
                ringkasan: {
                    ...(salesRows[0] || {}),
                    ...(expRows[0] || {})
                }
            }
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Gagal memuat rekap harian' });
    }
});

// POST /api/cash-closings - Simpan tutup kas
router.post('/', async (req, res) => {
    const { tanggal, saldo_awal = 0, uang_fisik = 0, catatan = null } = req.body;
    const targetDate = tanggal || new Date().toISOString().slice(0, 10);
    try {
        const [salesRows] = await pool.query(
            `SELECT COALESCE(SUM(total), 0) AS total_penjualan,
                    COALESCE(SUM(CASE WHEN metode_pembayaran = 'TUNAI' THEN total ELSE 0 END), 0) AS penjualan_tunai
             FROM sales_transactions
             WHERE status = 'SELESAI'
               AND DATE(CONVERT_TZ(tanggal, '+00:00', '+07:00')) = ?`,
            [targetDate]
        );

        const [expRows] = await pool.query(
            `SELECT COALESCE(SUM(jumlah), 0) AS total_pengeluaran,
                    COALESCE(SUM(CASE WHEN sumber_dana = 'KAS_TUNAI' THEN jumlah ELSE 0 END), 0) AS pengeluaran_tunai
             FROM pengeluaran
             WHERE status = 'AKTIF'
               AND DATE(CONVERT_TZ(tanggal, '+00:00', '+07:00')) = ?`,
            [targetDate]
        );

        const totalPenjualan = Number(salesRows[0]?.total_penjualan ?? 0);
        const penjualanTunai = Number(salesRows[0]?.penjualan_tunai ?? 0);
        const totalPengeluaran = Number(expRows[0]?.total_pengeluaran ?? 0);
        const pengeluaranTunai = Number(expRows[0]?.pengeluaran_tunai ?? 0);

        const kasSeharusnya = Number(saldo_awal) + penjualanTunai - pengeluaranTunai;
        const selisih = Number(uang_fisik) - kasSeharusnya;

        await pool.query(
            `INSERT INTO tutup_kas
                (pengguna_id, tanggal, saldo_awal, total_penjualan, total_pengeluaran, saldo_akhir, uang_fisik, selisih, status, catatan)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DITUTUP', ?)
             ON DUPLICATE KEY UPDATE
                pengguna_id = VALUES(pengguna_id),
                saldo_awal = VALUES(saldo_awal),
                total_penjualan = VALUES(total_penjualan),
                total_pengeluaran = VALUES(total_pengeluaran),
                saldo_akhir = VALUES(saldo_akhir),
                uang_fisik = VALUES(uang_fisik),
                selisih = VALUES(selisih),
                status = 'DITUTUP',
                catatan = VALUES(catatan)`,
            [
                req.user.id,
                targetDate,
                Number(saldo_awal),
                totalPenjualan,
                totalPengeluaran,
                kasSeharusnya,
                Number(uang_fisik),
                selisih,
                catatan
            ]
        );

        const [savedRows] = await pool.query(
            `SELECT * FROM tutup_kas WHERE tanggal = ? LIMIT 1`,
            [targetDate]
        );
        const savedClosing = savedRows[0];

        await pool.query(
            `INSERT INTO log_aktivitas (pengguna_id, entitas, entitas_id, aksi, aktivitas)
             VALUES (?, 'tutup_kas', ?, 'CLOSE', ?)`,
            [req.user.id, savedClosing?.id ?? null, `Menutup kas tanggal ${targetDate}`]
        );

        return res.status(201).json({
            success: true,
            message: 'Tutup kas berhasil disimpan',
            data: savedClosing
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Gagal menyimpan tutup kas' });
    }
});

// POST /api/cash-closings/:id/reopen - Buka kembali kas (Khusus Pemilik)
router.post('/:id/reopen', hanyaPeran('PEMILIK'), async (req, res) => {
    const { alasan_buka_kembali } = req.body;
    if (!alasan_buka_kembali) {
        return res.status(400).json({ success: false, message: 'Alasan buka kembali kas wajib diisi' });
    }
    try {
        const [updateResult] = await pool.query(
            `UPDATE tutup_kas
             SET status = 'DIBUKA_KEMBALI',
                 dibuka_kembali_oleh = ?,
                 alasan_buka_kembali = ?,
                 dibuka_kembali_at = NOW()
             WHERE id = ?`,
            [req.user.id, alasan_buka_kembali, req.params.id]
        );

        if (updateResult.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Data tutup kas tidak ditemukan' });
        }

        const [rows] = await pool.query(
            `SELECT * FROM tutup_kas WHERE id = ? LIMIT 1`,
            [req.params.id]
        );

        return res.json({
            success: true,
            message: 'Kas berhasil dibuka kembali',
            data: rows[0]
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Gagal membuka kembali kas' });
    }
});

export default router;