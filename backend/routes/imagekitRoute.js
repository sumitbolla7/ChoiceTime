import express from 'express';
import ImageKit from 'imagekit';
import { v2 as cloudinary } from 'cloudinary';
import { randomUUID } from 'node:crypto';
import { protect } from '../middleware/authMiddleware.js';
import { adminOnly } from '../middleware/adminMiddleware.js';

const router = express.Router();

router.get('/auth', (req, res) => {
  const { IMAGEKIT_PUBLIC_KEY: publicKey, IMAGEKIT_PRIVATE_KEY: privateKey, IMAGEKIT_URL_ENDPOINT: urlEndpoint } = process.env;
  if (!publicKey || !privateKey || !urlEndpoint) {
    return res.status(503).json({ message: 'Media upload credentials are missing.' });
  }
  const imagekit = new ImageKit({
    publicKey,
    privateKey,
    urlEndpoint,
  });
  res.set('Cache-Control', 'no-store');
  return res.json({ publicKey, ...imagekit.getAuthenticationParameters() });
});

router.get('/product-image-auth', protect, adminOnly, (req, res) => {
  const { CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: secret } = process.env;
  if (apiKey || secret) {
    if (!apiKey || !secret) return res.status(503).json({ message: 'Incomplete Cloudinary configuration.' });
    const params = {
      timestamp: Math.floor(Date.now() / 1000),
      public_id: 'choicetime/products/' + randomUUID(),
      overwrite: 'false',
    };
    res.set('Cache-Control', 'no-store');
    return res.json({
      provider: 'cloudinary',
      cloudName: 'ekj3ck7y',
      fields: { ...params, api_key: apiKey, signature: cloudinary.utils.api_sign_request(params, secret) },
    });
  }
  const publicKey = process.env.PRODUCT_IMAGEKIT_PUBLIC_KEY;
  const privateKey = process.env.PRODUCT_IMAGEKIT_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    return res.status(503).json({ message: 'Product image upload credentials are missing.' });
  }
  const imagekit = new ImageKit({
    publicKey,
    privateKey,
    urlEndpoint: 'https://ik.imagekit.io/sumitb9767',
  });
  res.set('Cache-Control', 'no-store');
  return res.json({ publicKey, ...imagekit.getAuthenticationParameters() });
});

export default router;
