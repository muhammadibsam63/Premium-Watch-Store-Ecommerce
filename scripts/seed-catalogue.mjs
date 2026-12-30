// Manual catalogue seed — normally unnecessary: ensureSeed() runs the same
// idempotent, insert-only expansion automatically on first boot after deploy
// (production Atlas included), preserving existing/admin-edited records.
// Use this only to seed/inspect a database explicitly:
//   MONGODB_URI=... node scripts/seed-catalogue.mjs
import { connectDB } from '../lib/db.js';
import { Product, Category, Collection } from '../lib/models.js';

await connectDB(); // connects + ensureSeed() (original seed + expansion)
const [products, categories, collections] = await Promise.all([
  Product.countDocuments(), Category.countDocuments(), Collection.countDocuments(),
]);
console.log(`Catalogue seeded: ${products} products, ${categories} categories, ${collections} collections`);
process.exit(0);
