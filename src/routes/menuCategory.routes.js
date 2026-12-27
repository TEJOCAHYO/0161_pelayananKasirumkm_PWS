import express from 'express';
import * as kategori from '../controllers/kategoriMenuController.js';
import { autentikasi, hanyaPeran } from '../middleware/auth.middleware.js';

const router = express.Router();
router.use(autentikasi);

router.get('/', kategori.daftar);
router.get('/:id', kategori.detail);
router.post('/', hanyaPeran('PEMILIK', 'KASIR'), kategori.tambah);
router.put('/:id', hanyaPeran('PEMILIK'), kategori.ubah);
router.delete('/:id', hanyaPeran('PEMILIK'), kategori.hapus);

export default router;
