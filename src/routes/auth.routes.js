import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import pool from '../../config/database.js';
import {
    createAccessToken,
    createRefreshToken,
    getRefreshSecret,
    hashToken,
    getTokenExpiry
} from '../utils/token.js';
import { autentikasi } from '../middleware/auth.middleware.js';

const router = express.Router();

function formatUserPayload(user) {
    const isAktif = Boolean(user.aktif);
    return {
        id: user.id,
        nama: user.nama,
        name: user.nama,
        username: user.username,
        peran: user.peran,
        role: user.peran,
        aktif: isAktif,
        isActive: isAktif
    };
}

async function simpanRefreshToken(db, userId, token) {
    await db.query(
        'INSERT INTO refresh_tokens (pengguna_id, token_hash, expires_at) VALUES ($1, $2, $3)',
        [userId, hashToken(token), getTokenExpiry(token)]
    );
}

// REGISTER: hanya untuk membuat PEMILIK pertama
router.post('/register', async (req, res) => {
    const nama = String(req.body.nama || req.body.name || '').trim();
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    if (!nama || !username || !password) {
        return res.status(400).json({
            success: false,
            message: 'Nama, username, dan password wajib diisi'
        });
    }

    if (password.length < 6) {
        return res.status(400).json({
            success: false,
            message: 'Password minimal 6 karakter'
        });
    }

    try {
        const ownersResult = await pool.query(
            "SELECT id FROM pengguna WHERE peran = 'PEMILIK' LIMIT 1"
        );

        if (ownersResult.rows.length > 0) {
            return res.status(403).json({
                success: false,
                message: 'Akun pemilik sudah ada. Akun kasir dibuat oleh pemilik.'
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);
        const insertResult = await pool.query(
            `INSERT INTO pengguna (nama, username, password_hash, peran, aktif)
             VALUES ($1, $2, $3, 'PEMILIK', true)
             RETURNING id, nama, username, peran, aktif`,
            [nama, username, passwordHash]
        );

        const user = insertResult.rows[0];
        const accessToken = createAccessToken(user);
        const refreshToken = createRefreshToken(user);
        await simpanRefreshToken(pool, user.id, refreshToken);

        const payload = formatUserPayload(user);
        return res.status(201).json({
            success: true,
            message: 'Registrasi pemilik berhasil',
            data: { pengguna: payload, user: payload, accessToken, refreshToken }
        });
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'Username sudah digunakan'
            });
        }
        console.error('Register error:', error);
        return res.status(500).json({
            success: false,
            message: 'Terjadi kesalahan saat registrasi'
        });
    }
});

// LOGIN
router.post('/login', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({
            success: false,
            message: 'Username dan password wajib diisi'
        });
    }

    try {
        const result = await pool.query(
            `SELECT id, nama, username, password_hash, peran, aktif
             FROM pengguna WHERE username = $1 LIMIT 1`,
            [String(username).trim()]
        );

        const user = result.rows[0];
        const passwordValid = user
            ? await bcrypt.compare(String(password), user.password_hash)
            : false;

        if (!passwordValid) {
            return res.status(401).json({
                success: false,
                message: 'Username atau password salah'
            });
        }

        if (!user.aktif) {
            return res.status(403).json({
                success: false,
                message: 'Akun sedang dinonaktifkan'
            });
        }

        const accessToken = createAccessToken(user);
        const refreshToken = createRefreshToken(user);
        await simpanRefreshToken(pool, user.id, refreshToken);

        const payload = formatUserPayload(user);
        return res.status(200).json({
            success: true,
            message: 'Login berhasil',
            data: { pengguna: payload, user: payload, accessToken, refreshToken }
        });
    } catch (error) {
        console.error('Login error:', error);
        return res.status(500).json({
            success: false,
            message: 'Terjadi kesalahan saat login'
        });
    }
});

// REFRESH TOKEN
router.post('/refresh', async (req, res) => {
    const { refreshToken } = req.body;
    if (!refreshToken) {
        return res.status(400).json({
            success: false,
            message: 'Refresh token wajib dikirim'
        });
    }

    let decoded;
    try {
        decoded = jwt.verify(refreshToken, getRefreshSecret());
        if (decoded.type !== 'refresh' || !decoded.sub) {
            throw new Error('Jenis refresh token tidak valid');
        }
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: 'Refresh token tidak valid atau kedaluwarsa'
        });
    }

    let client;
    try {
        client = await pool.connect();
        await client.query('BEGIN');

        const result = await client.query(
            `SELECT p.id, p.nama, p.username, p.peran, p.aktif
             FROM refresh_tokens rt
             JOIN pengguna p ON p.id = rt.pengguna_id
             WHERE rt.token_hash = $1
               AND rt.pengguna_id = $2
               AND rt.revoked_at IS NULL
               AND rt.expires_at > NOW()
             FOR UPDATE`,
            [hashToken(refreshToken), decoded.sub]
        );

        if (result.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(401).json({
                success: false,
                message: 'Refresh token sudah digunakan atau dicabut'
            });
        }

        const user = result.rows[0];
        if (!user.aktif) {
            await client.query('ROLLBACK');
            return res.status(403).json({
                success: false,
                message: 'Akun sedang dinonaktifkan'
            });
        }

        const newAccessToken = createAccessToken(user);
        const newRefreshToken = createRefreshToken(user);
        await simpanRefreshToken(client, user.id, newRefreshToken);
        await client.query('COMMIT');

        return res.status(200).json({
            success: true,
            message: 'Token berhasil diperbarui',
            data: { accessToken: newAccessToken, refreshToken: newRefreshToken }
        });
    } catch (error) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error('Refresh error:', error);
        return res.status(500).json({
            success: false,
            message: 'Terjadi kesalahan saat memperbarui token'
        });
    } finally {
        if (client) client.release();
    }
});

// LOGOUT (token tidak dicabut)
router.post('/logout', (req, res) => {
    return res.status(200).json({ success: true, message: 'Logout berhasil' });
});

// PROFIL PENGGUNA
router.get('/profile', autentikasi, async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT id, nama, username, peran, aktif FROM pengguna WHERE id = $1',
            [req.user.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Pengguna tidak ditemukan'
            });
        }

        return res.status(200).json({
            success: true,
            data: formatUserPayload(result.rows[0])
        });
    } catch (error) {
        console.error('Profile error:', error);
        return res.status(500).json({
            success: false,
            message: 'Gagal mengambil profil pengguna'
        });
    }
});

export default router;