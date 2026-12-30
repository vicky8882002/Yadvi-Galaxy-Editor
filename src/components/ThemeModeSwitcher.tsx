import React from 'react';
import { Sun, Moon, Sunset } from 'lucide-react';

export type ThemeMode = 'light' | 'dim' | 'dark';

interface ThemeModeSwitcherProps {
  mode: ThemeMode;
  onChange: (mode: ThemeMode) => void;
  size?: 'xs' | 'sm';
  showLabels?: boolean;
  fullWidth?: boolean;
  className?: string;
}

const OPTIONS: Array<{
  id: ThemeMode;
  label: string;
  shortLabel: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'light', label: 'Light', shortLabel: 'Light', title: 'Light mode', icon: Sun },
  { id: 'dim', label: 'Dim', shortLabel: 'Dim', title: 'Dim light mode (soft contrast)', icon: Sunset },
  { id: 'dark', label: 'Dark', shortLabel: 'Dark', title: 'Dark mode', icon: Moon },
];

export const ThemeModeSwitcher: React.FC<ThemeModeSwitcherProps> = ({
  mode,
  onChange,
  size = 'xs',
  showLabels = true,
  fullWidth = false,
  className = '',
}) => {
  const pad = size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-2 py-1 text-[11px]';
  const iconSize = size === 'sm' ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5';

  return (
    <div
      role="group"
      aria-label="Theme mode"
      className={`inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 gap-0.5 shrink-0 ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            title={opt.title}
            aria-label={opt.title}
            aria-pressed={active}
            className={`inline-flex items-center justify-center gap-1 rounded-md font-medium whitespace-nowrap transition-colors cursor-pointer ${
              fullWidth ? 'flex-1 min-h-[38px]' : ''
            } ${pad} ${
              active
                ? opt.id === 'dim'
                  ? 'bg-amber-50 dark:bg-slate-700 text-amber-800 dark:text-amber-200 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Icon className={iconSize} />
            {showLabels && <span>{opt.shortLabel}</span>}
          </button>
        );
      })}
    </div>
  );
};
