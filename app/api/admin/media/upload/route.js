import { connectDB } from '@/lib/db';
import { Media } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, ser, handle, bad } from '../../_helpers';

export async function POST(req) {
  try {
    const actor = await requireAdmin('media'); await connectDB();
    const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
    if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
      throw bad('File upload is not configured: set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET. You can still add media by URL.', 501);
    }
    const form = await req.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') throw bad('Choose a file to upload');
    if (file.size > 10 * 1024 * 1024) throw bad('File is larger than 10 MB');
    const { v2: cloudinary } = await import('cloudinary');
    cloudinary.config({ cloud_name: CLOUDINARY_CLOUD_NAME, api_key: CLOUDINARY_API_KEY, api_secret: CLOUDINARY_API_SECRET });
    const buf = Buffer.from(await file.arrayBuffer());
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({ folder: 'aureve' }, (err, res) => (err ? reject(err) : resolve(res)));
      stream.end(buf);
    });
    const doc = await Media.create({ url: result.secure_url, publicId: result.public_id, source: 'cloudinary',
      width: result.width, height: result.height, alt: String(form.get('alt') || ''), uploadedBy: actor.email });
    await logActivity(actor, 'upload', 'Media', doc._id, result.public_id);
    return json({ media: ser(doc), message: 'Uploaded to Cloudinary' }, 201);
  } catch (e) { return handle(e); }
}
