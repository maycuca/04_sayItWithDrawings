import { Clock } from 'lucide-react';

interface TimerBadgeProps {
  remainingSeconds: number;
  totalSeconds?: number;
  isActive?: boolean;
  size?: 'sm' | 'lg';
}

export function TimerBadge({
  remainingSeconds,
  totalSeconds = 60,
  isActive = true,
  size = 'lg',
}: TimerBadgeProps) {
  const safeRemaining = Math.max(0, Math.ceil(remainingSeconds));
  const isUrgent = isActive && safeRemaining > 0 && safeRemaining <= 10;
  const isExpired = isActive && safeRemaining === 0;
  const ratio = totalSeconds > 0 ? Math.min(1, safeRemaining / totalSeconds) : 0;

  if (size === 'sm') {
    return (
      <div
        data-testid="timer-badge"
        className={`brush-outline-round inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1 font-display text-lg font-bold tabular-nums shadow-[0_3px_0_#1E1B4B] transition-colors ${
          isExpired
            ? 'bg-slate-200 text-slate-500'
            : isUrgent
              ? 'animate-urgent-pulse bg-[#EF4444] text-white'
              : 'bg-white text-[#1E1B4B]'
        }`}
      >
        <Clock className="h-4 w-4" />
        <span>{safeRemaining}s</span>
      </div>
    );
  }

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - ratio);

  return (
    <div
      data-testid="timer-badge"
      className={`brush-outline-round relative flex h-24 w-24 items-center justify-center rounded-full border-[3px] shadow-[0_5px_0_#1E1B4B] transition-colors ${
        isExpired
          ? 'bg-slate-200 text-slate-500'
          : isUrgent
            ? 'animate-urgent-pulse bg-[#EF4444] text-white'
            : 'bg-white text-[#1E1B4B]'
      }`}
    >
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
        viewBox="0 0 84 84"
        aria-hidden="true"
      >
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          stroke={isUrgent ? 'rgba(255,255,255,0.25)' : 'rgba(30,27,75,0.08)'}
          strokeWidth="6"
        />
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          stroke={isUrgent ? '#FFFFFF' : isExpired ? '#94A3B8' : '#FF5A5F'}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: 'stroke-dashoffset 0.35s linear' }}
        />
      </svg>

      <div className="relative flex flex-col items-center leading-none">
        <span className="font-display text-3xl font-bold tabular-nums">{safeRemaining}</span>
        <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-75">seg</span>
      </div>
    </div>
  );
}
