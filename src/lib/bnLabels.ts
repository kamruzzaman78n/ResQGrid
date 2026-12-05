export const CATEGORY_BN: Record<string, string> = {
  All: 'সব দুর্যোগ',
  Flood: 'বন্যা',
  Cyclone: 'ঘূর্ণিঝড়',
  Earthquake: 'ভূমিকম্প',
  Landslide: 'ভূমিধস',
  Fire: 'অগ্নিকাণ্ড',
  Storm: 'কালবৈশাখী / ঝড়',
  Other: 'অন্যান্য',
  Food: 'খাদ্য সহায়তা',
  Water: 'বিশুদ্ধ পানি',
  Medicine: 'চিকিৎসা ও ওষুধ',
  Shelter: 'আশ্রয় সামগ্রী',
};

export const SEVERITY_BN: Record<string, string> = {
  Low: 'নিম্ন ঝুঁকি',
  Moderate: 'মাঝারি ঝুঁকি',
  High: 'উচ্চ ঝুঁকি',
  Critical: 'অতি জরুরি',
  Medium: 'মাঝারি',
};

export const STATUS_BN: Record<string, string> = {
  Pending: 'অপেক্ষমাণ',
  'Under Review': 'পর্যালোচনাধীন',
  Verified: 'যাচাইকৃত',
  Assigned: 'দায়িত্বপ্রাপ্ত',
  'In Progress': 'চলমান',
  Resolved: 'সমাধানকৃত',
  Rejected: 'বাতিল',
  Monitoring: 'পর্যবেক্ষণাধীন',
  Active: 'সক্রিয়',
  Contained: 'নিয়ন্ত্রিত',
  Open: 'খোলা',
  'Near Capacity': 'প্রায় পূর্ণ',
  Full: 'পূর্ণ',
  Closed: 'বন্ধ',
  Standby: 'প্রস্তুত',
  Available: 'প্রস্তুত আছেন',
  Deployed: 'মাঠে নিয়োজিত',
  Unavailable: 'অনুপলব্ধ',
  Accepted: 'গৃহীত',
  Declined: 'প্রত্যাখ্যাত',
  Completed: 'সম্পন্ন',
  Scheduled: 'নির্ধারিত',
  'In Transit': 'পথে রয়েছে',
  Delivered: 'বিতরণ সম্পন্ন',
  Approved: 'অনুমোদিত',
  Standard: 'সাধারণ',
  Elevated: 'সতর্ক',
  Urgent: 'জরুরি',
  Critical: 'অতি জরুরি',
  verified: 'যাচাইকৃত',
  pending: 'অপেক্ষমাণ',
  rejected: 'বাতিল',
};

export const ROLE_BN: Record<string, string> = {
  super_admin: 'সুপার অ্যাডমিন',
  disaster_authority: 'দুর্যোগ কর্তৃপক্ষ',
  volunteer: 'স্বেচ্ছাসেবক',
  relief_organization: 'ত্রাণ সংস্থা',
  general_user: 'সাধারণ নাগরিক',
};

export function labelBn(map: Record<string, string>, value: string | null | undefined): string {
  if (!value) return '';
  return map[value] || value;
}

export function formatBnNumber(n: number | null | undefined): string {
  if (typeof n !== 'number' || Number.isNaN(n)) return '—';
  return n.toLocaleString('bn-BD');
}
