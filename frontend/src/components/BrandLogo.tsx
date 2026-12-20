interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

function ArtistPaletteMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      {/* Wooden artist palette */}
      <path
        d="M58 14 C88 14, 108 36, 106 64 C104 82, 88 86, 79 83 C71 80, 68 88, 72 95 C77 104, 65 110, 52 108 C24 104, 12 80, 14 54 C16 28, 34 14, 58 14 Z"
        fill="#E5B278"
        stroke="#1E1B4B"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      {/* Thumb hole */}
      <circle cx="82" cy="67" r="8" fill="#FAF4E8" stroke="#1E1B4B" strokeWidth="4" />
      {/* Colorful wet paint blobs */}
      <circle cx="40" cy="36" r="9.5" fill="#FF5A5F" stroke="#1E1B4B" strokeWidth="3.2" />
      <circle cx="66" cy="30" r="9" fill="#FACC15" stroke="#1E1B4B" strokeWidth="3.2" />
      <circle cx="88" cy="43" r="8.5" fill="#00B4D8" stroke="#1E1B4B" strokeWidth="3.2" />
      <circle cx="31" cy="60" r="9" fill="#22C55E" stroke="#1E1B4B" strokeWidth="3.2" />
      <circle cx="44" cy="84" r="9" fill="#A855F7" stroke="#1E1B4B" strokeWidth="3.2" />
      {/* Crossed artist paintbrush */}
      <g transform="rotate(-32 64 62)">
        <rect
          x="57"
          y="10"
          width="11"
          height="62"
          rx="5.5"
          fill="#FF8A00"
          stroke="#1E1B4B"
          strokeWidth="4"
        />
        <rect
          x="56"
          y="67"
          width="13"
          height="11"
          rx="2"
          fill="#E2E8F0"
          stroke="#1E1B4B"
          strokeWidth="3.5"
        />
        <path
          d="M57 78 C54 90, 58 100, 63 105 C69 99, 73 89, 68 78 Z"
          fill="#FF3D7F"
          stroke="#1E1B4B"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

const DIBUJOS_LETTERS = [
  { char: 'D', color: '#FF5A5F' },
  { char: 'i', color: '#FF8A00' },
  { char: 'b', color: '#EAB308' },
  { char: 'u', color: '#22C55E' },
  { char: 'j', color: '#00B4D8' },
  { char: 'o', color: '#A855F7' },
  { char: 's', color: '#FF3D7F' },
];

export function BrandLogo({ size = 'lg' }: BrandLogoProps) {
  if (size === 'sm') {
    return (
      <div className="inline-flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#1E1B4B] bg-[#FFF9EC] p-0.5 shadow-[0_3px_0_#1E1B4B]">
          <ArtistPaletteMark className="h-8 w-8" />
        </div>
        <span className="font-display text-xl font-bold tracking-tight text-[#1E1B4B]">
          Dilo con <span className="text-[#FF5A5F]">Dibujos</span>
        </span>
      </div>
    );
  }

  if (size === 'md') {
    return (
      <div className="inline-flex items-center gap-3">
        <div className="flex h-13 w-13 items-center justify-center rounded-2xl border-[3px] border-[#1E1B4B] bg-[#FFF9EC] p-1 shadow-[0_4px_0_#1E1B4B]">
          <ArtistPaletteMark className="h-11 w-11" />
        </div>
        <div className="text-left">
          <h1 className="font-display text-3xl font-bold leading-none text-[#1E1B4B]">
            Dilo con <span className="text-[#FF5A5F]">Dibujos</span>
          </h1>
          <span className="text-xs font-extrabold tracking-wide text-[#8B4F20]">
            Taller de Arte en Vivo
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center gap-4 text-center">
      {/* Animated Floating Painter Emblem + Orbiting Paint Droplets */}
      <div className="relative flex items-center justify-center">
        {/* Orbiting wet paint splashes */}
        <span
          aria-hidden="true"
          className="paint-blob animate-paint-orbit absolute -top-3 -left-8 h-7 w-7 border-2 border-[#1E1B4B] bg-[#FF5A5F]"
          style={{ animationDelay: '0s' }}
        />
        <span
          aria-hidden="true"
          className="paint-blob animate-paint-orbit absolute top-4 -right-10 h-6 w-6 border-2 border-[#1E1B4B] bg-[#00B4D8]"
          style={{ animationDelay: '0.8s' }}
        />
        <span
          aria-hidden="true"
          className="paint-blob animate-paint-orbit absolute -bottom-2 -left-10 h-5 w-5 border-2 border-[#1E1B4B] bg-[#FACC15]"
          style={{ animationDelay: '1.5s' }}
        />
        <span
          aria-hidden="true"
          className="paint-blob animate-paint-orbit absolute -right-7 -bottom-3 h-7 w-7 border-2 border-[#1E1B4B] bg-[#22C55E]"
          style={{ animationDelay: '2.1s' }}
        />

        <div className="animate-float-slow relative flex h-32 w-32 items-center justify-center rounded-[2.25rem] border-4 border-[#1E1B4B] bg-gradient-to-br from-[#FFF9EC] via-[#FFF0D6] to-[#FFE0E6] p-2 shadow-[0_8px_0_#1E1B4B] sm:h-36 sm:w-36">
          <ArtistPaletteMark className="h-28 w-28 drop-shadow-[0_3px_0_rgba(30,27,75,0.18)] sm:h-32 sm:w-32" />
        </div>
      </div>

      <div>
        <h1 className="font-display text-5xl font-bold tracking-tight text-[#1E1B4B] sm:text-7xl">
          Dilo con{' '}
          <span className="relative inline-block">
            <span className="sr-only">Dibujos</span>
            <span aria-hidden="true" className="inline-flex">
              {DIBUJOS_LETTERS.map((item, index) => (
                <span
                  key={`${item.char}-${index}`}
                  className="animate-letter-bounce drop-shadow-[0_3px_0_rgba(30,27,75,0.2)]"
                  style={{
                    color: item.color,
                    animationDelay: `${index * 110}ms`,
                  }}
                >
                  {item.char}
                </span>
              ))}
            </span>
            <svg
              aria-hidden="true"
              viewBox="0 0 240 24"
              className="animate-brush-swipe absolute -bottom-2.5 left-0 -z-10 h-5 w-full"
              preserveAspectRatio="none"
            >
              <path
                d="M4 14 C62 3, 168 4, 236 13 C184 20, 74 22, 4 14 Z"
                fill="#FACC15"
                fillOpacity="0.92"
              />
            </svg>
          </span>
        </h1>
        <p className="mt-3 text-lg font-bold text-[#1E1B4B]/75 sm:text-xl">
          ¡Toma el pincel, pinta en tu caballete y haz que tu equipo adivine!
        </p>
      </div>
    </div>
  );
}
