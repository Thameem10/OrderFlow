import { Request, Response } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

const storage = multer.memoryStorage();

export const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.mimetype)) {
      return cb(new Error('Invalid file type. Only JPG, PNG, and WEBP are allowed.'));
    }
    cb(null, true);
  },
});

export const uploadCompanyLogo = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const ext = req.file.mimetype.split('/')[1];
    const filename = `logo_${Date.now()}.${ext}`;
    
    // Create directory if it doesn't exist
    const uploadDir = path.join(process.cwd(), './uploads/company');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const filePath = path.join(uploadDir, filename);
    fs.writeFileSync(filePath, req.file.buffer);

    res.json({ path: `/uploads/company/${filename}` });
  } catch (error: any) {
    console.error('Company logo upload error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
};

export const uploadProductImage = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const uploadDir = path.join(process.cwd(), './uploads/product');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const sizes = {
      small: 150,
      medium: 300,
      large: 600,
      xl: 1024,
    };

    const baseName = `product_${uuidv4()}`;
    const resultPaths: Record<string, string> = {};

    // Generate different sizes
    const promises = Object.entries(sizes).map(async ([sizeType, dimension]) => {
      const filename = `${baseName}_${sizeType}.webp`;
      const filePath = path.join(uploadDir, filename);

      await sharp(req.file!.buffer)
        .resize(dimension, dimension, {
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 1 } // White background for contain
        })
        .webp({ quality: 80 })
        .toFile(filePath);

      resultPaths[sizeType] = `/uploads/product/${filename}`;
    });

    // Save original as well
    const originalFilename = `${baseName}_original.webp`;
    const originalPath = path.join(uploadDir, originalFilename);
    const originalPromise = sharp(req.file!.buffer)
      .webp({ quality: 90 })
      .toFile(originalPath)
      .then(() => {
        resultPaths['original'] = `/uploads/product/${originalFilename}`;
      });

    await Promise.all([...promises, originalPromise]);

    // Return the generated paths so the client can save them to the model
    res.json(resultPaths);
  } catch (error: any) {
    console.error('Product image upload error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
};
