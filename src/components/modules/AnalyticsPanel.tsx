import React, { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { CATEGORY_BN, STATUS_BN, labelBn } from '../../lib/bnLabels';
import { ChartPanel } from '../ChartPanel';

interface AnalyticsSummary {
  disastersByCategory: Array<{ category: string; count: number; affected: number }>;
  incidentsByStatus: Array<{ status: string; count: number }>;
  shelterUtilization: Array<{ name: string; total_capacity: number; current_occupancy: number; status: string }>;
  inventoryByCategory: Array<{ category: string; available: number; threshold: number }>;
  volunteerStats: Array<{ availability_status: string; count: number }>;
}

export const AnalyticsPanel: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<AnalyticsSummary>('/api/analytics/summary')
      .then(setData)
      .catch((err) => setError((err as Error).message));
  }, []);

  const exportCsv = () => {
    if (!data) return;
    const lines = [
      ['বিভাগ', 'তথ্যের নাম', 'মূল পরিমাপ', 'দ্বিতীয় পরিমাপ'].join(','),
      ...data.disastersByCategory.map((d) => ['দুর্যোগের ধরন', `"${labelBn(CATEGORY_BN, d.category)}"`, d.count, d.affected].join(',')),
      ...data.incidentsByStatus.map((i) => ['ঘটনার অবস্থা', `"${labelBn(STATUS_BN, i.status)}"`, i.count, ''].join(',')),
      ...data.shelterUtilization.map((s) => ['আশ্রয়কেন্দ্র', `"${s.name}"`, s.current_occupancy, s.total_capacity].join(',')),
      ...data.inventoryByCategory.map((r) => ['ত্রাণ মজুদ', `"${labelBn(CATEGORY_BN, r.category)}"`, r.available, r.threshold].join(',')),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resqgrid-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (error) {
    return (
      <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-500">
        {error}
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-sm text-slate-400">পরিসংখ্যান ও বিশ্লেষণ লোড হচ্ছে...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold">বিশ্লেষণ ও অপারেশনাল প্রতিবেদন</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            দুর্যোগ, ঘটনা, আশ্রয়কেন্দ্র ব্যবহার এবং ত্রাণ মজুদের সরাসরি ডাটাবেস বিশ্লেষণ।
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#172338] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            CSV ডাউনলোড
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#172338] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            PDF প্রিন্ট
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
          <h3 className="text-sm font-semibold mb-4">দুর্যোগের ধরন অনুযায়ী ঘটনা ও ক্ষতিগ্রস্ত জনসংখ্যা</h3>
          <ChartPanel
            type="bar"
            isDark={isDark}
            labels={data.disastersByCategory.map((d) => labelBn(CATEGORY_BN, d.category))}
            datasets={[
              {
                label: 'দুর্যোগ সংখ্যা',
                data: data.disastersByCategory.map((d) => d.count),
                backgroundColor: '#38BDF8',
              },
              {
                label: 'ক্ষতিগ্রস্ত (×১,০০০)',
                data: data.disastersByCategory.map((d) => Math.round(d.affected / 1000)),
                backgroundColor: '#12B8A6',
              },
            ]}
          />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
          <h3 className="text-sm font-semibold mb-4">ঘটনা নিষ্পত্তির ধাপ অনুযায়ী বণ্টন</h3>
          <ChartPanel
            type="doughnut"
            isDark={isDark}
            labels={data.incidentsByStatus.map((i) => labelBn(STATUS_BN, i.status))}
            datasets={[
              {
                label: 'ঘটনা',
                data: data.incidentsByStatus.map((i) => i.count),
                backgroundColor: ['#F59E0B', '#38BDF8', '#12B8A6', '#22C55E', '#EF4444', '#64748B'],
              },
            ]}
          />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
          <h3 className="text-sm font-semibold mb-4">আশ্রয়কেন্দ্রের মোট আসন বনাম বর্তমান অবস্থানকারী</h3>
          <ChartPanel
            type="line"
            isDark={isDark}
            labels={data.shelterUtilization.map((s) => s.name.replace(' (Demo)', ''))}
            datasets={[
              {
                label: 'মোট ধারণক্ষমতা',
                data: data.shelterUtilization.map((s) => s.total_capacity),
                borderColor: '#38BDF8',
                backgroundColor: 'rgba(56, 189, 248, 0.15)',
                fill: true,
                tension: 0.3,
              },
              {
                label: 'বর্তমান অবস্থানকারী',
                data: data.shelterUtilization.map((s) => s.current_occupancy),
                borderColor: '#12B8A6',
                backgroundColor: 'rgba(18, 184, 166, 0.25)',
                fill: true,
                tension: 0.3,
              },
            ]}
          />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
          <h3 className="text-sm font-semibold mb-4">ত্রাণ মজুদ বনাম ন্যূনতম নিরাপত্তা সীমা</h3>
          <ChartPanel
            type="bar"
            isDark={isDark}
            labels={data.inventoryByCategory.map((i) => labelBn(CATEGORY_BN, i.category))}
            datasets={[
              {
                label: 'প্রাপ্য মজুদ',
                data: data.inventoryByCategory.map((i) => i.available),
                backgroundColor: '#22C55E',
              },
              {
                label: 'নিরাপত্তা সীমা',
                data: data.inventoryByCategory.map((i) => i.threshold),
                backgroundColor: '#F59E0B',
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
};
