import { useState, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { evaluatePasswordStrength } from '../utils/validation';

interface PasswordFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  leftIcon?: ReactNode;
  showStrength?: boolean;
  className?: string;
  ariaInvalid?: boolean;
}

export function PasswordField({
  id,
  value,
  onChange,
  placeholder = 'Enter password',
  autoComplete,
  leftIcon,
  showStrength = false,
  className = '',
  ariaInvalid,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const strength = showStrength ? evaluatePasswordStrength(value) : null;

  const activeBarColor =
    strength?.level === 'strong'
      ? 'bg-emerald-600'
      : strength?.level === 'good'
      ? 'bg-blue-600'
      : strength?.level === 'fair'
      ? 'bg-amber-500'
      : 'bg-red-500';

  const labelColor =
    strength?.level === 'strong'
      ? 'text-emerald-700 dark:text-emerald-400'
      : strength?.level === 'good'
      ? 'text-blue-700 dark:text-blue-400'
      : strength?.level === 'fair'
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-red-600 dark:text-red-400';

  return (
    <div className="space-y-1.5">
      <div className="relative">
        {leftIcon && (
          <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
            {leftIcon}
          </div>
        )}
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={ariaInvalid}
          className={`w-full min-h-[44px] ${leftIcon ? 'pl-10' : 'pl-3.5'} pr-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-700 ${className}`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          title={visible ? 'Hide password' : 'Show password'}
          className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800"
        >
          {visible ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
        </button>
      </div>

      {showStrength && strength && value.length > 0 && (
        <div className="space-y-1" data-testid={`${id}-strength`}>
          <div className="grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((step) => (
              <div
                key={step}
                className={`h-1.5 rounded-full transition-colors ${
                  strength.score >= step ? activeBarColor : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className={`font-semibold ${labelColor}`}>
              Strength: {strength.label}
            </span>
            <span className={strength.meetsMinLength ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}>
              {strength.meetsMinLength ? '8+ chars ✓' : 'Min 8 characters'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
