import jwt from 'jsonwebtoken';
import crypto from 'crypto';

export function getAccessSecret() {
    const secret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_ACCESS_SECRET belum diisi di .env');
    return secret;
}

export function getRefreshSecret() {
    const secret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_REFRESH_SECRET belum diisi di .env');
    return secret;
}

export function createAccessToken(user) {
    return jwt.sign(
        {
            sub: user.id,
            id: user.id,
            username: user.username,
            peran: user.peran,
            type: 'access'
        },
        getAccessSecret(),
        { expiresIn: process.env.JWT_ACCESS_EXPIRES || '3650d' }
    );
}

export function createRefreshToken(user) {
    return jwt.sign(
        { sub: user.id, id: user.id, type: 'refresh' },
        getRefreshSecret(),
        { expiresIn: process.env.JWT_REFRESH_EXPIRES || '3650d' }
    );
}

export function hashToken(token) {
    return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function getTokenExpiry(token) {
    const decoded = jwt.decode(token);
    if (decoded && decoded.exp) {
        return new Date(decoded.exp * 1000);
    }
    return new Date(Date.now() + 3650 * 24 * 60 * 60 * 1000);
}
