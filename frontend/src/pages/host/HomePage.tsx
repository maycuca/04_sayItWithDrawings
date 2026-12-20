import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock,
  Paintbrush,
  Palette,
  Play,
  Settings,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { restClient } from '../../api/restClient';
import { BrandLogo } from '../../components/BrandLogo';
import { FestiveBackground } from '../../components/FestiveBackground';
import type { AppSettings, NetworkInfo } from '../../types/game';
import { DEFAULT_SETTINGS } from '../../utils/settingsValidation';
import { saveHostSession } from '../../utils/storage';
import { SettingsModal } from './SettingsModal';

export function HomePage() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [creatingGame, setCreatingGame] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void restClient
      .getSettings()
      .then((data) => {
        if (active) setSettings(data);
      })
      .catch(() => {
        // Keep defaults if backend is still starting up
      });

    void restClient
      .getNetworkInfo()
      .then((info) => {
        if (active) setNetworkInfo(info);
      })
      .catch(() => {
        // Optional network info
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSaveSettings = async (updated: AppSettings) => {
    const saved = await restClient.updateSettings(updated);
    setSettings(saved);
  };

  const handleStartNewGame = async () => {
    setCreatingGame(true);
    setErrorMessage(null);
    try {
      const created = await restClient.createGame();
      saveHostSession({
        roomCode: created.roomCode,
        hostToken: created.hostToken,
      });
      navigate(`/host/${created.roomCode}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'No se pudo conectar con el servidor. Verifica que el backend esté corriendo.'
      );
    } finally {
      setCreatingGame(false);
    }
  };

  return (
    <FestiveBackground>
      {/* Animated Sweeping Brushstrokes Canvas Stage behind the Home Hero */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full opacity-55"
        >
          {/* Sweeping orange-coral brush ribbon */}
          <path
            d="M-60 220 C210 90, 440 310, 740 170 C1030 35, 1260 230, 1510 120"
            fill="none"
            stroke="#FF8A00"
            strokeWidth="22"
            strokeLinecap="round"
            strokeOpacity="0.28"
            className="animate-draw-stroke"
          />
          {/* Sweeping turquoise watercolor stroke */}
          <path
            d="M1500 660 C1210 530, 960 770, 660 650 C380 535, 190 730, -60 610"
            fill="none"
            stroke="#00B4D8"
            strokeWidth="26"
            strokeLinecap="round"
            strokeOpacity="0.26"
            className="animate-draw-stroke"
            style={{ animationDelay: '0.35s' }}
          />
          {/* Playful magenta paint loop */}
          <path
            d="M-40 480 C180 390, 320 560, 520 430"
            fill="none"
            stroke="#FF3D7F"
            strokeWidth="14"
            strokeLinecap="round"
            strokeOpacity="0.24"
            className="animate-draw-stroke"
            style={{ animationDelay: '0.65s' }}
          />
          {/* Playful sunny yellow accent stroke */}
          <path
            d="M960 390 C1140 290, 1300 470, 1500 350"
            fill="none"
            stroke="#FACC15"
            strokeWidth="18"
            strokeLinecap="round"
            strokeOpacity="0.38"
            className="animate-draw-stroke"
            style={{ animationDelay: '0.85s' }}
          />
        </svg>

        {/* Animated floating paintbrush & palette props on sides (desktop/tablet) */}
        <div className="animate-brush-paint absolute top-[22%] left-[7%] hidden lg:flex">
          <div className="flex h-16 w-16 -rotate-12 items-center justify-center rounded-3xl border-[3px] border-[#1E1B4B] bg-[#FFF0D6] text-[#FF8A00] shadow-[0_5px_0_#1E1B4B]">
            <Paintbrush className="h-9 w-9" />
          </div>
        </div>

        <div
          className="animate-paint-orbit absolute top-[26%] right-[7%] hidden lg:flex"
          style={{ animationDelay: '0.9s' }}
        >
          <div className="flex h-16 w-16 rotate-12 items-center justify-center rounded-3xl border-[3px] border-[#1E1B4B] bg-[#DFF8FF] text-[#00B4D8] shadow-[0_5px_0_#1E1B4B]">
            <Palette className="h-9 w-9" />
          </div>
        </div>
      </div>

      <main className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-7 px-6 py-10">
        <div className="animate-pop-in">
          <BrandLogo size="lg" />
        </div>

        {/* Active Settings Summary Pill */}
        <div
          data-testid="active-settings-pill"
          className="sticker-card-sm animate-pop-in flex flex-wrap items-center justify-center gap-3 px-5 py-3 text-sm font-extrabold text-[#1E1B4B] sm:gap-5 sm:text-base"
          style={{ animationDelay: '120ms' }}
        >
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-5 w-5 text-[#FF5A5F]" />
            <span>{settings.turnDurationSeconds} seg por turno</span>
          </span>
          <span className="text-[#1E1B4B]/25">·</span>
          <span className="inline-flex items-center gap-1.5">
            <Trophy className="h-5 w-5 text-[#FF8A00]" />
            <span>
              {settings.maxRounds} {settings.maxRounds === 1 ? 'ronda' : 'rondas'}
            </span>
          </span>
          <span className="text-[#1E1B4B]/25">·</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-[#B85800]">☀️ {settings.team1Name}</span>
            <span className="text-[#1E1B4B]/40">vs</span>
            <span className="text-[#006B84]">🌊 {settings.team2Name}</span>
          </span>
          <span className="text-[#1E1B4B]/25">·</span>
          <span className="inline-flex items-center gap-1 text-[#1E1B4B]/75">
            {settings.soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#22C55E]" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-400" />
            )}
            <span>{settings.soundEnabled ? 'Sonido ON' : 'Silencio'}</span>
          </span>
        </div>

        {/* Main Hand-Painted Brushstroke Action Buttons */}
        <div
          className="animate-pop-in flex flex-col items-center gap-4 sm:flex-row"
          style={{ animationDelay: '220ms' }}
        >
          <button
            type="button"
            disabled={creatingGame}
            onClick={() => void handleStartNewGame()}
            className="sticker-btn animate-hero-cta inline-flex items-center gap-3 bg-gradient-to-r from-[#FF5A5F] via-[#FF3D7F] to-[#FF8A00] px-11 py-5 font-display text-3xl font-bold text-white disabled:opacity-60"
          >
            <Play className="h-8 w-8 fill-white" />
            <span>{creatingGame ? 'Creando sala...' : '¡Empezar!'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="sticker-btn inline-flex items-center gap-2.5 bg-[#FFFDF7] px-8 py-5 font-display text-xl font-bold text-[#1E1B4B] hover:bg-[#FFF0D6]"
          >
            <Settings className="h-6 w-6 text-[#FF8A00]" />
            <span>Configuración</span>
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="sticker-card-sm border-[#EF4444] bg-red-50 px-5 py-3 text-center text-sm font-bold text-[#EF4444]"
          >
            {errorMessage}
          </div>
        )}

        {/* Friendly Artist Studio Quick How-To-Play strip */}
        <div
          className="animate-pop-in mt-3 grid w-full max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3"
          style={{ animationDelay: '320ms' }}
        >
          <div className="sticker-card-sm bg-white/90 p-4 text-center transition-transform hover:-translate-y-1">
            <span className="font-display text-2xl">📱</span>
            <h3 className="mt-1 font-display text-base font-bold text-[#1E1B4B]">1. Escanea el QR</h3>
            <p className="mt-0.5 text-xs font-bold text-[#1E1B4B]/65">
              Cada artista entra desde su celular y elige su equipo.
            </p>
          </div>
          <div className="sticker-card-sm bg-white/90 p-4 text-center transition-transform hover:-translate-y-1">
            <span className="font-display text-2xl">🖌️</span>
            <h3 className="mt-1 font-display text-base font-bold text-[#1E1B4B]">2. Pinta en tu caballete</h3>
            <p className="mt-0.5 text-xs font-bold text-[#1E1B4B]/65">
              Cada pincelada aparece al instante en el lienzo principal.
            </p>
          </div>
          <div className="sticker-card-sm bg-white/90 p-4 text-center transition-transform hover:-translate-y-1">
            <span className="font-display text-2xl">
              <Sparkles className="mx-auto h-6 w-6 text-[#FF8A00]" />
            </span>
            <h3 className="mt-1 font-display text-base font-bold text-[#1E1B4B]">3. ¡Adivina y suma!</h3>
            <p className="mt-0.5 text-xs font-bold text-[#1E1B4B]/65">
              Adivinen antes de que acabe el reloj y el siguiente turno arranca solo.
            </p>
          </div>
        </div>
      </main>

      <SettingsModal
        isOpen={isSettingsOpen}
        initialSettings={settings}
        networkInfo={networkInfo}
        onClose={() => setIsSettingsOpen(false)}
        onSave={handleSaveSettings}
      />
    </FestiveBackground>
  );
}
