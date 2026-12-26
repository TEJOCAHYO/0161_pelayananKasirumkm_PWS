import jwt from 'jsonwebtoken';
import pool from '../../config/database.js';
import { getAccessSecret } from '../utils/token.js';

export async function autentikasi(req, res, next) {
    const authorization = req.headers.authorization;

    if (!authorization || !authorization.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'Access token tidak ditemukan'
        });
    }

    let decoded;
    try {
        decoded = jwt.verify(authorization.split(' ')[1], getAccessSecret());
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: 'Access token tidak valid atau sudah kedaluwarsa'
        });
    }

    try {
        const result = await pool.query(
            'SELECT id, username, peran, aktif FROM pengguna WHERE id = $1 LIMIT 1',
            [decoded.sub]
        );

        const user = result.rows[0];
        if (!user || !user.aktif) {
            return res.status(403).json({
                success: false,
                message: 'Akun tidak ditemukan atau dinonaktifkan'
            });
        }

        req.user = {
            id: user.id,
            username: user.username,
            peran: user.peran
        };
        next();
    } catch (error) {
        console.error('Auth error:', error);
        return res.status(500).json({
            success: false,
            message: 'Gagal memeriksa akun'
        });
    }
}

export function hanyaPeran(...peranDiizinkan) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: 'Pengguna belum terautentikasi'
            });
        }

        if (!peranDiizinkan.includes(req.user.peran)) {
            return res.status(403).json({
                success: false,
                message: 'Kamu tidak memiliki izin untuk mengakses fitur ini'
            });
        }

        next();
    };
}
