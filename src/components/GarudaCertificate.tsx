import { useMemo } from 'react';
import {
  buildCertificateVerifyUrl,
  CERTIFICATE_THEMES,
  formatDefaultCertificateNumber,
} from '../lib/certificateVerify';
import type { AppSettings, Participant } from '../types';
import { RealQrCode } from './RealQrCode';

interface GarudaCertificateProps {
  participant: Participant;
  appSettings?: AppSettings;
  defaultPelantikanDate?: string;
  ketuaName?: string;
}

function formatTanggalSertifikat(dateStr?: string) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function InterlockingCorner({
  color,
  position,
}: {
  color: string;
  position: 'tl' | 'tr' | 'bl' | 'br';
}) {
  const transform =
    position === 'tl'
      ? ''
      : position === 'tr'
        ? 'scale(-1, 1)'
        : position === 'bl'
          ? 'scale(1, -1)'
          : 'scale(-1, -1)';

  return (
    <svg
      viewBox="0 0 64 64"
      className={`w-11 h-11 sm:w-14 sm:h-14 pointer-events-none select-none shrink-0 absolute ${
        position === 'tl'
          ? 'top-0 left-0'
          : position === 'tr'
            ? 'top-0 right-0'
            : position === 'bl'
              ? 'bottom-0 left-0'
              : 'bottom-0 right-0'
      }`}
      style={{ transform }}
      aria-hidden="true"
    >
      {/* Solid white mask behind interlocking corner so lines connect crisply */}
      <rect x="0" y="0" width="64" height="64" fill="#FFFFFF" />
      {/* Outer thick L bar */}
      <path
        d="M12 64 V12 H64"
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeLinejoin="miter"
      />
      {/* Inner thinner L bar */}
      <path
        d="M24 64 V24 H64"
        fill="none"
        stroke={color}
        strokeWidth="3"
        strokeLinejoin="miter"
      />
      {/* Interlocking square loops matching uploaded Bojonegoro certificate frame */}
      <rect
        x="4"
        y="4"
        width="18"
        height="18"
        fill="none"
        stroke={color}
        strokeWidth="4"
      />
      <rect
        x="4"
        y="26"
        width="14"
        height="14"
        fill="none"
        stroke={color}
        strokeWidth="3.5"
      />
      <rect
        x="26"
        y="4"
        width="14"
        height="14"
        fill="none"
        stroke={color}
        strokeWidth="3.5"
      />
    </svg>
  );
}

export function GarudaCertificate({
  participant,
  appSettings,
  defaultPelantikanDate,
  ketuaName = 'Dra. Hj. Nurul Azizah, MM',
}: GarudaCertificateProps) {
  const theme = CERTIFICATE_THEMES[participant.golongan];
  const isOfficial = participant.status === 'dilantik';
  const effectivePelantikanDate =
    (participant.tanggalPelantikan && participant.tanggalPelantikan.trim()) ||
    (defaultPelantikanDate && defaultPelantikanDate.trim()) ||
    '';
  const nomorSertifikat = formatDefaultCertificateNumber(participant);
  const qrPayload = buildCertificateVerifyUrl(participant.noRegistrasi);
  const orgUpper = (
    appSettings?.organizationName || 'Kwartir Cabang Gerakan Pramuka Bojonegoro'
  ).toUpperCase();

  // Subtle repeated watermark lines matching reference template
  const watermarkRows = useMemo(() => {
    const line = Array.from({ length: 4 })
      .map(() => orgUpper)
      .join('   ');
    return Array.from({ length: 46 }).map((_, i) => ({ id: i, text: line }));
  }, [orgUpper]);

  const birthLine = [
    participant.tempatLahir?.trim(),
    participant.tanggalLahir ? formatTanggalSertifikat(participant.tanggalLahir) : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <article
      className="certificate-print-sheet print-area-clean relative w-full max-w-[740px] aspect-[210/297] bg-white shadow-md overflow-hidden select-none text-stone-900"
      style={{
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
      aria-label={`Sertifikat Pramuka ${participant.golongan} Garuda - ${participant.namaLengkap}`}
    >
      {/* Subtle repeated watermark across full background */}
      <div
        className="absolute inset-4 overflow-hidden pointer-events-none select-none flex flex-col justify-between leading-[1.45] z-0"
        aria-hidden="true"
      >
        {watermarkRows.map((row) => (
          <div
            key={row.id}
            className="whitespace-nowrap font-bold tracking-[0.06em] text-[7.2px] sm:text-[8px]"
            style={{ color: theme.watermarkColor }}
          >
            {row.text}
          </div>
        ))}
      </div>

      {/* Double Geometric Frame matching Kwarcab Bojonegoro reference PNGs */}
      <div className="absolute inset-[14px] sm:inset-[18px] pointer-events-none z-10">
        {/* Outer thick border */}
        <div
          className="absolute inset-[10px] sm:inset-[12px]"
          style={{ border: `4.5px solid ${theme.primary}` }}
        />
        {/* Inner thin border */}
        <div
          className="absolute inset-[20px] sm:inset-[24px]"
          style={{ border: `2.5px solid ${theme.primary}` }}
        />
        {/* Interlocking decorative corner squares */}
        <InterlockingCorner color={theme.primary} position="tl" />
        <InterlockingCorner color={theme.primary} position="tr" />
        <InterlockingCorner color={theme.primary} position="bl" />
        <InterlockingCorner color={theme.primary} position="br" />
      </div>

      {/* Certificate Inner Content */}
      <div className="relative z-20 h-full w-full flex flex-col justify-between px-[58px] sm:px-[76px] pt-[54px] sm:pt-[70px] pb-[48px] sm:pb-[64px] text-center">
        {/* Top Emblem + Organization Header + SERTIFIKAT + Golongan */}
        <header className="flex flex-col items-center">
          <img
            src="/assets/aistudio/Kelapa_a21613b2.JPG"
            alt="Logo Tunas Kelapa"
            className="w-11 h-14 sm:w-14 sm:h-[70px] object-contain mix-blend-multiply contrast-[1.6] brightness-[1.05] mb-2 sm:mb-3"
          />

          <div className="text-[12px] sm:text-[15px] font-bold tracking-[0.04em] text-black leading-snug uppercase">
            Kwartir Cabang
            <br />
            Gerakan Pramuka Bojonegoro
          </div>

          <h2
            className="mt-2 sm:mt-3 text-[44px] sm:text-[64px] font-extrabold leading-none tracking-[0.06em]"
            style={{
              color: theme.primary,
              fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
            }}
          >
            SERTIFIKAT
          </h2>

          <div
            className="mt-1.5 sm:mt-2 text-[14px] sm:text-[21px] font-extrabold tracking-[0.09em] uppercase"
            style={{
              color: participant.golongan === 'Penegak' ? '#1C1917' : '#111827',
              fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
            }}
          >
            {theme.subtitle}
          </div>

          <div className="mt-2.5 sm:mt-3.5 text-[11px] sm:text-[14px] font-bold text-black tabular-nums">
            Nomor : <span className="font-mono tracking-tight">{nomorSertifikat}</span>
            {!isOfficial && (
              <span
                className="ml-1.5 inline-block px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide border rounded"
                style={{
                  color: theme.textAccent,
                  borderColor: theme.softBorder,
                  backgroundColor: theme.softBg,
                }}
              >
                Draf
              </span>
            )}
          </div>
        </header>

        {/* Body Text & Recipient Details */}
        <section className="flex flex-col items-center justify-center my-2 sm:my-4 space-y-2.5 sm:space-y-4">
          <p className="text-[11px] sm:text-[14px] leading-relaxed text-black max-w-[95%]">
            Kwartir Cabang Gerakan Pramuka Bojonegoro menganugerahkan tanda kecakapan
            <br className="hidden sm:inline" /> Pramuka Garuda kepada :
          </p>

          <div className="py-1.5 sm:py-2.5 px-3 w-full">
            <div
              className="text-[22px] sm:text-[32px] font-extrabold tracking-tight leading-tight text-black break-words"
              style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' }}
            >
              {participant.namaLengkap}
            </div>
            <div
              className="mx-auto mt-1.5 h-[2px] w-3/4 max-w-[360px]"
              style={{ backgroundColor: theme.primary }}
            />
            <div className="mt-2 sm:mt-2.5 text-[10px] sm:text-[12px] text-stone-800 leading-relaxed space-y-0.5">
              {birthLine && (
                <div>
                  Tempat, Tgl. Lahir: <span className="font-semibold">{birthLine}</span>
                </div>
              )}
              <div>
                Gudep <span className="font-mono font-semibold">{participant.gudepNomor}</span> ·{' '}
                <span className="font-semibold">{participant.namaPangkalan}</span> · Kwartir Ranting{' '}
                <span className="font-semibold">{participant.kwarran}</span>
              </div>
              <div className="font-mono text-[9.5px] sm:text-[11px] text-stone-600 tabular-nums">
                No. Reg: {participant.noRegistrasi}
                {participant.ntaKta ? ` · NTA: ${participant.ntaKta}` : ''}
              </div>
            </div>
          </div>

          <div className="space-y-2 sm:space-y-3 text-[10.5px] sm:text-[13.5px] leading-[1.6] text-black max-w-[96%]">
            <p>
              yang telah berhasil dengan baik memenuhi persyaratan Pramuka Garuda sesuai
              <br className="hidden sm:inline" /> dengan surat keputusan Kwartir Nasional Gerakan
              Pramuka
              <br />
              <strong className="font-bold">Nomor 038 Tahun 2017</strong>
            </p>
            <p>
              Selanjutnya berhak menggunakan tanda Pramuka Garuda
              <br className="hidden sm:inline" /> sesuai ketentuan melaksanakan Satya Darma Pramuka,
              <br className="hidden sm:inline" /> mampu menjadi teladan meningkatkan Pramuka di
              Gugusdepannya.
            </p>
          </div>
        </section>

        {/* Footer: Real Scannable QR Verification + Signature Block */}
        <footer className="grid grid-cols-12 items-end gap-2 pt-2">
          {/* QR Code Verifikasi Keaslian */}
          <div className="col-span-5 flex flex-col items-start text-left gap-1">
            <div className="p-1 bg-white rounded-sm shadow-xs border" style={{ borderColor: theme.softBorder }}>
              <RealQrCode
                value={qrPayload}
                size={76}
                darkColor={participant.golongan === 'Penegak' ? '#1C1917' : theme.primary}
                alt={`QR Verifikasi Keaslian ${participant.noRegistrasi}`}
                className="border-0 p-0"
              />
            </div>
            <div className="leading-tight">
              <div
                className="text-[8.5px] sm:text-[10px] font-bold uppercase tracking-[0.06em]"
                style={{ color: theme.textAccent }}
              >
                Scan Verifikasi Keaslian
              </div>
              <div className="font-mono text-[8px] sm:text-[9.5px] text-stone-700 tabular-nums">
                {participant.noRegistrasi}
              </div>
              <div className="text-[7.5px] sm:text-[8.5px] text-stone-500">
                {isOfficial
                  ? 'Resmi Dilantik · Terverifikasi'
                  : 'Draf Pra-Pelantikan'}
                {participant.nomorSk ? ` · SK ${participant.nomorSk}` : ''}
              </div>
            </div>
          </div>

          {/* Signature Block matching uploaded Kwarcab Bojonegoro reference PNGs */}
          <div className="col-span-7 relative flex flex-col items-center text-center text-[10.5px] sm:text-[13px] leading-[1.28] text-black pt-0.5">
            {/* Precise stamp & signature overlay (extracted directly from uploaded Kwarcab certificate) */}
            <img
              src="/assets/cert_ttd_stempel_kwarcab.png"
              alt="Stempel dan tanda tangan Ketua Kwartir Cabang Gerakan Pramuka Bojonegoro"
              className="pointer-events-none select-none mix-blend-multiply absolute left-[2%] sm:left-[4%] bottom-[-1%] h-[88%] w-auto max-w-none z-30"
              style={{
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            />
            <div className="relative z-20 whitespace-nowrap">
              Bojonegoro, {formatTanggalSertifikat(effectivePelantikanDate)}
            </div>
            <div className="relative z-20 font-semibold mt-0.5">Kwartir Cabang</div>
            <div className="relative z-20 font-semibold whitespace-nowrap">
              Gerakan Pramuka Bojonegoro
            </div>
            <div className="relative z-20 font-bold">Ketua,</div>
            <div className="h-[60px] sm:h-[86px]" />
            <div
              className="relative z-20 font-bold pb-0.5 px-3 whitespace-nowrap text-[11px] sm:text-[13.5px] min-w-[78%]"
              style={{
                borderBottom: `2px solid ${participant.golongan === 'Penegak' ? '#8A6500' : theme.primary}`,
              }}
            >
              {ketuaName}
            </div>
          </div>
        </footer>
      </div>
    </article>
  );
}
