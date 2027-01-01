'use client';
import { useAdminPage, useAdminData, fetchAllRows, AdminLoading, AdminError } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import ReviewsClient from '@/components/admin/ReviewsClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('reviews');
  const { data, loading: dataLoading, error } = useAdminData(async () => {
    const reviews = await fetchAllRows('/api/admin/testimonials');
    reviews.sort((a, b) => String(a.status).localeCompare(String(b.status))
      || new Date(b.createdAt) - new Date(a.createdAt));
    // No GET /api/admin/questions in the Express backend yet (PATCH/DELETE
    // only) — questions load empty until that endpoint lands.
    return { reviews: reviews.slice(0, 200), questions: [] };
  }, [], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="reviews" role={user.role} />;
  if (error) return <AdminError error={error} />;
  return <ReviewsClient reviews={data.reviews} questions={data.questions} />;
}
