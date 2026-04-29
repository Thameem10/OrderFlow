import express from 'express';
import { upload, uploadCompanyLogo, uploadProductImage } from '../controllers/uploadController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.use(authMiddleware);

// We need to catch multer errors for file size/type separately if desired
router.post('/company', upload.single('image'), uploadCompanyLogo);
router.post('/product', upload.single('image'), uploadProductImage);

export default router;
