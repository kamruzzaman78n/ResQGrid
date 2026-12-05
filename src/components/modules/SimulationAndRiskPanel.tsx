import React, { useEffect, useState } from 'react';
import { Download, Play, Printer, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { CATEGORY_BN, SEVERITY_BN, formatBnNumber, labelBn } from '../../lib/bnLabels';
import type { RiskAssessment, SimulationRecord } from '../../types';
import { ChartPanel } from '../ChartPanel';

interface SimulationAndRiskPanelProps {
  isDark: boolean;
  canRun: boolean;
}

export const SimulationAndRiskPanel: React.FC<SimulationAndRiskPanelProps> = ({ isDark, canRun }) => {
  const [simulations, setSimulations] = useState<SimulationRecord[]>([]);
  const [assessments, setAssessments] = useState<RiskAssessment[]>([]);
  const [selectedSimId, setSelectedSimId] = useState<number | null>(null);
  const [runningSim, setRunningSim] = useState(false);
  const [simProgress, setSimProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Simulation form
  const [name, setName] = useState('উপকূলীয় বর্ষাকালীন বন্যা প্রস্তুতি মহড়া');
  const [disasterType, setDisasterType] = useState<'Flood' | 'Cyclone' | 'Earthquake' | 'Landslide' | 'Fire' | 'Storm' | 'Other'>('Flood');
  const [affectedPopulation, setAffectedPopulation] = useState(22000);
  const [affectedAreas, setAffectedAreas] = useState(3);
  const [shelterCapacity, setShelterCapacity] = useState(6500);
  const [availableFood, setAvailableFood] = useState(40000);
  const [availableWater, setAvailableWater] = useState(55000);
  const [availableMedicine, setAvailableMedicine] = useState(900);
  const [volunteerAvailability, setVolunteerAvailability] = useState(120);

  // Risk form
  const [regionName, setRegionName] = useState('হালিশহর ওয়ার্ড ৪, চট্টগ্রাম');
  const [riskCategory, setRiskCategory] = useState('Flood');
  const [histCount, setHistCount] = useState(4);
  const [incCount, setIncCount] = useState(3);
  const [weatherIdx, setWeatherIdx] = useState(74);
  const [geoVuln, setGeoVuln] = useState(78);
  const [exposedPop, setExposedPop] = useState(19000);
  const [riskBusy, setRiskBusy] = useState(false);

  const loadData = async () => {
    try {
      const [simRes, riskRes] = await Promise.all([
        apiRequest<{ simulations: SimulationRecord[] }>('/api/simulations'),
        apiRequest<{ assessments: RiskAssessment[] }>('/api/risk-assessments'),
      ]);
      setSimulations(simRes.simulations);
      setAssessments(riskRes.assessments);
      if (simRes.simulations.length > 0 && !selectedSimId) {
        setSelectedSimId(simRes.simulations[0].id);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRun) return;
    setError(null);
    setRunningSim(true);
    setSimProgress(20);

    const timer = setInterval(() => {
      setSimProgress((p) => (p < 85 ? p + 15 : p));
    }, 120);

    try {
      const res = await apiRequest<{ id: number }>('/api/simulations/run', {
        method: 'POST',
        body: JSON.stringify({
          name,
          disasterType,
          affectedPopulation,
          affectedAreas,
          shelterCapacity,
          availableFood,
          availableWater,
          availableMedicine,
          volunteerAvailability,
        }),
      });
      setSimProgress(100);
      await loadData();
      setSelectedSimId(res.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      clearInterval(timer);
      setTimeout(() => {
        setRunningSim(false);
        setSimProgress(0);
      }, 250);
    }
  };

  const handleCreateRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRun) return;
    setError(null);
    setRiskBusy(true);
    try {
      await apiRequest('/api/risk-assessments', {
        method: 'POST',
        body: JSON.stringify({
          regionName,
          lat: 22.4,
          lng: 91.8,
          disasterCategory: riskCategory,
          historicalEventsCount: histCount,
          verifiedIncidentsCount: incCount,
          weatherSeverityIndex: weatherIdx,
          geographicVulnerability: geoVuln,
          exposedPopulation: exposedPop,
        }),
      });
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRiskBusy(false);
    }
  };

  const activeSim = simulations.find((s) => s.id === selectedSimId) || simulations[0];

  const exportSimCsv = () => {
    if (!activeSim) return;
    const rows = [
      ['দৃশ্যপটের নাম', activeSim.name],
      ['পরিকল্পনা ধরন', 'সম্ভাব্য প্রস্তুতিমূলক সিমুলেশন মডেল'],
      ['দুর্যোগের ধরন', labelBn(CATEGORY_BN, activeSim.disaster_type)],
      ['আনুমানিক বাস্তুচ্যুত মানুষ', String(activeSim.results.estimatedDisplaced)],
      ['আশ্রয়কেন্দ্রের আসন ঘাটতি', String(activeSim.results.shelterCapacityGap)],
      ['৭২ ঘণ্টার প্রয়োজনীয় খাদ্য রেশন', String(activeSim.results.requiredFood72h)],
      ['খাদ্য ঘাটতি', String(activeSim.results.foodShortage)],
      ['৭২ ঘণ্টার প্রয়োজনীয় পানি (লিটার)', String(activeSim.results.requiredWater72h)],
      ['পানির ঘাটতি (লিটার)', String(activeSim.results.waterShortage)],
      ['প্রয়োজনীয় মেডিকেল কিট', String(activeSim.results.requiredMedicineKits)],
      ['ওষুধ ও কিট ঘাটতি', String(activeSim.results.medicineShortage)],
      ['প্রয়োজনীয় স্বেচ্ছাসেবক', String(activeSim.results.requiredVolunteers)],
      ['স্বেচ্ছাসেবক ঘাটতি', String(activeSim.results.volunteerGap)],
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resqgrid-simulation-${activeSim.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Simulation Lab */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-bold">দুর্যোগ সিমুলেশন ল্যাব</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              সকল ফলাফল প্রস্তুতিমূলক পরিকল্পনা মডেল হিসেবে গণ্য—এটি সরাসরি কোনো আবহাওয়া পূর্বাভাস নয়।
            </p>
          </div>
          {activeSim && (
            <div className="flex items-center gap-2 no-print">
              <button
                type="button"
                onClick={exportSimCsv}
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
          )}
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleRunSimulation} className="lg:col-span-5 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">দৃশ্যপট / মহড়ার নাম</label>
              <input
                type="text"
                required
                disabled={!canRun}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">দুর্যোগের ধরন</label>
                <select
                  disabled={!canRun}
                  value={disasterType}
                  onChange={(e) => setDisasterType(e.target.value as typeof disasterType)}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                >
                  <option value="Flood">বন্যা</option>
                  <option value="Cyclone">ঘূর্ণিঝড়</option>
                  <option value="Earthquake">ভূমিকম্প</option>
                  <option value="Landslide">ভূমিধস</option>
                  <option value="Fire">অগ্নিকাণ্ড</option>
                  <option value="Storm">কালবৈশাখী / ঝড়</option>
                  <option value="Other">অন্যান্য</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">আক্রান্ত এলাকার সংখ্যা</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  disabled={!canRun}
                  value={affectedAreas}
                  onChange={(e) => setAffectedAreas(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">ক্ষতিগ্রস্ত জনসংখ্যা</label>
                <input
                  type="number"
                  min={100}
                  disabled={!canRun}
                  value={affectedPopulation}
                  onChange={(e) => setAffectedPopulation(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">আশ্রয়কেন্দ্রের ধারণক্ষমতা</label>
                <input
                  type="number"
                  min={0}
                  disabled={!canRun}
                  value={shelterCapacity}
                  onChange={(e) => setShelterCapacity(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">প্রস্তুত খাদ্য (প্যাকেট)</label>
                <input
                  type="number"
                  min={0}
                  disabled={!canRun}
                  value={availableFood}
                  onChange={(e) => setAvailableFood(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">বিশুদ্ধ পানি (লিটার)</label>
                <input
                  type="number"
                  min={0}
                  disabled={!canRun}
                  value={availableWater}
                  onChange={(e) => setAvailableWater(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">মেডিকেল কিট মজুদ</label>
                <input
                  type="number"
                  min={0}
                  disabled={!canRun}
                  value={availableMedicine}
                  onChange={(e) => setAvailableMedicine(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">প্রস্তুত স্বেচ্ছাসেবক</label>
                <input
                  type="number"
                  min={0}
                  disabled={!canRun}
                  value={volunteerAvailability}
                  onChange={(e) => setVolunteerAvailability(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            {canRun ? (
              <button
                type="submit"
                disabled={runningSim}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#12B8A6] py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#0ea594] transition-colors cursor-pointer"
              >
                <Play className="h-4 w-4" />
                {runningSim ? `সিমুলেশন চলছে (${simProgress}%)...` : 'সিমুলেশন চালান'}
              </button>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                কেবল দুর্যোগ কর্তৃপক্ষ ও সুপার অ্যাডমিন নতুন সিমুলেশন দৃশ্যপট সংরক্ষণ করতে পারবেন।
              </p>
            )}

            {runningSim && (
              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-[#12B8A6] transition-all duration-150"
                  style={{ width: `${simProgress}%` }}
                />
              </div>
            )}
          </form>

          {/* Simulation Output & Chart */}
          <div className="lg:col-span-7 space-y-5">
            {simulations.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  সংরক্ষিত সম্ভাব্য দৃশ্যপট:
                </label>
                <select
                  value={activeSim?.id || ''}
                  onChange={(e) => setSelectedSimId(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-1.5 text-xs"
                >
                  {simulations.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({labelBn(CATEGORY_BN, s.disaster_type)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeSim && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-3.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">আশ্রয় ঘাটতি</p>
                    <p className={`mt-1 font-mono text-lg font-bold tabular-nums ${activeSim.results.shelterCapacityGap > 0 ? 'text-[#EF4444]' : 'text-[#22C55E]'}`}>
                      {formatBnNumber(activeSim.results.shelterCapacityGap)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-3.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">খাদ্য ঘাটতি</p>
                    <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#F59E0B]">
                      {formatBnNumber(activeSim.results.foodShortage)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-3.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">পানির ঘাটতি (লিটার)</p>
                    <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#38BDF8]">
                      {formatBnNumber(activeSim.results.waterShortage)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-3.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">স্বেচ্ছাসেবক ঘাটতি</p>
                    <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                      {formatBnNumber(activeSim.results.volunteerGap)}
                    </p>
                  </div>
                </div>

                <ChartPanel
                  type="bar"
                  isDark={isDark}
                  height={220}
                  labels={['বাস্তুচ্যুত বনাম আসন', 'খাদ্য (×১০০)', 'পানি (×১০০ লি.)', 'মেডিকেল কিট', 'স্বেচ্ছাসেবক']}
                  datasets={[
                    {
                      label: 'আনুমানিক চাহিদা',
                      data: [
                        activeSim.results.estimatedDisplaced,
                        Math.round(activeSim.results.requiredFood72h / 100),
                        Math.round(activeSim.results.requiredWater72h / 100),
                        activeSim.results.requiredMedicineKits,
                        activeSim.results.requiredVolunteers,
                      ],
                      backgroundColor: 'rgba(239, 68, 68, 0.7)',
                      borderColor: '#EF4444',
                    },
                    {
                      label: 'প্রস্তুত সক্ষমতা',
                      data: [
                        activeSim.parameters.shelterCapacity,
                        Math.round(activeSim.parameters.availableFood / 100),
                        Math.round(activeSim.parameters.availableWater / 100),
                        activeSim.parameters.availableMedicine,
                        activeSim.parameters.volunteerAvailability,
                      ],
                      backgroundColor: 'rgba(18, 184, 166, 0.75)',
                      borderColor: '#12B8A6',
                    },
                  ]}
                />

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-4">
                  <p className="text-xs font-semibold text-[#12B8A6]">
                    সম্ভাব্য ত্রাণ বণ্টন প্রস্তাবনা ({activeSim.name})
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {(activeSim.results.distributionProposal || []).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Rule-Based Risk Analysis */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-bold">দুর্যোগ ঝুঁকি বিশ্লেষণ ইঞ্জিন</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              পূর্ববর্তী ঘটনার হার, যাচাইকৃত রিপোর্ট, আবহাওয়া সূচক, ভৌগোলিক ঝুঁকি ও জনসংখ্যার ওপর ভিত্তি করে স্বচ্ছ স্কোরিং।
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {canRun && (
            <form onSubmit={handleCreateRisk} className="lg:col-span-5 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">এলাকা / ওয়ার্ডের নাম</label>
                <input
                  type="text"
                  required
                  value={regionName}
                  onChange={(e) => setRegionName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">দুর্যোগের ধরন</label>
                  <select
                    value={riskCategory}
                    onChange={(e) => setRiskCategory(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                  >
                    <option value="Flood">বন্যা</option>
                    <option value="Cyclone">ঘূর্ণিঝড়</option>
                    <option value="Earthquake">ভূমিকম্প</option>
                    <option value="Landslide">ভূমিধস</option>
                    <option value="Fire">অগ্নিকাণ্ড</option>
                    <option value="Storm">কালবৈশাখী / ঝড়</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">ঝুঁকিপূর্ণ জনসংখ্যা</label>
                  <input
                    type="number"
                    min={100}
                    value={exposedPop}
                    onChange={(e) => setExposedPop(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">পূর্ববর্তী দুর্যোগ সংখ্যা</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={histCount}
                    onChange={(e) => setHistCount(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">যাচাইকৃত ঘটনা</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={incCount}
                    onChange={(e) => setIncCount(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">আবহাওয়া তীব্রতা (০-১০০)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={weatherIdx}
                    onChange={(e) => setWeatherIdx(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">ভৌগোলিক দুর্বলতা (০-১০০)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={geoVuln}
                    onChange={(e) => setGeoVuln(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={riskBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#38BDF8] py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#22b1f2] transition-colors cursor-pointer"
              >
                <ShieldAlert className="h-4 w-4" />
                {riskBusy ? 'হিসাব করা হচ্ছে...' : 'ঝুঁকি স্কোর নির্ণয় ও সংরক্ষণ করুন'}
              </button>
            </form>
          )}

          <div className={canRun ? 'lg:col-span-7 space-y-4' : 'lg:col-span-12 space-y-4'}>
            <ChartPanel
              type="bar"
              isDark={isDark}
              height={200}
              labels={assessments.slice(0, 6).map((a) => a.region_name)}
              datasets={[
                {
                  label: 'নিয়ম-ভিত্তিক ঝুঁকি স্কোর (০-১০০)',
                  data: assessments.slice(0, 6).map((a) => a.risk_score),
                  backgroundColor: assessments.slice(0, 6).map((a) =>
                    a.risk_category === 'Critical'
                      ? 'rgba(239, 68, 68, 0.8)'
                      : a.risk_category === 'High'
                        ? 'rgba(245, 158, 11, 0.8)'
                        : 'rgba(56, 189, 248, 0.8)'
                  ),
                },
              ]}
            />

            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
              {assessments.slice(0, 4).map((a) => (
                <div key={a.id} className="p-4 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-sm">{a.region_name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {labelBn(CATEGORY_BN, a.disaster_category)} · {a.recommendations[0]}
                    </p>
                  </div>
                  <div className="text-right font-mono text-xs tabular-nums">
                    <span className="font-bold text-sm">{formatBnNumber(a.risk_score)} / ১০০</span>
                    <div
                      className={
                        a.risk_category === 'Critical'
                          ? 'text-[#EF4444]'
                          : a.risk_category === 'High'
                            ? 'text-[#F59E0B]'
                            : 'text-[#22C55E]'
                      }
                    >
                      {labelBn(SEVERITY_BN, a.risk_category)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
