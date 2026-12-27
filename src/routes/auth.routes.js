import express from 'express';
import * as auth from '../controllers/authController.js';
import { autentikasi } from '../middleware/auth.middleware.js';

const router = express.Router();

router.post('/register', auth.register);
router.post('/login', auth.login);
router.post('/refresh', auth.refresh);
router.post('/logout', auth.logout);
router.get('/profile', autentikasi, auth.profile);

export default router;
