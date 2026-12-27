import apiDocs from './docs/openapi.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';

import pool from '../config/database.js';

import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import menuCategoryRoutes from './routes/menuCategory.routes.js';
import menuRoutes from './routes/menu.routes.js';
import transactionRoutes from './routes/transaction.routes.js';
import expenseCategoryRoutes from './routes/expenseCategory.routes.js';
import expenseRoutes from './routes/expense.routes.js';
import cashClosingRoutes from './routes/cashClosing.routes.js';
import reportRoutes from './routes/report.routes.js';

import {
    autentikasi,
    hanyaPeran
} from './middleware/auth.middleware.js';

dotenv.config();

const app = express();
app.use('/api-docs', apiDocs);

// ========================================
// MIDDLEWARE
// ========================================

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
    console.log(`[REQ] ${req.method} ${req.url}`);
    next();
});

// ========================================
// ENDPOINT UTAMA & HEALTH CHECK
// ========================================

app.get('/', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'API Pelayanan Kasir Warung berhasil berjalan',
        version: '1.0.0'
    });
});

app.get('/api/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Server berjalan dengan baik'
    });
});

app.get('/api/health/database', async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT DATABASE() AS database_name'
        );

        res.status(200).json({
            success: true,
            message: 'Koneksi MySQL/MariaDB berhasil',
            database: rows[0]?.database_name || process.env.DB_NAME
        });

    } catch (error) {
        console.error('Database Error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Koneksi MySQL/MariaDB gagal'
        });
    }
});

// ========================================
// ROUTES APLIKASI
// ========================================

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/menu-categories', menuCategoryRoutes);
app.use('/api/menus', menuRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/expense-categories', expenseCategoryRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/cash-closings', cashClosingRoutes);
app.use('/api/reports', reportRoutes);

// ========================================
// CONTOH PEMBATASAN AKSES PEMILIK & KASIR
// ========================================

app.get(
    '/api/pemilik/dashboard',
    autentikasi,
    hanyaPeran('PEMILIK'),
    (req, res) => {
        res.status(200).json({
            success: true,
            message: 'Akses dashboard pemilik berhasil',
            user: req.user
        });
    }
);

app.get(
    '/api/kasir/dashboard',
    autentikasi,
    hanyaPeran('PEMILIK', 'KASIR'),
    (req, res) => {
        res.status(200).json({
            success: true,
            message: 'Akses dashboard berhasil',
            user: req.user
        });
    }
);

// ========================================
// ENDPOINT TIDAK DITEMUKAN
// ========================================

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'Endpoint tidak ditemukan'
    });
});

// ========================================
// MENJALANKAN SERVER
// ========================================

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';

async function startServer() {
    try {
        await pool.query('SELECT 1');

        console.log('================================');
        console.log('Koneksi PostgreSQL/Supabase berhasil');
        console.log('Database:', process.env.DB_NAME || 'postgres');
        console.log('================================');

        app.listen(PORT, HOST, () => {
            console.log(`Server berjalan di http://localhost:${PORT}`);
            console.log(`Akses jaringan/emulator: http://0.0.0.0:${PORT}`);
            console.log('Status: ONLINE');
        });
    } catch (error) {
        console.error('Gagal menghubungkan database:', error.message);
        if (!process.env.VERCEL) {
            process.exit(1);
        }
    }
}

if (!process.env.VERCEL) {
    startServer();
}

export default app;
