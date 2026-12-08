import { redirect } from 'next/navigation';
import { latestWeek } from '@/lib/hot-week';

// /hot/week → the newest finished week. Dynamic so the redirect moves on
// Monday without a deploy; it reads nothing.
export const dynamic = 'force-dynamic';

export default function LatestWeek() {
  redirect(`/hot/week/${latestWeek()}`);
}
