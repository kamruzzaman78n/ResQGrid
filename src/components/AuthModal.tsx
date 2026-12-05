import React, { useEffect, useState } from 'react';
import { ShieldCheck, X, Lock, UserPlus, LogIn, KeyRound } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { AuthUser, UserRole } from '../types';

interface AuthModalProps {
  initialMode: 'login' | 'register' | 'claim-admin';
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ initialMode, onClose, onSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register' | 'claim-admin'>(initialMode);
  const [bootstrap, setBootstrap] = useState<{ adminClaimed: boolean; passcodeConfigured: boolean }>({
    adminClaimed: true,
    passcodeConfigured: false,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Register / Admin Claim fields
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('general_user');
  const [phone, setPhone] = useState('');
  const [region, setRegion] = useState('ঢাকা / উপকূলীয় অঞ্চল');
  const [skills, setSkills] = useState('প্রাথমিক চিকিৎসা, ত্রাণ সরবরাহ, আশ্রয়কেন্দ্র সহায়তা');
  const [organizationName, setOrganizationName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [orgType, setOrgType] = useState('ngo');
  const [adminPasscode, setAdminPasscode] = useState('');

  useEffect(() => {
    apiRequest<{ adminClaimed: boolean; passcodeConfigured: boolean }>('/api/auth/bootstrap-status')
      .then((res) => {
        setBootstrap(res);
        if (!res.adminClaimed && initialMode === 'claim-admin') {
          setMode('claim-admin');
        }
      })
      .catch(() => {});
  }, [initialMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onSuccess(res.user);
      } else if (mode === 'claim-admin') {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/claim-admin', {
          method: 'POST',
          body: JSON.stringify({ fullName, email, password, adminPasscode }),
        });
        setAuthToken(res.token);
        onSuccess(res.user);
      } else {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            email,
            password,
            role,
            phone,
            region,
            skills,
            organizationName,
            registrationNumber,
            orgType,
          }),
        });
        setAuthToken(res.token);
        onSuccess(res.user);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="my-8 w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 sm:p-8 text-slate-900 dark:text-[#F8FAFC] shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-xl font-bold tracking-tight">
              {mode === 'login'
                ? 'ResQGrid-এ লগইন করুন'
                : mode === 'claim-admin'
                  ? 'প্রথমবার সুপার অ্যাডমিন সেটআপ'
                  : 'ResQGrid অ্যাকাউন্ট তৈরি করুন'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {mode === 'claim-admin'
                ? 'সিস্টেম পরিচালনা ও যাচাইকরণের জন্য একবারের জন্য সুপার অ্যাডমিন দায়িত্ব গ্রহণ করুন।'
                : 'ভূমিকা-ভিত্তিক নিরাপদ কমান্ড সেন্টার প্রবেশাধিকার'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="লগইন উইন্ডো বন্ধ করুন"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="mt-5 flex flex-wrap gap-1.5 rounded-xl bg-slate-100 dark:bg-[#0B1120] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-white dark:bg-[#172338] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            লগইন
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-white dark:bg-[#172338] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            নিবন্ধন করুন
          </button>
          {(!bootstrap.adminClaimed || bootstrap.passcodeConfigured) && (
            <button
              type="button"
              onClick={() => {
                setMode('claim-admin');
                setError(null);
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'claim-admin'
                  ? 'bg-white dark:bg-[#172338] text-[#12B8A6] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              সুপার অ্যাডমিন
            </button>
          )}
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode !== 'login' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                পূর্ণ নাম
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="মো. সাদিকুর রহমান"
                className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              ইমেইল ঠিকানা
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@resqgrid.org.bd"
              className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              পাসওয়ার্ড {mode !== 'login' && <span className="text-slate-400">(সর্বনিম্ন ৮ অক্ষর)</span>}
            </label>
            <input
              type="password"
              required
              minLength={mode === 'login' ? 1 : 8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
            />
          </div>

          {mode === 'claim-admin' && bootstrap.passcodeConfigured && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                সার্ভার অ্যাডমিন পাসকোড
              </label>
              <input
                type="password"
                required
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="নির্ধারিত ADMIN_PASSCODE"
                className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
              />
            </div>
          )}

          {mode === 'register' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    প্ল্যাটফর্ম ভূমিকা
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
                  >
                    <option value="general_user">সাধারণ নাগরিক</option>
                    <option value="volunteer">স্বেচ্ছাসেবক</option>
                    <option value="relief_organization">ত্রাণ সংস্থা</option>
                    <option value="disaster_authority">দুর্যোগ কর্তৃপক্ষ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    কার্যক্রমের এলাকা / জেলা
                  </label>
                  <input
                    type="text"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    placeholder="যেমন: মিরপুর, ঢাকা / চট্টগ্রাম"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
                  />
                </div>
              </div>

              {role === 'volunteer' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    দক্ষতা (কমা দিয়ে আলাদা করুন)
                  </label>
                  <input
                    type="text"
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    placeholder="প্রাথমিক চিকিৎসা, উদ্ধার অভিযান, ত্রাণ সরবরাহ"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
                  />
                </div>
              )}

              {role === 'relief_organization' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120]/50 p-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      সংস্থার নাম
                    </label>
                    <input
                      type="text"
                      required
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="বঙ্গোপসাগর মানবিক সহায়তা ফাউন্ডেশন"
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-sm focus:border-[#12B8A6] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      নিবন্ধন নম্বর
                    </label>
                    <input
                      type="text"
                      required
                      value={registrationNumber}
                      onChange={(e) => setRegistrationNumber(e.target.value)}
                      placeholder="NGO-BD-2026-88"
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-sm focus:border-[#12B8A6] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      সংস্থার ধরন
                    </label>
                    <select
                      value={orgType}
                      onChange={(e) => setOrgType(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-sm focus:border-[#12B8A6] focus:outline-none"
                    >
                      <option value="ngo">মানবিক এনজিও</option>
                      <option value="medical">চিকিৎসা সহায়তা</option>
                      <option value="logistics">ত্রাণ পরিবহন ও লজিস্টিকস</option>
                      <option value="municipal">পৌর / স্থানীয় সংস্থা</option>
                      <option value="international">আন্তর্জাতিক সংস্থা</option>
                    </select>
                  </div>
                </div>
              )}

              {(role === 'disaster_authority' || role === 'relief_organization') && (
                <p className="text-xs text-amber-600 dark:text-amber-300">
                  নোট: দুর্যোগ কর্তৃপক্ষ এবং ত্রাণ সংস্থার অ্যাকাউন্টে চূড়ান্ত অনুমোদনের ক্ষমতা পেতে সুপার অ্যাডমিনের যাচাই প্রয়োজন।
                </p>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  মোবাইল নম্বর (গোপন রাখা হয় — জনসম্মুখে দেখানো হয় না)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+880 17XX-XXXXXX"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#12B8A6] py-3 text-sm font-semibold text-[#0B1120] hover:bg-[#0ea594] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Lock className="h-4 w-4" />
            {loading
              ? 'যাচাই করা হচ্ছে...'
              : mode === 'login'
                ? 'কমান্ড সেন্টারে প্রবেশ করুন'
                : mode === 'claim-admin'
                  ? 'সুপার অ্যাডমিন হিসেবে প্রবেশ করুন'
                  : 'অ্যাকাউন্ট তৈরি ও প্রবেশ করুন'}
          </button>
        </form>

        {!bootstrap.adminClaimed && mode !== 'claim-admin' && (
          <div className="mt-4 flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#12B8A6]" />
              প্রাথমিক সেটআপ: সুপার অ্যাডমিন এখনো নির্ধারিত হয়নি।
            </span>
            <button
              type="button"
              onClick={() => setMode('claim-admin')}
              className="font-semibold text-[#12B8A6] hover:underline cursor-pointer"
            >
              অ্যাডমিন গ্রহণ করুন
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
