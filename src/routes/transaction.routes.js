import express from 'express';
import pool from '../../config/database.js';
import { autentikasi, hanyaPeran } from '../middleware/auth.middleware.js';

const router = express.Router();
router.use(autentikasi);

// GET /api/transactions?search=&tanggal=&status=&metode_pembayaran=
router.get('/', async (req, res) => {
    const { search = '', tanggal, status, metode_pembayaran } = req.query;
    const params = [`%${search}%`];
    let query = `
        SELECT t.*, p.nama AS nama_kasir
        FROM sales_transactions t
        LEFT JOIN pengguna p ON p.id = t.pengguna_id
        WHERE t.kode_transaksi LIKE ?
    `;
    if (tanggal) {
        params.push(tanggal);
        query += ` AND DATE(CONVERT_TZ(t.tanggal, '+00:00', '+07:00')) = ?`;
    }
    if (status) {
        params.push(status);
        query += ` AND t.status = ?`;
    }
    if (metode_pembayaran) {
        params.push(metode_pembayaran);
        query += ` AND t.metode_pembayaran = ?`;
    }
    query += ` ORDER BY t.tanggal DESC`;

    try {
        const [rows] = await pool.query(query, params);
        return res.json({ success: true, message: 'Daftar transaksi', data: rows });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Gagal memuat transaksi' });
    }
});

// GET /api/transactions/:id (beserta item detail)
router.get('/:id', async (req, res) => {
    try {
        const [headerRows] = await pool.query(
            `SELECT t.*, p.nama AS nama_kasir FROM sales_transactions t
             LEFT JOIN pengguna p ON p.id = t.pengguna_id WHERE t.id = ?`,
            [req.params.id]
        );
        if (headerRows.length === 0) {
            return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
        }
        const [itemRows] = await pool.query(
            `SELECT * FROM detail_transaksi WHERE transaksi_id = ? ORDER BY id ASC`,
            [req.params.id]
        );
        return res.json({
            success: true,
            data: { ...headerRows[0], items: itemRows }
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Gagal memuat detail transaksi' });
    }
});

// POST /api/transactions - Buat transaksi baru
router.post('/', async (req, res) => {
    const { items, jenis_layanan = 'DINE_IN', metode_pembayaran = 'TUNAI', diskon = 0, jumlah_bayar = 0 } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, message: 'Transaksi minimal memiliki 1 item menu' });
    }

    let conn;
    try {
        conn = await pool.getConnection();
        await conn.beginTransaction();

        // Cek apakah kas hari ini sudah ditutup
        const [closedRows] = await conn.query(
            `SELECT 1 FROM tutup_kas WHERE tanggal = CURDATE() AND status = 'DITUTUP'`
        );
        if (closedRows.length > 0) {
            await conn.rollback();
            return res.status(400).json({ success: false, message: 'Kas hari ini sudah ditutup. Buka kembali kas terlebih dahulu.' });
        }

        let subtotalAll = 0;
        const preparedItems = [];

        for (const item of items) {
            const qty = Number(item.jumlah);
            if (!item.menu_id || qty < 1) {
                await conn.rollback();
                return res.status(400).json({ success: false, message: 'Jumlah item minimal 1' });
            }
            const [menuRows] = await conn.query(
                `SELECT id, nama_menu, harga, tersedia, aktif FROM menu WHERE id = ?`,
                [item.menu_id]
            );
            if (menuRows.length === 0 || !menuRows[0].aktif || !menuRows[0].tersedia) {
                await conn.rollback();
                return res.status(400).json({ success: false, message: `Menu ID ${item.menu_id} tidak tersedia` });
            }
            const m = menuRows[0];
            const itemSubtotal = Number(m.harga) * qty;
            subtotalAll += itemSubtotal;
            preparedItems.push({
                menu_id: m.id,
                nama_menu: m.nama_menu,
                harga: Number(m.harga),
                jumlah: qty,
                subtotal: itemSubtotal,
                catatan: item.catatan || null
            });
        }

        const discountVal = Math.max(0, Number(diskon) || 0);
        const total = Math.max(0, subtotalAll - discountVal);
        const bayar = metode_pembayaran === 'TUNAI' ? Number(jumlah_bayar) : total;

        if (metode_pembayaran === 'TUNAI' && bayar < total) {
            await conn.rollback();
            return res.status(400).json({ success: false, message: 'Uang diterima kurang dari total transaksi' });
        }

        const kembalian = Math.max(0, bayar - total);
        const kodeTransaksi = `TRX-${Date.now()}`;

        const [trxInsert] = await conn.query(
            `INSERT INTO sales_transactions
                (kode_transaksi, pengguna_id, jenis_layanan, metode_pembayaran, subtotal, diskon, total, jumlah_bayar, kembalian, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SELESAI')`,
            [kodeTransaksi, req.user.id, jenis_layanan, metode_pembayaran, subtotalAll, discountVal, total, bayar, kembalian]
        );

        const [trxRows] = await conn.query(
            `SELECT * FROM sales_transactions WHERE id = ?`,
            [trxInsert.insertId]
        );
        const trx = trxRows[0];

        for (const pi of preparedItems) {
            await conn.query(
                `INSERT INTO detail_transaksi (transaksi_id, menu_id, nama_menu, harga, jumlah, subtotal, catatan)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [trx.id, pi.menu_id, pi.nama_menu, pi.harga, pi.jumlah, pi.subtotal, pi.catatan]
            );
        }

        await conn.query(
            `INSERT INTO log_aktivitas (pengguna_id, entitas, entitas_id, aksi, aktivitas)
             VALUES (?, 'sales_transactions', ?, 'CREATE', ?)`,
            [req.user.id, trx.id, `Membuat transaksi ${kodeTransaksi} sebesar Rp${total}`]
        );

        await conn.commit();
        return res.status(201).json({
            success: true,
            message: 'Transaksi berhasil dicatat',
            data: { ...trx, items: preparedItems }
        });
    } catch (error) {
        if (conn) await conn.rollback().catch(() => {});
        console.error(error);
        return res.status(500).json({ success: false, message: 'Gagal menyimpan transaksi' });
    } finally {
        if (conn) conn.release();
    }
});

// DELETE /api/transactions/:id - Pembatalan/soft delete transaksi (Khusus Pemilik)
router.delete('/:id', hanyaPeran('PEMILIK'), async (req, res) => {
    const { id } = req.params;
    const { alasan_batal } = req.body || {};
    if (!alasan_batal || !String(alasan_batal).trim()) {
        return res.status(400).json({ success: false, message: 'Alasan pembatalan transaksi wajib diisi' });
    }
    try {
        const [updateResult] = await pool.query(
            `UPDATE sales_transactions
             SET status = 'DIBATALKAN',
                 alasan_batal = ?,
                 dibatalkan_oleh = ?,
                 dibatalkan_at = NOW(),
                 updated_at = NOW()
             WHERE id = ? AND status != 'DIBATALKAN'`,
            [String(alasan_batal).trim(), req.user.id, id]
        );
        if (updateResult.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan atau sudah dibatalkan' });
        }
        const [rows] = await pool.query(`SELECT * FROM sales_transactions WHERE id = ?`, [id]);
        const updatedTrx = rows[0];

        await pool.query(
            `INSERT INTO log_aktivitas (pengguna_id, entitas, entitas_id, aksi, aktivitas)
             VALUES (?, 'sales_transactions', ?, 'CANCEL', ?)`,
            [req.user.id, id, `Membatalkan transaksi ${updatedTrx.kode_transaksi}: ${alasan_batal}`]
        );
        return res.json({ success: true, message: 'Transaksi berhasil dibatalkan', data: updatedTrx });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Gagal membatalkan transaksi' });
    }
});

export default router;