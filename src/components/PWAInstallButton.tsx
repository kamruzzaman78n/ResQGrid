import React, { useState } from 'react';
import { Download, Share, PlusSquare, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg bg-[#12B8A6] px-4 py-2 text-xs font-semibold text-[#0B1120] transition-colors hover:bg-[#0ea594] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-3.5 w-3.5" />
        ResQGrid ইনস্টল করুন
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={
          variant === 'card'
            ? 'inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#172338] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1e2d47] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172338] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Smartphone className="h-3.5 w-3.5 text-[#12B8A6]" />
        {isIOS ? 'iOS-এ ইনস্টল' : 'অ্যাপ ইনস্টল'}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 text-slate-900 dark:text-[#F8FAFC] shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="pwa-guide-title" className="text-lg font-semibold">
                  {isIOS ? 'iPhone ও iPad-এ ResQGrid ইনস্টল করুন' : 'ResQGrid অ্যাপ ইনস্টল নির্দেশিকা'}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  স্বতন্ত্র প্রোগ্রেসিভ ওয়েব অ্যাপ (PWA) ইনস্টলেশন গাইড
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="নির্দেশিকা বন্ধ করুন"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-5 space-y-4 text-sm text-slate-700 dark:text-slate-300">
                <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#172338] p-3.5">
                  <Share className="h-5 w-5 text-[#38BDF8] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">১. Safari-র Share মেনু খুলুন</p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Safari ব্রাউজারের নিচে বা উপরের টুলবার থেকে Share আইকনে ট্যাপ করুন।
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#172338] p-3.5">
                  <PlusSquare className="h-5 w-5 text-[#12B8A6] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">২. Add to Home Screen নির্বাচন করুন</p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      নিচে স্ক্রল করে &ldquo;Add to Home Screen&rdquo; চাপুন এবং &ldquo;Add&rdquo; নিশ্চিত করুন।
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <p>
                  <strong>Windows / Edge / Chrome:</strong> ব্রাউজারের অ্যাড্রেস বারের ডানদিকের ইনস্টল আইকনে ক্লিক করুন অথবা মেনু থেকে <em>Install ResQGrid</em> নির্বাচন করুন।
                </p>
                <p>
                  <strong>Android Chrome:</strong> উপরের তিন-ডট (⋮) মেনুতে ট্যাপ করে <em>Install app</em> বা <em>Add to Home screen</em> নির্বাচন করুন।
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  নোট: এটি সরাসরি নিরাপদ HTTPS ওয়েব লিংক থেকেই ডিভাইসে ইনস্টল হয়। লাইভ ম্যাপ, এআই বিশ্লেষণ ও সতর্কবার্তা পেতে ইন্টারনেট সংযোগ প্রয়োজন।
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full rounded-xl bg-[#12B8A6] py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#0ea594] transition-colors cursor-pointer"
            >
              সম্পন্ন হয়েছে
            </button>
          </div>
        </div>
      )}
    </>
  );
};
