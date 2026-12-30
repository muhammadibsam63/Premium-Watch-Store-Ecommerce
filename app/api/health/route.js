import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
export async function GET() {
  try {
    await connectDB();
    const products = await Product.countDocuments({ status: 'published' });
    return Response.json({ ok: true, brand: 'AUREVÉ', db: mongoose.connection.name, dbMode: process.env.MONGODB_URI ? 'atlas' : 'ephemeral-fallback', products, time: new Date().toISOString() });
  } catch (e) { return Response.json({ ok: false, error: 'database unavailable' }, { status: 503 }); }
}
