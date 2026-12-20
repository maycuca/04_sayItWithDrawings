import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Smartphone } from 'lucide-react';

interface QrCardProps {
  roomCode: string;
  joinUrl: string;
}

export function QrCard({ roomCode, joinUrl }: QrCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure on insecure HTTP origins
    }
  };

  return (
    <div
      data-testid="qr-card"
      className="sticker-card flex flex-col items-center gap-4 p-6 text-center"
    >
      <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#1E1B4B] bg-[#FFF0D6] px-4 py-1 text-sm font-extrabold text-[#B85800]">
        <Smartphone className="h-4 w-4" />
        <span>Escanea con tu celular para unirte</span>
      </div>

      {/* Single QR Code */}
      <div
        data-testid="lobby-qr-code"
        className="brush-outline border-[3px] bg-white p-4 shadow-[0_4px_0_#FF5A5F]"
      >
        <QRCodeSVG
          value={joinUrl}
          size={224}
          bgColor="#FFFFFF"
          fgColor="#1E1B4B"
          level="M"
          includeMargin={false}
        />
      </div>

      {/* Room Code */}
      <div className="flex flex-col items-center gap-1">
        <span className="text-xs font-extrabold uppercase tracking-widest text-[#1E1B4B]/60">
          Código de Sala
        </span>
        <div
          data-testid="room-code"
          className="brush-outline-sm border-[3px] bg-[#FACC15] px-6 py-1.5 font-display text-4xl font-bold tracking-[0.2em] text-[#1E1B4B] shadow-[0_4px_0_#1E1B4B]"
        >
          {roomCode}
        </div>
      </div>

      {/* Readable URL + Copy */}
      <div className="flex w-full items-center justify-between gap-2 rounded-xl border-2 border-[#1E1B4B]/20 bg-[#FFF9EC] px-3 py-2 text-left">
        <span
          data-testid="join-url"
          className="truncate font-mono text-xs font-bold text-[#1E1B4B]/80 sm:text-sm"
        >
          {joinUrl}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border-2 border-[#1E1B4B] bg-white px-2.5 py-1 text-xs font-extrabold text-[#1E1B4B] hover:bg-[#FFF0D6]"
          title="Copiar enlace"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-[#22C55E]" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
      </div>
    </div>
  );
}
