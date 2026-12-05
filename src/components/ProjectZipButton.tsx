import React, { useState } from 'react';
import { CheckCircle2, Download, Loader2 } from 'lucide-react';

interface ProjectZipButtonProps {
  compact?: boolean;
  className?: string;
}

export const ProjectZipButton: React.FC<ProjectZipButtonProps> = ({ compact = false, className = '' }) => {
  const [downloading, setDownloading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDownload = async () => {
    setError(null);
    setDownloading(true);
    setDone(false);
    try {
      const response = await fetch('/api/project/download-zip', {
        method: 'GET',
      });
      if (!response.ok) {
        const errPayload = await response.json().catch(() => null);
        throw new Error(errPayload?.error || 'ZIP ডাউনলোড ব্যর্থ হয়েছে।');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'resqgrid-full-project.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setDone(true);
      setTimeout(() => setDone(false), 3500);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className={`inline-flex flex-col items-start ${className}`}>
      <button
        type="button"
        onClick={handleDownload}
        disabled={downloading}
        title="সম্পূর্ণ ResQGrid প্রজেক্ট সোর্স কোড ১ ক্লিকে ZIP আকারে ডাউনলোড করুন"
        className={`inline-flex items-center gap-1.5 rounded-xl border border-[#12B8A6]/50 bg-[#12B8A6]/10 text-[#0e9485] dark:text-[#12B8A6] hover:bg-[#12B8A6]/20 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs font-semibold' : 'px-4 py-2 text-xs font-semibold'
        }`}
      >
        {downloading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : done ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
        <span>
          {downloading
            ? 'ZIP তৈরি হচ্ছে...'
            : done
              ? 'ZIP ডাউনলোড হয়েছে'
              : compact
                ? 'প্রজেক্ট ZIP'
                : '১-ক্লিকে প্রজেক্ট ZIP ডাউনলোড'}
        </span>
      </button>
      {error && <span className="mt-1 text-[11px] text-red-500">{error}</span>}
    </div>
  );
};
