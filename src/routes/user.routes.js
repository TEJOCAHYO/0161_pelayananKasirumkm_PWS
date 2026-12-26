import express from 'express';
import bcrypt from 'bcryptjs';
import pool from '../../config/database.js';
import { autentikasi, hanyaPeran } from '../middleware/auth.middleware.js';

const router = express.Router();
router.use(autentikasi, hanyaPeran('PEMILIK'));

const formatUser = (row) => ({ ...row, aktif: Boolean(row.aktif) });
const SELECT_USER = 'SELECT id, nama, username, peran, aktif, created_at FROM pengguna';

async function cariUser(id) {
    const [rows] = await pool.query(`${SELECT_USER} WHERE id = ?`, [id]);
    return rows[0] ? formatUser(rows[0]) : null;
}

const tolak = (res, status, message) => res.status(status).json({ success: false, message });

function gagal(res, error, message) {
    if (error.code === 'ER_DUP_ENTRY') return tolak(res, 409, 'Username sudah digunakan');
    console.error(error);
    return tolak(res, 500, message);
}

// READ + SEARCH
router.get('/', async (req, res) => {
    const cari = `%${req.query.search || ''}%`;
    try {
        const [rows] = await pool.query(
            `${SELECT_USER} WHERE nama LIKE ? OR username LIKE ? ORDER BY created_at DESC`, [cari, cari]
        );
        return res.json({ success: true, message: 'Daftar pengguna berhasil diambil', data: rows.map(formatUser) });
    } catch (error) {
        return gagal(res, error, 'Gagal mengambil daftar pengguna');
    }
});

router.get('/:id', async (req, res) => {
    try {
        const user = await cariUser(req.params.id);
        return user ? res.json({ success: true, data: user }) : tolak(res, 404, 'Pengguna tidak ditemukan');
    } catch (error) {
        return gagal(res, error, 'Gagal mengambil pengguna');
    }
});

// CREATE: hanya akun kasir
router.post('/', async (req, res) => {
    const nama = String(req.body.nama || '').trim();
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    if (!nama || !username || password.length < 8) {
        return tolak(res, 400, 'Nama, username, dan password (min. 8 karakter) wajib diisi');
    }
    try {
        const hash = await bcrypt.hash(password, 12);
        const [result] = await pool.query(
            "INSERT INTO pengguna (nama, username, password_hash, peran, aktif) VALUES (?, ?, ?, 'KASIR', true)",
            [nama, username, hash]
        );
        return res.status(201).json({ success: true, message: 'Akun berhasil dibuat', data: await cariUser(result.insertId) });
    } catch (error) {
        return gagal(res, error, 'Gagal membuat akun');
    }
});

async function ubahUser(req, res, { nama, aktif, password }) {
    const { id } = req.params;

    if (aktif === false && String(id) === String(req.user.id)) {
        return tolak(res, 400, 'Tidak dapat menonaktifkan akun sendiri');
    }
    if (password && String(password).length < 8) {
        return tolak(res, 400, 'Password minimal 8 karakter');
    }

    try {
        if (!(await cariUser(id))) return tolak(res, 404, 'Pengguna tidak ditemukan');

        const updates = [];
        const params = [];
        if (nama) {
            updates.push('nama = ?');
            params.push(String(nama).trim());
        }
        if (typeof aktif === 'boolean') {
            updates.push('aktif = ?');
            params.push(aktif);
        }
        if (password) {
            updates.push('password_hash = ?');
            params.push(await bcrypt.hash(String(password), 12));
        }
        if (updates.length === 0) return tolak(res, 400, 'Tidak ada data yang diubah');

        await pool.query(
            `UPDATE pengguna SET ${updates.join(', ')}, updated_at = NOW() WHERE id = ?`,
            [...params, id]
        );
        return res.json({ success: true, message: 'Akun berhasil diperbarui', data: await cariUser(id) });
    } catch (error) {
        return gagal(res, error, 'Gagal memperbarui akun');
    }
}

// UPDATE
router.put('/:id', (req, res) => ubahUser(req, res, req.body));

router.patch('/:id/status', (req, res) => {
    const aktif = req.body.isActive ?? req.body.aktif ?? req.body.is_active;
    if (typeof aktif !== 'boolean') return tolak(res, 400, 'Status aktif wajib dikirim');
    return ubahUser(req, res, { aktif });
});

// DELETE: nonaktifkan akun
router.delete('/:id', (req, res) => ubahUser(req, res, { aktif: false }));

export default router;
