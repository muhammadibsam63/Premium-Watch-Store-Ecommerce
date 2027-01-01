import { Router } from 'express';
import * as c from '../controllers/productController.js';

const r = Router();
r.get('/categories', c.listCategories);
r.get('/collections', c.listCollections);
r.get('/collections/:slug', c.getCollection);
r.get('/search', c.searchProducts);
export default r;
