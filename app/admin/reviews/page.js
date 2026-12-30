import { adminPage, ser } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import ReviewsClient from '@/components/admin/ReviewsClient';
import { connectDB } from '@/lib/db';
import { Review, Question } from '@/lib/models';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('reviews');
  if (denied) return <DeniedPanel perm="reviews" role={user.role} />;
  await connectDB();
  const [reviews, questions] = await Promise.all([
    Review.find().sort({ status: 1, createdAt: -1 }).limit(200).lean(),
    Question.find().sort({ status: 1, createdAt: -1 }).limit(200).lean(),
  ]);
  return <ReviewsClient reviews={ser(reviews)} questions={ser(questions)} />;
}
