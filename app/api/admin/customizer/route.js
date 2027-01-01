// MOVED: all backend logic now lives in backend/ (Express API: https://aureve-api.vercel.app).
// This stub remains only because the GitHub connector cannot delete files in bulk.
export async function GET(){return Response.json({error:'Moved to Express backend',api:'https://aureve-api.vercel.app'},{status:410});}
export const POST=GET,PUT=GET,PATCH=GET,DELETE=GET;
