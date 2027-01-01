import { Router } from 'express';
import { health } from '../controllers/productController.js';
import authRoutes from './auth.js';
import productRoutes from './products.js';
import catalogRoutes from './catalog.js';
import commerceRoutes from './commerce.js';
import adminRoutes from './admin.js';

const r = Router();
r.get('/health', health);
r.use('/auth', authRoutes);
r.use('/products', productRoutes);
r.use('/', catalogRoutes);
r.use('/', commerceRoutes);
r.use('/admin', adminRoutes);
export default r;
