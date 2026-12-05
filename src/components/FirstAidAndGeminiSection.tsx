import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  HeartPulse,
  PhoneCall,
  Pill,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Waves,
  XCircle,
} from 'lucide-react';
import {
  DISASTER_DISEASE_GUIDES,
  DISASTER_SURVIVAL_CHECKLIST,
  EMERGENCY_FIRST_AID_PROTOCOLS,
  GEMINI_QUICK_PROMPTS,
} from '../data/firstAidAndSurvival';
import { apiRequest } from '../lib/api';
import type { UserLocationContext } from '../lib/location';

interface GeminiFirstAidResult {
  urgencyLevel: string;
  summary: string;
  possibleSymptomsOrCauses?: string[];
  immediateSteps: string[];
  medicineOrCareGuidance: string[];
  whatNotToDo: string[];
  whenToGoHospital: string[];
  disclaimer: string;
}

interface GeminiFirstAidResponse {
  advisoryOnly: boolean;
  requiresHumanReview: boolean;
  model: string;
  generatedAt: string;
  result: GeminiFirstAidResult;
}

type GuideTab = 'first-aid' | 'diseases' | 'survival';

export const FirstAidAndGeminiSection: React.FC<{
  compact?: boolean;
  userLocation?: UserLocationContext | null;
}> = ({ compact = false, userLocation = null }) => {
  const [activeTab, setActiveTab] = useState<GuideTab>('first-aid');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProtocolId, setSelectedProtocolId] = useState<string>('hand-cut-bleeding');

  // Gemini immediate Q&A state
  const [question, setQuestion] = useState('');
  const [situation, setSituation] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResponse, setAiResponse] = useState<GeminiFirstAidResponse | null>(null);

  const filteredProtocols = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return EMERGENCY_FIRST_AID_PROTOCOLS;
    return EMERGENCY_FIRST_AID_PROTOCOLS.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.steps.some((s) => s.toLowerCase().includes(q))
    );
  }, [searchQuery]);

  const filteredDiseases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return DISASTER_DISEASE_GUIDES;
    return DISASTER_DISEASE_GUIDES.filter(
      (d) =>
        d.disease.toLowerCase().includes(q) ||
        d.symptoms.toLowerCase().includes(q) ||
        d.medicinesAndCare.some((m) => m.toLowerCase().includes(q))
    );
  }, [searchQuery]);

  const activeProtocol =
    filteredProtocols.find((p) => p.id === selectedProtocolId) || filteredProtocols[0] || EMERGENCY_FIRST_AID_PROTOCOLS[0];

  const handleAskGemini = async (customPrompt?: string) => {
    const promptToSend = (customPrompt ?? question).trim();
    if (promptToSend.length < 3) {
      setAiError('অনুগ্রহ করে আপনার জরুরি প্রশ্ন বা সমস্যা লিখুন (যেমন: হাত কেটে গেছে বা পানিতে ডুবে অজ্ঞান)।');
      return;
    }
    if (customPrompt) {
      setQuestion(customPrompt);
    }
    setAiError(null);
    setAiLoading(true);
    try {
      const combinedSituation = [
        situation.trim(),
        userLocation
          ? `ব্যবহারকারীর বর্তমান অবস্থান: ${userLocation.placeName} (${userLocation.address})`
          : '',
      ]
        .filter(Boolean)
        .join(' | ');

      const res = await apiRequest<GeminiFirstAidResponse>('/api/ai/first-aid-ask', {
        method: 'POST',
        body: JSON.stringify({
          question: promptToSend,
          situation: combinedSituation || undefined,
        }),
      });
      setAiResponse(res);
    } catch (err) {
      setAiError((err as Error).message);
      setAiResponse(null);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header + Critical Banner */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#12B8A6] inline-flex items-center gap-1.5">
            <HeartPulse className="h-4 w-4" />
            জীবনরক্ষাকারী প্রাথমিক চিকিৎসা ও প্রতিকূল পরিস্থিতি সহায়িকা
          </p>
          <h2 className={`${compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'} mt-1.5 font-bold tracking-tight`}>
            দুর্যোগে টিকে থাকার নির্দেশিকা, জরুরি চিকিৎসা ও জিমিনি এআই সহায়তা
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-slate-600 dark:text-slate-400">
            হাসপাতালে পৌঁছাতে দেরি হলে হাত কাটা বা প্রবল রক্তক্ষরণ সামলানো, নদীতে ডুবে অজ্ঞান ব্যক্তির CPR, দুর্যোগকালীন রোগ অনুযায়ী স্যালাইন/ওষুধ নির্দেশিকা এবং তাৎক্ষণিক প্রশ্নের জন্য সরাসরি গুগল জিমিনি এআই-কে জিজ্ঞাসা করুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="tel:999"
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700 transition-colors"
          >
            <PhoneCall className="h-3.5 w-3.5" />
            জরুরি ৯৯৯
          </a>
          <a
            href="tel:16263"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#12B8A6]/40 bg-[#12B8A6]/10 px-3.5 py-2 text-xs font-semibold text-[#0e9485] dark:text-[#12B8A6] hover:bg-[#12B8A6]/20 transition-colors"
          >
            <Stethoscope className="h-3.5 w-3.5" />
            স্বাস্থ্য বাতায়ন ১৬২৬৩
          </a>
        </div>
      </div>

      {/* LIVE GEMINI AI IMMEDIATE EMERGENCY ASK PANEL */}
      <div
        id="gemini-help"
        className="rounded-2xl border-2 border-[#12B8A6]/40 bg-gradient-to-br from-white via-white to-[#12B8A6]/5 dark:from-[#111B2E] dark:via-[#111B2E] dark:to-[#12B8A6]/10 p-5 sm:p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold inline-flex items-center gap-2 text-slate-900 dark:text-white">
              <Sparkles className="h-5 w-5 text-[#12B8A6]" />
              জিমিনি এআই (Gemini AI) — তাৎক্ষণিক জরুরি জিজ্ঞাসা ও চিকিৎসা সহায়ক
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              সর্দি-কাশি, জ্বর, লক্ষণ, ক্ষত, পানিতে ডোবা, ওষুধ বা যেকোনো স্বাস্থ্য সমস্যা বাংলায় লিখে জিজ্ঞাসা করুন (সবার জন্য উন্মুক্ত)।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {userLocation && (
              <span className="rounded-lg border border-[#12B8A6]/40 bg-[#12B8A6]/10 px-2.5 py-1 text-[11px] font-semibold text-[#0e9485] dark:text-[#12B8A6]">
                অবস্থান অনুযায়ী: {userLocation.shortArea}
              </span>
            )}
            <span className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              প্রাথমিক পরামর্শমূলক · জরুরি ঝুঁকিতে ৯৯৯ কল করুন
            </span>
          </div>
        </div>

        {/* Quick 1-tap emergency prompt chips */}
        <div className="mt-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
            দ্রুত জরুরি প্রশ্ন বেছে নিন (১ ক্লিকে জিজ্ঞাসা করুন):
          </p>
          <div className="flex flex-wrap gap-2">
            {GEMINI_QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={aiLoading}
                onClick={() => handleAskGemini(q)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-1.5 text-left text-xs text-slate-700 dark:text-slate-200 hover:border-[#12B8A6] hover:text-[#0e9485] dark:hover:text-[#12B8A6] transition-colors cursor-pointer disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Question Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAskGemini();
          }}
          className="mt-4 space-y-3"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-8">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                আপনার জরুরি প্রশ্ন বা রোগীর অবস্থা লিখুন *
              </label>
              <textarea
                rows={2}
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="যেমন: আমার বন্ধুর হাত কেটে গেছে, রক্ত থামছে না এবং হাসপাতালে যেতে ৪০ মিনিট সময় লাগবে—এখন কী করবো?"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-3.5 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
              />
            </div>
            <div className="lg:col-span-4 flex flex-col justify-between gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  অতিরিক্ত তথ্য (ঐচ্ছিক: বয়স/স্থান)
                </label>
                <input
                  type="text"
                  value={situation}
                  onChange={(e) => setSituation(e.target.value)}
                  placeholder="যেমন: বয়স ৬ বছর, চর এলাকা, আশ্রয়কেন্দ্র"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-3.5 py-2 text-sm focus:border-[#12B8A6] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={aiLoading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#12B8A6] px-5 py-2.5 text-xs font-bold text-[#0B1120] hover:bg-[#0ea594] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {aiLoading ? 'জিমিনি এআই উত্তর তৈরি করছে...' : 'জিমিনিকে জিজ্ঞাসা করুন'}
              </button>
            </div>
          </div>
        </form>

        {aiError && (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
            {aiError}
          </div>
        )}

        {/* Structured Gemini Response Card */}
        {aiResponse && (
          <div className="mt-5 rounded-xl border border-[#12B8A6]/40 bg-white dark:bg-[#0B1120] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 px-2.5 py-1 text-xs font-bold text-red-600 dark:text-red-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {aiResponse.result.urgencyLevel}
                </span>
                <span className="text-xs font-semibold text-[#12B8A6]">জিমিনি এআই তাৎক্ষণিক নির্দেশনা</span>
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                {aiResponse.model} · {new Date(aiResponse.generatedAt).toLocaleTimeString('bn-BD')}
              </span>
            </div>

            <p className="text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100">
              {aiResponse.result.summary}
            </p>

            {aiResponse.result.possibleSymptomsOrCauses && aiResponse.result.possibleSymptomsOrCauses.length > 0 && (
              <div className="rounded-xl border border-purple-500/30 bg-purple-500/5 p-4">
                <h4 className="text-xs font-bold text-purple-700 dark:text-purple-300 inline-flex items-center gap-1.5">
                  <Stethoscope className="h-4 w-4" />
                  লক্ষণ ও সম্ভাব্য কারণসমূহ
                </h4>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200 list-disc pl-4">
                  {aiResponse.result.possibleSymptomsOrCauses.map((sym, i) => (
                    <li key={i}>{sym}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
                <h4 className="text-xs font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  এখনই যা করবেন (ধাপে ধাপে)
                </h4>
                <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200 list-disc pl-4">
                  {aiResponse.result.immediateSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4">
                <h4 className="text-xs font-bold text-red-700 dark:text-red-400 inline-flex items-center gap-1.5">
                  <XCircle className="h-4 w-4" />
                  ভুলেও যা করবেন না (সতর্কতা)
                </h4>
                <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200 list-disc pl-4">
                  {aiResponse.result.whatNotToDo.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4">
                <h4 className="text-xs font-bold text-sky-700 dark:text-sky-400 inline-flex items-center gap-1.5">
                  <Pill className="h-4 w-4" />
                  স্যালাইন / ওষুধ ও পরিচর্যা নির্দেশিকা
                </h4>
                <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200 list-disc pl-4">
                  {aiResponse.result.medicineOrCareGuidance.map((med, i) => (
                    <li key={i}>{med}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
                <h4 className="text-xs font-bold text-amber-700 dark:text-amber-400 inline-flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4" />
                  কখন দেরি না করে হাসপাতালে নেবেন
                </h4>
                <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200 list-disc pl-4">
                  {aiResponse.result.whenToGoHospital.map((flag, i) => (
                    <li key={i}>{flag}</li>
                  ))}
                </ul>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-2.5">
              সতর্কীকরণ: {aiResponse.result.disclaimer}
            </p>
          </div>
        )}
      </div>

      {/* FEATURED HIGHLIGHT CARDS: HAND CUT & RIVER DROWNING */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab('first-aid');
            setSelectedProtocolId('hand-cut-bleeding');
          }}
          className={`text-left rounded-2xl border p-5 transition-all cursor-pointer ${
            activeTab === 'first-aid' && activeProtocol.id === 'hand-cut-bleeding'
              ? 'border-red-500 bg-red-500/10'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] hover:border-red-500/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-400">
              <Droplets className="h-4 w-4" />
              অগ্রাধিকার প্রোটোকল · রক্তক্ষরণ নিয়ন্ত্রণ
            </span>
            <span className="rounded-md bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold text-red-600 dark:text-red-400">
              অতি জরুরি
            </span>
          </div>
          <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
            হাত কেটে গেলে ও হাসপাতালে যেতে দেরি হলে প্রাথমিক চিকিৎসা
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            সরাসরি শক্ত চাপ, হাত উঁচুতে রাখা, ভেজা কাপড় না খোলা, ধমনি চাপ ও নিরাপদ ব্যান্ডেজ পদ্ধতি।
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('first-aid');
            setSelectedProtocolId('river-drowning');
          }}
          className={`text-left rounded-2xl border p-5 transition-all cursor-pointer ${
            activeTab === 'first-aid' && activeProtocol.id === 'river-drowning'
              ? 'border-sky-500 bg-sky-500/10'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] hover:border-sky-500/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 dark:text-sky-400">
              <Waves className="h-4 w-4" />
              অগ্রাধিকার প্রোটোকল · ডুবে যাওয়া ও CPR
            </span>
            <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
              অতি জরুরি
            </span>
          </div>
          <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
            নদীতে ডুবে পানি খেয়ে জ্ঞান হারালে তাৎক্ষণিক চিকিৎসা ও CPR
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            ৫টি শ্বাস + ৩০:২ CPR, Recovery Position, পেটে চাপ না দেওয়ার সতর্কতা ও বাধ্যতামূলক হাসপাতাল পর্যবেক্ষণ।
          </p>
        </button>
      </div>

      {/* NAVIGATION TABS & SEARCH */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('first-aid')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'first-aid'
                ? 'bg-[#12B8A6] text-[#0B1120]'
                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#172338]'
            }`}
          >
            জরুরি প্রাথমিক চিকিৎসা ({EMERGENCY_FIRST_AID_PROTOCOLS.length}টি প্রোটোকল)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('diseases')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'diseases'
                ? 'bg-[#12B8A6] text-[#0B1120]'
                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#172338]'
            }`}
          >
            রোগ অনুযায়ী চিকিৎসা ও ওষুধ নির্দেশিকা ({DISASTER_DISEASE_GUIDES.length}টি রোগ)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('survival')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'survival'
                ? 'bg-[#12B8A6] text-[#0B1120]'
                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#172338]'
            }`}
          >
            দুর্যোগে টিকে থাকার কৌশল ও নিরাপদ পানি
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="রোগ বা চিকিৎসা খুঁজুন (যেমন: ডায়রিয়া, হাত কাটা)..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] pl-9 pr-3 py-2 text-xs focus:border-[#12B8A6] focus:outline-none"
          />
        </div>
      </div>

      {/* TAB 1: EMERGENCY FIRST AID PROTOCOLS */}
      {activeTab === 'first-aid' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Protocol selector list */}
          <div className="lg:col-span-4 space-y-2.5">
            {filteredProtocols.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedProtocolId(p.id)}
                className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                  activeProtocol.id === p.id
                    ? 'border-[#12B8A6] bg-[#12B8A6]/10'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] hover:border-[#12B8A6]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-bold ${
                      p.urgency === 'অতি জরুরি' ? 'text-red-500' : 'text-amber-500'
                    }`}
                  >
                    {p.urgency}
                  </span>
                  {p.featured && (
                    <span className="text-[10px] font-semibold text-[#12B8A6]">অগ্রাধিকার</span>
                  )}
                </div>
                <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">{p.title}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{p.subtitle}</p>
              </button>
            ))}
          </div>

          {/* Active protocol detail */}
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <span
                  className={`inline-block rounded-md px-2.5 py-0.5 text-[11px] font-bold ${
                    activeProtocol.urgency === 'অতি জরুরি'
                      ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {activeProtocol.urgency}
                </span>
                <h3 className="mt-2 text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  {activeProtocol.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{activeProtocol.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => handleAskGemini(`${activeProtocol.title} সম্পর্কে রোগীর বর্তমান অবস্থায় আর কী বিশেষ সতর্কতা নেওয়া উচিত?`)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#12B8A6]/40 bg-[#12B8A6]/10 px-3 py-2 text-xs font-semibold text-[#0e9485] dark:text-[#12B8A6] hover:bg-[#12B8A6]/20 cursor-pointer shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" />
                জিমিনিকে এই বিষয়ে জিজ্ঞাসা করুন
              </button>
            </div>

            <div>
              <h4 className="text-xs font-bold text-[#12B8A6] uppercase tracking-wide mb-2.5">
                ধাপে ধাপে তাৎক্ষণিক করণীয়
              </h4>
              <ol className="space-y-2.5">
                {activeProtocol.steps.map((step, i) => (
                  <li
                    key={i}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-3 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200"
                  >
                    {step}
                  </li>
                ))}
              </ol>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4">
                <h4 className="text-xs font-bold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5">
                  <XCircle className="h-4 w-4" />
                  যা একদমই করবেন না
                </h4>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 list-disc pl-4">
                  {activeProtocol.doNot.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
                <div>
                  <h4 className="text-xs font-bold text-amber-700 dark:text-amber-400 inline-flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4" />
                    জরুরি হাসপাতালে স্থানান্তর
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {activeProtocol.hospitalWhen}
                  </p>
                </div>
                <div className="border-t border-amber-500/20 pt-2.5">
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    প্রয়োজনীয় সামগ্রী: {activeProtocol.suppliesNeeded.join(' · ')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DISASTER DISEASES & MEDICINES */}
      {activeTab === 'diseases' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredDiseases.map((d) => (
            <div
              key={d.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                    <Pill className="h-4 w-4 text-[#12B8A6] shrink-0" />
                    {d.disease}
                  </h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">লক্ষণ:</span> {d.symptoms}
                </p>

                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-1.5">
                    কী কী দেওয়া থাকবে ও করণীয়:
                  </p>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200 list-disc pl-4">
                    {d.medicinesAndCare.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-red-500/25 bg-red-500/5 p-3 text-xs text-red-700 dark:text-red-300">
                  <span className="font-bold">সতর্কতা:</span> {d.avoidWarning}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs">
                <p className="text-[11px] text-amber-600 dark:text-amber-400 flex-1">
                  <span className="font-bold">হাসপাতালে নেবেন:</span> {d.hospitalFlag}
                </p>
                <button
                  type="button"
                  onClick={() => handleAskGemini(`${d.disease} হলে বয়স ও অবস্থা ভেদে কী প্রাথমিক যত্ন নেওয়া উচিত?`)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#12B8A6]/40 px-2.5 py-1 text-[11px] font-semibold text-[#12B8A6] hover:bg-[#12B8A6]/10 cursor-pointer shrink-0"
                >
                  <Sparkles className="h-3 w-3" />
                  জিমিনিকে জিজ্ঞাসা
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: SURVIVAL CHECKLIST */}
      {activeTab === 'survival' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {DISASTER_SURVIVAL_CHECKLIST.map((sec) => (
            <div
              key={sec.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 space-y-4"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{sec.title}</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sec.subtitle}</p>
              </div>
              <ul className="space-y-3">
                {sec.points.map((pt, i) => (
                  <li
                    key={i}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200"
                  >
                    {pt}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
