import { useId } from 'react';
import type { Golongan, Participant } from '../types';

export type IdCardHolderRole = 'PESERTA' | 'ORANG TUA';

export interface IdCardColorTheme {
  golongan: Golongan;
  label: string;
  colorName: string;
  gradStart: string;
  gradMid: string;
  gradEnd: string;
  waveLight: string;
  waveDark: string;
  accentCorner: string;
  headerText: string;
  headerSubtext: string;
  eyebrowText: string;
  emblemColor: string;
  footerLabelColor: string;
  swatchBg: string;
}

export const ID_CARD_THEMES: Record<Golongan, IdCardColorTheme> = {
  Siaga: {
    golongan: 'Siaga',
    label: 'Golongan Siaga',
    colorName: 'Hijau',
    gradStart: '#239B16',
    gradMid: '#48C123',
    gradEnd: '#7CE043',
    waveLight: '#9BE864',
    waveDark: '#2E9F19',
    accentCorner: '#2563EB',
    headerText: '#FFFFFF',
    headerSubtext: '#F0FDF4',
    eyebrowText: '#0F172A',
    emblemColor: '#111827',
    footerLabelColor: '#14532D',
    swatchBg: '#39B51F',
  },
  Penggalang: {
    golongan: 'Penggalang',
    label: 'Golongan Penggalang',
    colorName: 'Merah',
    gradStart: '#991B1B',
    gradMid: '#DC2626',
    gradEnd: '#EF4444',
    waveLight: '#FCA5A5',
    waveDark: '#B91C1C',
    accentCorner: '#7F1D1D',
    headerText: '#FFFFFF',
    headerSubtext: '#FEF2F2',
    eyebrowText: '#FFFFFF',
    emblemColor: '#FFFFFF',
    footerLabelColor: '#7F1D1D',
    swatchBg: '#DC2626',
  },
  Penegak: {
    golongan: 'Penegak',
    label: 'Golongan Penegak',
    colorName: 'Kuning',
    gradStart: '#CA8A04',
    gradMid: '#EAB308',
    gradEnd: '#FDE047',
    waveLight: '#FEF08A',
    waveDark: '#CA8A04',
    accentCorner: '#A16207',
    headerText: '#1C1917',
    headerSubtext: '#292524',
    eyebrowText: '#1C1917',
    emblemColor: '#1C1917',
    footerLabelColor: '#713F12',
    swatchBg: '#EAB308',
  },
  Pandega: {
    golongan: 'Pandega',
    label: 'Golongan Pandega',
    colorName: 'Coklat Tua',
    gradStart: '#3B2314',
    gradMid: '#5C3A21',
    gradEnd: '#7C4D2B',
    waveLight: '#A47148',
    waveDark: '#4A2B16',
    accentCorner: '#29170C',
    headerText: '#FFFFFF',
    headerSubtext: '#FEF3C7',
    eyebrowText: '#FDE68A',
    emblemColor: '#FFFFFF',
    footerLabelColor: '#3B2314',
    swatchBg: '#5C3A21',
  },
};

export interface SeatAssignment {
  banjar: number;
  saf: string;
}

export function formatSeatCode(
  seat: SeatAssignment,
  withHyphen = true
): string {
  const b = Math.max(1, Math.floor(seat.banjar || 1));
  const s = (seat.saf || 'A').trim().toUpperCase() || 'A';
  return withHyphen ? `${b}-${s}` : `${b}${s}`;
}

export function parseSeatFromText(text?: string): SeatAssignment | null {
  if (!text) return null;
  const cleaned = text.toUpperCase();
  // Match "57-A", "57 A", "57A"
  const numLetter = cleaned.match(/(?:KURSI\s*)?(\d{1,3})\s*[-]?\s*([A-Z])\b/);
  if (numLetter) {
    return {
      banjar: Math.max(1, Number.parseInt(numLetter[1], 10)),
      saf: numLetter[2],
    };
  }
  // Match "A-01", "B-14", "D-08"
  const letterNum = cleaned.match(/(?:KURSI\s*)?([A-Z])\s*[-]?\s*(\d{1,3})\b/);
  if (letterNum) {
    return {
      banjar: Math.max(1, Number.parseInt(letterNum[2], 10)),
      saf: letterNum[1],
    };
  }
  return null;
}

export function indexToSafLetter(index: number): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (index < 0) return 'A';
  if (index < 26) return alphabet[index];
  const first = Math.floor(index / 26) - 1;
  const second = index % 26;
  return `${alphabet[first % 26]}${alphabet[second]}`;
}

function TunasKelapaMark({ color, className = 'w-6 h-8' }: { color: string; className?: string }) {
  const isWhiteMark = color.toUpperCase() === '#FFFFFF' || color.toUpperCase() === '#FFF';
  return (
    <img
      src="/assets/aistudio/Kelapa_a21613b2.JPG"
      alt="Logo Tunas Kelapa"
      className={`${className} object-contain select-none pointer-events-none ${
        isWhiteMark
          ? 'invert contrast-[1.6] brightness-[1.08] mix-blend-screen'
          : 'contrast-[1.6] brightness-[1.05] mix-blend-multiply'
      }`}
    />
  );
}

interface PelantikanIdCardProps {
  participant: Participant;
  holderRole: IdCardHolderRole;
  seat?: SeatAssignment | null;
  fallbackCode?: string;
  withHyphen?: boolean;
  organizationShortName?: string;
  compactForSheet?: boolean;
}

export function PelantikanIdCard({
  participant,
  holderRole,
  seat = null,
  fallbackCode = '',
  withHyphen = false,
  organizationShortName = 'Kwartir Cabang Bojonegoro',
  compactForSheet = false,
}: PelantikanIdCardProps) {
  const theme = ID_CARD_THEMES[participant.golongan];
  const seatCode = seat
    ? formatSeatCode(seat, withHyphen)
    : fallbackCode.trim()
      ? fallbackCode.trim()
      : '';
  const rawId = useId();
  const gradId = `idg-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const isLongCode = seatCode.length >= 5;

  return (
    <article
      className={`id-card-item isolate relative flex flex-col justify-between overflow-hidden bg-white select-none ${
        compactForSheet
          ? 'w-full h-full border border-dashed border-stone-400'
          : 'w-[280px] sm:w-[300px] aspect-[210/303] border border-stone-300 shadow-md'
      }`}
      style={{
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
      aria-label={`ID Card Pelantikan ${holderRole} ${participant.namaLengkap} ${seatCode || 'belum bernomor'}`}
    >
      {/* Background SVG matching reference PDF */}
      <svg
        viewBox="0 0 300 432"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={theme.gradStart} />
            <stop offset="60%" stopColor={theme.gradMid} />
            <stop offset="100%" stopColor={theme.gradEnd} />
          </linearGradient>
        </defs>

        {/* White base */}
        <rect x="0" y="0" width="300" height="432" fill="#FFFFFF" />

        {/* Top color band */}
        <path
          d="M0 0 H300 V192 Q220 220 150 202 Q75 184 0 218 Z"
          fill={`url(#${gradId})`}
        />

        {/* Soft wave overlay right */}
        <path
          d="M150 185 Q225 162 300 182 V222 Q225 232 150 208 Z"
          fill={theme.waveLight}
          opacity="0.45"
        />

        {/* Side geometric accents (subtle like reference PDF) */}
        <polygon points="0,196 34,218 0,240" fill={theme.accentCorner} opacity="0.22" />
        <polygon points="300,236 266,260 300,276" fill={theme.accentCorner} opacity="0.22" />

        {/* Bottom subtle wave */}
        <path
          d="M0 392 Q85 418 175 398 Q245 384 300 400 V432 H0 Z"
          fill={`url(#${gradId})`}
          opacity="0.78"
        />
        <path
          d="M0 412 Q95 392 195 414 Q255 426 300 406 V432 H0 Z"
          fill={theme.waveLight}
          opacity="0.55"
        />
      </svg>

      {/* Card Content — no z-index stacking context so Tunas Kelapa logo blends cleanly onto header color */}
      <div className="relative flex flex-col justify-between h-full px-[7%] pt-[5.5%] pb-[4.5%]">
        {/* Header */}
        <header className="flex flex-col items-center text-center leading-tight">
          <TunasKelapaMark
            color={theme.emblemColor}
            className={compactForSheet ? 'w-[22px] h-[28px] mb-1' : 'w-[34px] h-[44px] mb-1.5'}
          />
          <div
            className={`font-bold uppercase tracking-[0.08em] ${
              compactForSheet ? 'text-[7px]' : 'text-[10px]'
            }`}
            style={{ color: theme.eyebrowText }}
          >
            Pelantikan
          </div>
          <div
            className={`font-extrabold uppercase tracking-[-0.02em] leading-[1.02] mt-0.5 ${
              compactForSheet ? 'text-[16px]' : 'text-[24px] sm:text-[26px]'
            }`}
            style={{
              color: theme.headerText,
              fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
              textShadow:
                theme.headerText === '#FFFFFF'
                  ? '0 1px 2px rgba(0,0,0,0.18)'
                  : 'none',
            }}
          >
            Pramuka Garuda
          </div>
          <div
            className={`font-semibold mt-0.5 truncate max-w-full ${
              compactForSheet ? 'text-[7.5px]' : 'text-[11px]'
            }`}
            style={{ color: theme.headerSubtext }}
          >
            {organizationShortName}
          </div>
        </header>

        {/* Center Seat Code Box */}
        <div
          className={`flex-1 flex flex-col items-center justify-center bg-[#D6DBE3] rounded-[12px] border border-white/70 my-[4%] px-2 text-center shadow-inner ${
            compactForSheet ? 'py-2 rounded-[8px]' : 'py-5'
          }`}
        >
          <div
            className={`font-extrabold tracking-[-0.04em] leading-none tabular-nums ${
              seatCode ? 'text-black' : 'text-stone-400'
            } ${
              compactForSheet
                ? isLongCode
                  ? 'text-[34px]'
                  : 'text-[40px]'
                : isLongCode
                  ? 'text-[54px] sm:text-[58px]'
                  : 'text-[64px] sm:text-[68px]'
            }`}
            style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' }}
          >
            {seatCode || '—'}
          </div>
          {!seatCode && (
            <div className={compactForSheet ? 'text-[6px] text-stone-500 mt-0.5' : 'text-[9px] text-stone-500 mt-1'}>
              Isi di Data Peserta
            </div>
          )}

          <div
            className={`mt-1.5 border-t border-black/10 pt-1.5 w-full ${
              compactForSheet ? 'space-y-0.5' : 'space-y-1 mt-3 pt-2.5'
            }`}
          >
            <div
              className={`font-bold text-stone-900 leading-tight line-clamp-2 ${
                compactForSheet ? 'text-[7.5px]' : 'text-[11px]'
              }`}
            >
              {holderRole === 'ORANG TUA'
                ? `Ortu/Wali: ${participant.namaLengkap}`
                : participant.namaLengkap}
            </div>
            <div
              className={`text-stone-700 leading-tight truncate ${
                compactForSheet ? 'text-[6.2px]' : 'text-[9.5px]'
              }`}
            >
              {participant.namaPangkalan} · {participant.kwarran}
            </div>
            <div
              className={`font-mono text-stone-600 tabular-nums ${
                compactForSheet ? 'text-[5.8px]' : 'text-[8.5px]'
              }`}
            >
              {participant.noRegistrasi}
            </div>
          </div>
        </div>

        {/* Footer Holder Role & Golongan */}
        <footer className="text-center leading-tight pb-[2%]">
          <div
            className={`font-extrabold uppercase tracking-[0.04em] text-black ${
              compactForSheet
                ? holderRole === 'ORANG TUA'
                  ? 'text-[12px]'
                  : 'text-[14px]'
                : holderRole === 'ORANG TUA'
                  ? 'text-[19px]'
                  : 'text-[22px]'
            }`}
            style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' }}
          >
            {holderRole}
          </div>
          <div
            className={`font-bold mt-0.5 ${
              compactForSheet ? 'text-[7.5px]' : 'text-[11px]'
            }`}
            style={{ color: theme.footerLabelColor }}
          >
            {theme.label}
          </div>
        </footer>
      </div>
    </article>
  );
}
