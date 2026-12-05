import React, { useState } from 'react';
import { BrainCircuit, CheckCircle2, Sparkles } from 'lucide-react';
import { apiRequest } from '../../lib/api';

interface AiResponseEnvelope {
  advisoryOnly: boolean;
  requiresHumanReview: boolean;
  model: string;
  generatedAt: string;
  result: Record<string, unknown>;
}

export const AIIntelligencePanel: React.FC<{ role: string }> = ({ role }) => {
  const [activeTask, setActiveTask] = useState<
    'first-aid' | 'classify' | 'summarize' | 'demand' | 'recommendations' | 'historical'
  >('first-aid');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<AiResponseEnvelope | null>(null);

  // Form fields
  const [firstAidQuestion, setFirstAidQuestion] = useState(
    'হাত কেটে প্রচুর রক্ত পড়ছে এবং হাসপাতালে যেতে দেরি হচ্ছে—তাৎক্ষণিক কী প্রাথমিক চিকিৎসা নেব?'
  );
  const [incTitle, setIncTitle] = useState('পূর্ব পাড়া আশ্রয়কেন্দ্রের বৈদ্যুতিক সাবস্টেশনে পানি প্রবেশ');
  const [incLoc, setIncLoc] = useState('হালিশহর ওয়ার্ড ৪, চট্টগ্রাম');
  const [incDesc, setIncDesc] = useState(
    'জোয়ারের পানি বেড়ে নিচতলার বৈদ্যুতিক সুইচগিয়ারে পৌঁছেছে; আগামী ৪ ঘণ্টার মধ্যে আশ্রয়কেন্দ্রের জন্য জরুরি ব্যাকআপ জেনারেটর প্রয়োজন।'
  );
  const [demandType, setDemandType] = useState('Flood');
  const [demandPop, setDemandPop] = useState(12000);
  const [demandAreas, setDemandAreas] = useState(3);
  const [focusQuestion, setFocusQuestion] = useState(
    'আগামী ৪৮ ঘণ্টায় উপকূলীয় ওয়ার্ডগুলোতে বিশুদ্ধ পানি ও জরুরি চিকিৎসা কিট পৌঁছানোর অগ্রাধিকার নির্ধারণ করুন।'
  );

  const canRunOpsAi = role === 'super_admin' || role === 'disaster_authority' || role === 'relief_organization';

  const runTask = async () => {
    setError(null);
    setLoading(true);
    try {
      let res: AiResponseEnvelope;
      if (activeTask === 'first-aid') {
        res = await apiRequest<AiResponseEnvelope>('/api/ai/first-aid-ask', {
          method: 'POST',
          body: JSON.stringify({ question: firstAidQuestion }),
        });
      } else if (activeTask === 'classify') {
        res = await apiRequest<AiResponseEnvelope>('/api/ai/classify-incident', {
          method: 'POST',
          body: JSON.stringify({ title: incTitle, description: incDesc, locationName: incLoc }),
        });
      } else if (activeTask === 'summarize') {
        res = await apiRequest<AiResponseEnvelope>('/api/ai/summarize-reports', {
          method: 'POST',
          body: JSON.stringify({}),
        });
      } else if (activeTask === 'demand') {
        res = await apiRequest<AiResponseEnvelope>('/api/ai/estimate-demand', {
          method: 'POST',
          body: JSON.stringify({
            disasterType: demandType,
            affectedPopulation: demandPop,
            affectedAreas: demandAreas,
            durationHours: 72,
          }),
        });
      } else if (activeTask === 'recommendations') {
        res = await apiRequest<AiResponseEnvelope>('/api/ai/recommendations', {
          method: 'POST',
          body: JSON.stringify({ focusQuestion }),
        });
      } else {
        res = await apiRequest<AiResponseEnvelope>('/api/ai/historical-analysis', {
          method: 'POST',
          body: JSON.stringify({}),
        });
      }
      setOutput(res);
    } catch (err) {
      setError((err as Error).message);
      setOutput(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-lg font-bold inline-flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-[#12B8A6]" />
            এআই বুদ্ধিমত্তা কেন্দ্র
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            সার্ভার-সাইড গুগল জেমিনি বিশ্লেষণ। প্রাপ্ত সকল ফলাফল কেবল পরামর্শমূলক—চূড়ান্ত সিদ্ধান্তের আগে অনুমোদিত মানবিক যাচাই আবশ্যক।
          </p>
        </div>
      </div>

      {/* Task Selector */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTask('first-aid')}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
            activeTask === 'first-aid'
              ? 'bg-[#12B8A6] text-[#0B1120] font-semibold'
              : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          তাৎক্ষণিক প্রাথমিক চিকিৎসা জিজ্ঞাসা
        </button>
        <button
          type="button"
          onClick={() => setActiveTask('classify')}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
            activeTask === 'classify'
              ? 'bg-[#12B8A6] text-[#0B1120] font-semibold'
              : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          ঘটনার শ্রেণিবিন্যাস
        </button>
        {canRunOpsAi && (
          <>
            <button
              type="button"
              onClick={() => setActiveTask('summarize')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                activeTask === 'summarize'
                  ? 'bg-[#12B8A6] text-[#0B1120] font-semibold'
                  : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              রিপোর্ট সারসংক্ষেপ
            </button>
            <button
              type="button"
              onClick={() => setActiveTask('demand')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                activeTask === 'demand'
                  ? 'bg-[#12B8A6] text-[#0B1120] font-semibold'
                  : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              ত্রাণ চাহিদা অনুমান
            </button>
            <button
              type="button"
              onClick={() => setActiveTask('recommendations')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                activeTask === 'recommendations'
                  ? 'bg-[#12B8A6] text-[#0B1120] font-semibold'
                  : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              কর্মপরিকল্পনা পরামর্শ
            </button>
          </>
        )}
        {(role === 'super_admin' || role === 'disaster_authority') && (
          <button
            type="button"
            onClick={() => setActiveTask('historical')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              activeTask === 'historical'
                ? 'bg-[#12B8A6] text-[#0B1120] font-semibold'
                : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            পূর্ববর্তী তথ্য বিশ্লেষণ
          </button>
        )}
      </div>

      {/* Inputs */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-4 space-y-3">
        {activeTask === 'first-aid' && (
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              দুর্যোগকালীন রোগ, প্রাথমিক চিকিৎসা বা জরুরি প্রশ্ন লিখুন
            </label>
            <textarea
              rows={2}
              value={firstAidQuestion}
              onChange={(e) => setFirstAidQuestion(e.target.value)}
              placeholder="যেমন: নদীতে ডুবে জ্ঞান হারালে কী করব? বা ডায়রিয়া ও জ্বরে কী খাওয়াবো?"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-sm"
            />
          </div>
        )}

        {activeTask === 'classify' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">ঘটনার শিরোনাম</label>
                <input
                  type="text"
                  value={incTitle}
                  onChange={(e) => setIncTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">এলাকা / অবস্থান</label>
                <input
                  type="text"
                  value={incLoc}
                  onChange={(e) => setIncLoc(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">বিস্তারিত বিবরণ</label>
              <textarea
                rows={2}
                value={incDesc}
                onChange={(e) => setIncDesc(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-sm"
              />
            </div>
          </>
        )}

        {activeTask === 'summarize' && (
          <p className="text-xs text-slate-600 dark:text-slate-300">
            সর্বশেষ ২০টি নথিভুক্ত ঘটনার রিপোর্ট বিশ্লেষণ করে একটি নির্বাহী সারসংক্ষেপ ও পরবর্তী করণীয় তালিকা তৈরি করে।
          </p>
        )}

        {activeTask === 'demand' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">দুর্যোগের ধরন</label>
              <select
                value={demandType}
                onChange={(e) => setDemandType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-sm"
              >
                <option value="Flood">বন্যা</option>
                <option value="Cyclone">ঘূর্ণিঝড়</option>
                <option value="Earthquake">ভূমিকম্প</option>
                <option value="Landslide">ভূমিধস</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">ক্ষতিগ্রস্ত জনসংখ্যা</label>
              <input
                type="number"
                min={100}
                value={demandPop}
                onChange={(e) => setDemandPop(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">আক্রান্ত এলাকা</label>
              <input
                type="number"
                min={1}
                value={demandAreas}
                onChange={(e) => setDemandAreas(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
        )}

        {activeTask === 'recommendations' && (
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">অপারেশনাল প্রশ্ন / লক্ষ্য</label>
            <input
              type="text"
              value={focusQuestion}
              onChange={(e) => setFocusQuestion(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-sm"
            />
          </div>
        )}

        {activeTask === 'historical' && (
          <p className="text-xs text-slate-600 dark:text-slate-300">
            সংরক্ষিত দুর্যোগ, ঘটনার রেকর্ড ও আঞ্চলিক ঝুঁকি মূল্যায়ন বিশ্লেষণ করে সংকটের জায়গা ও করণীয় অগ্রাধিকার তুলে ধরে।
          </p>
        )}

        <button
          type="button"
          onClick={runTask}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-[#12B8A6] px-4 py-2 text-xs font-semibold text-[#0B1120] hover:bg-[#0ea594] disabled:opacity-60 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {loading ? 'জেমিনি এআই বিশ্লেষণ করছে...' : 'পরামর্শমূলক বিশ্লেষণ চালান'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
          {error}
        </div>
      )}

      {output && (
        <div className="rounded-xl border border-[#12B8A6]/40 bg-slate-50 dark:bg-[#0B1120] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#F59E0B]">
              <CheckCircle2 className="h-4 w-4" />
              পরামর্শমূলক সুপারিশ · অনুমোদিত মানবিক যাচাই আবশ্যক
            </span>
            <span className="font-mono text-slate-500 dark:text-slate-400">
              {output.model} · {new Date(output.generatedAt).toLocaleTimeString('bn-BD')}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 text-xs">
            {Object.entries(output.result).map(([key, val]) => (
              <div key={key} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-3">
                <p className="font-mono text-[11px] text-[#38BDF8]">{key}</p>
                {Array.isArray(val) ? (
                  <ul className="mt-1.5 space-y-1 list-disc pl-4 text-slate-700 dark:text-slate-200">
                    {val.map((item, i) => (
                      <li key={i}>{String(item)}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-slate-800 dark:text-slate-100">{String(val)}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
