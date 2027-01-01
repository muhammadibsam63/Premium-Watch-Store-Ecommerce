import { Router } from 'express';
import * as c from '../controllers/productController.js';

const r = Router();
r.get('/', c.listProducts);
r.get('/search', c.searchProducts);
r.get('/:slug', c.getProduct);
export default r;
