import jwt from 'jsonwebtoken';
import Pengguna from '../models/Pengguna.js';

const tolak = (res, status, message) => res.status(status).json({ success: false, message });

export async function autentikasi(req, res, next) {
    const [jenis, token] = (req.headers.authorization || '').split(' ');
    if (jenis !== 'Bearer' || !token) return tolak(res, 401, 'Access token tidak ditemukan');

    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    } catch {
        return tolak(res, 401, 'Access token tidak valid atau sudah kedaluwarsa');
    }

    try {
        const user = await Pengguna.findByPk(decoded.sub);
        if (!user || !user.aktif) return tolak(res, 403, 'Akun tidak ditemukan atau dinonaktifkan');
        req.user = { id: user.id, username: user.username, peran: user.peran };
        next();
    } catch (error) {
        console.error(error);
        return tolak(res, 500, 'Gagal memeriksa akun');
    }
}

export const hanyaPeran = (...peran) => (req, res, next) =>
    peran.includes(req.user?.peran) ? next() : tolak(res, 403, 'Kamu tidak memiliki izin untuk mengakses fitur ini');
