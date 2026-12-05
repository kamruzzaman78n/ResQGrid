import React from 'react';
import { Moon, Sun } from 'lucide-react';

interface ThemeToggleProps {
  isDark: boolean;
  onToggle: () => void;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ isDark, onToggle }) => {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? 'হালকা থিমে পরিবর্তন করুন' : 'ডার্ক থিমে পরিবর্তন করুন'}
      className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#172338] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1e2d47] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
    >
      {isDark ? <Sun className="h-3.5 w-3.5 text-[#F59E0B]" /> : <Moon className="h-3.5 w-3.5 text-[#0284C7]" />}
      <span>{isDark ? 'হালকা থিম' : 'ডার্ক থিম'}</span>
    </button>
  );
};
