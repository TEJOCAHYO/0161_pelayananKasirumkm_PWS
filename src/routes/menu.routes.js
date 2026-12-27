import express from 'express';
import * as menu from '../controllers/menuController.js';
import { autentikasi, hanyaPeran } from '../middleware/auth.middleware.js';

const router = express.Router();
router.use(autentikasi);

router.get('/', menu.daftar);
router.get('/:id', menu.detail);
router.post('/', hanyaPeran('PEMILIK', 'KASIR'), menu.tambah);
router.put('/:id', hanyaPeran('PEMILIK', 'KASIR'), menu.ubah);
router.delete('/:id', hanyaPeran('PEMILIK', 'KASIR'), menu.hapus);

export default router;
