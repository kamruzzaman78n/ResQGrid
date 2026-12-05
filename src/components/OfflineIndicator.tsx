import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-950/95 px-4 py-2.5 text-xs font-medium text-amber-100 shadow-lg"
    >
      <WifiOff className="h-4 w-4 text-[#F59E0B] shrink-0" />
      <span>
        অফলাইন মোড — অ্যাপটির মূল অংশ সংরক্ষিত আছে। লাইভ ম্যাপ, এআই বিশ্লেষণ ও সতর্কবার্তা পেতে ইন্টারনেট সংযোগ প্রয়োজন।
      </span>
    </div>
  );
};
