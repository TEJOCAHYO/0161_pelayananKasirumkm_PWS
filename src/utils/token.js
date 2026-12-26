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
