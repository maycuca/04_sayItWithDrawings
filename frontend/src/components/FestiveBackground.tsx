import type { ReactNode } from 'react';

interface FestiveBackgroundProps {
  children: ReactNode;
  className?: string;
  lockViewport?: boolean;
}

export function FestiveBackground({
  children,
  className = '',
  lockViewport = false,
}: FestiveBackgroundProps) {
  return (
    <div
      className={`festive-bg relative w-full overflow-x-hidden ${
        lockViewport ? 'h-dvh max-h-dvh overflow-hidden' : 'min-h-dvh'
      } ${className}`}
    >
      {/* Artistic paint splashes & studio brushstroke accents in corners */}
      <svg
        aria-hidden="true"
        viewBox="0 0 240 240"
        className="pointer-events-none fixed -top-10 -left-10 h-52 w-52 opacity-40 sm:h-64 sm:w-64"
      >
        <path
          d="M36 96 C14 62, 42 18, 94 26 C138 33, 184 10, 198 54 C210 92, 162 114, 152 152 C142 190, 92 204, 62 174 C36 148, 54 124, 36 96 Z"
          fill="#FF8A00"
          fillOpacity="0.32"
        />
        <circle cx="195" cy="118" r="12" fill="#FF5A5F" fillOpacity="0.36" />
        <circle cx="174" cy="144" r="6" fill="#FACC15" fillOpacity="0.6" />
        <circle cx="48" cy="196" r="8" fill="#FF3D7F" fillOpacity="0.35" />
      </svg>

      <svg
        aria-hidden="true"
        viewBox="0 0 240 240"
        className="pointer-events-none fixed -top-8 -right-10 h-52 w-52 opacity-40 sm:h-64 sm:w-64"
      >
        <path
          d="M52 54 C84 18, 158 14, 194 52 C226 86, 214 152, 168 174 C124 196, 86 160, 56 140 C26 120, 26 84, 52 54 Z"
          fill="#00B4D8"
          fillOpacity="0.3"
        />
        <circle cx="42" cy="176" r="10" fill="#A855F7" fillOpacity="0.32" />
        <circle cx="72" cy="198" r="6" fill="#22C55E" fillOpacity="0.45" />
        <circle cx="204" cy="192" r="9" fill="#FF8A00" fillOpacity="0.35" />
      </svg>

      <svg
        aria-hidden="true"
        viewBox="0 0 260 160"
        className="pointer-events-none fixed -bottom-6 -left-6 h-36 w-56 opacity-35 sm:h-44 sm:w-64"
      >
        <path
          d="M12 118 C48 74, 114 68, 174 86 C214 98, 238 122, 248 144 C180 156, 76 156, 12 146 Z"
          fill="#FF3D7F"
          fillOpacity="0.28"
        />
        <circle cx="198" cy="54" r="9" fill="#FACC15" fillOpacity="0.55" />
        <circle cx="222" cy="70" r="5" fill="#00B4D8" fillOpacity="0.45" />
      </svg>

      <svg
        aria-hidden="true"
        viewBox="0 0 260 160"
        className="pointer-events-none fixed -right-6 -bottom-6 h-36 w-56 opacity-35 sm:h-44 sm:w-64"
      >
        <path
          d="M22 132 C54 88, 130 62, 196 76 C230 84, 248 112, 250 148 C176 154, 88 156, 22 132 Z"
          fill="#FACC15"
          fillOpacity="0.36"
        />
        <circle cx="58" cy="64" r="10" fill="#22C55E" fillOpacity="0.38" />
        <circle cx="34" cy="84" r="5" fill="#FF5A5F" fillOpacity="0.45" />
      </svg>

      <div
        className={`relative z-10 flex flex-col ${
          lockViewport ? 'h-full min-h-0 overflow-hidden' : 'min-h-dvh'
        }`}
      >
        {children}
      </div>
    </div>
  );
}
