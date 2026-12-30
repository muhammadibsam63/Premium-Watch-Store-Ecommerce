import { getSessionUser, publicUser } from '@/lib/auth';
export async function GET() { const u = await getSessionUser(); return Response.json({ user: publicUser(u) }); }
