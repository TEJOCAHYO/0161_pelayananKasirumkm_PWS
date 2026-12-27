import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import Pengguna from '../models/Pengguna.js';
import RefreshToken from '../models/RefreshToken.js';
import { hashToken } from '../utils/token.js';

const kirim = (res, status, message, data) =>
    res.status(status).json({ success: status < 400, message, data });

const profilDari = (u) => ({ id: u.id, nama: u.nama, username: u.username, peran: u.peran, aktif: u.aktif });

async function buatToken(user) {
    const accessToken = jwt.sign(
        { sub: user.id, username: user.username, peran: user.peran },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: process.env.JWT_ACCESS_EXPIRES || '15m' }
    );
    const refreshToken = jwt.sign(
        { sub: user.id },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: process.env.JWT_REFRESH_EXPIRES || '7d', jwtid: crypto.randomUUID() }
    );
    await RefreshToken.create({
        pengguna_id: user.id,
        token_hash: hashToken(refreshToken),
        expires_at: new Date(jwt.decode(refreshToken).exp * 1000)
    });
    return { accessToken, refreshToken };
}

export async function register(req, res) {
    const { nama, username, password } = req.body || {};
    if (!nama || !username || !password || String(password).length < 8) {
        return kirim(res, 400, 'Nama, username, dan password (min. 8 karakter) wajib diisi');
    }
    try {
        // Pendaftaran umum selalu KASIR; akun PEMILIK tidak bisa dibuat dari sini
        const user = await Pengguna.create({
            nama: String(nama).trim(),
            username: String(username).trim(),
            password_hash: await bcrypt.hash(String(password), 12),
            peran: 'KASIR'
        });
        return kirim(res, 201, 'Registrasi berhasil', { user: profilDari(user), ...(await buatToken(user)) });
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') return kirim(res, 409, 'Username sudah digunakan');
        console.error(error);
        return kirim(res, 500, 'Gagal registrasi');
    }
}

export async function login(req, res) {
    const { username, password } = req.body || {};
    if (!username || !password) return kirim(res, 400, 'Username dan password wajib diisi');
    try {
        const user = await Pengguna.findOne({ where: { username: String(username).trim() } });
        if (!user || !(await bcrypt.compare(String(password), user.password_hash))) {
            return kirim(res, 401, 'Username atau password salah');
        }
        if (!user.aktif) return kirim(res, 403, 'Akun sedang dinonaktifkan');
        return kirim(res, 200, 'Login berhasil', { user: profilDari(user), ...(await buatToken(user)) });
    } catch (error) {
        console.error(error);
        return kirim(res, 500, 'Gagal login');
    }
}

export async function refresh(req, res) {
    const { refreshToken } = req.body || {};
    if (!refreshToken) return kirim(res, 400, 'Refresh token wajib dikirim');
    let decoded;
    try {
        decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch {
        return kirim(res, 401, 'Refresh token tidak valid');
    }
    try {
        // Token lama langsung dicabut, sehingga hanya bisa dipakai sekali
        const [jumlah] = await RefreshToken.update(
            { revoked_at: new Date() },
            { where: { token_hash: hashToken(refreshToken), revoked_at: null } }
        );
        const user = await Pengguna.findByPk(decoded.sub);
        if (!jumlah || !user || !user.aktif) return kirim(res, 401, 'Refresh token sudah tidak berlaku');
        return kirim(res, 200, 'Token diperbarui', await buatToken(user));
    } catch (error) {
        console.error(error);
        return kirim(res, 500, 'Gagal memperbarui token');
    }
}

export async function logout(req, res) {
    const { refreshToken } = req.body || {};
    if (!refreshToken) return kirim(res, 400, 'Refresh token wajib dikirim');
    try {
        await RefreshToken.update(
            { revoked_at: new Date() },
            { where: { token_hash: hashToken(refreshToken), revoked_at: null } }
        );
        return kirim(res, 200, 'Logout berhasil');
    } catch (error) {
        console.error(error);
        return kirim(res, 500, 'Gagal logout');
    }
}

export async function profile(req, res) {
    try {
        const user = await Pengguna.findByPk(req.user.id);
        if (!user) return kirim(res, 404, 'Pengguna tidak ditemukan');
        return kirim(res, 200, 'Profil pengguna', profilDari(user));
    } catch (error) {
        console.error(error);
        return kirim(res, 500, 'Gagal mengambil profil');
    }
}
