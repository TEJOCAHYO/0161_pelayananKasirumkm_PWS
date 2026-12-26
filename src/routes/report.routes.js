import express from 'express';
import pool from '../../config/database.js';
import { autentikasi, hanyaPeran } from '../middleware/auth.middleware.js';

const router = express.Router();
router.use(autentikasi, hanyaPeran('PEMILIK'));

router.get('/summary', async (req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    const from = req.query.from || today;
    const to = req.query.to || today;

    try {
        const salesRes = await pool.query(
            `SELECT COUNT(*)::bigint AS jumlah_transaksi, COALESCE(SUM(total), 0) AS total_penjualan
             FROM sales_transactions
             WHERE status = 'SELESAI'
               AND (tanggal AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date AND $2::date`,
            [from, to]
        );

        const expRes = await pool.query(
            `SELECT COALESCE(SUM(jumlah), 0) AS total_pengeluaran
             FROM pengeluaran
             WHERE status = 'AKTIF'
               AND (tanggal AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date AND $2::date`,
            [from, to]
        );

        const topMenuRes = await pool.query(
            `SELECT dt.nama_menu, SUM(dt.jumlah)::bigint AS total_terjual, SUM(dt.subtotal) AS total_pendapatan
             FROM detail_transaksi dt
             JOIN sales_transactions st ON st.id = dt.transaksi_id
             WHERE st.status = 'SELESAI'
               AND (st.tanggal AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date AND $2::date
             GROUP BY dt.nama_menu
             ORDER BY total_terjual DESC
             LIMIT 10`,
            [from, to]
        );

        const totalPenjualan = Number(salesRes.rows[0].total_penjualan);
        const totalPengeluaran = Number(expRes.rows[0].total_pengeluaran);

        return res.json({
            success: true,
            data: {
                from,
                to,
                jumlah_transaksi: Number(salesRes.rows[0].jumlah_transaksi),
                total_penjualan: totalPenjualan,
                total_pengeluaran: totalPengeluaran,
                laba_rugi: totalPenjualan - totalPengeluaran,
                menu_terlaris: topMenuRes.rows
            }
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Gagal memuat laporan keuangan' });
    }
});

export default router;
