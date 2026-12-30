import { useMemo, useState } from 'react';
import { ArrowRight, BarChart3, Table2 } from 'lucide-react';
import { GOLONGAN_ORDER, SOP_DATA } from '../data/sopData';
import type { Golongan, Participant } from '../types';

export interface GenderCount {
  total: number;
  L: number;
  P: number;
}

export interface StageBreakdown {
  pendaftar: GenderCount;
  lolosAdmin: GenderCount;
  lolosWawancara: GenderCount;
  lulusGaruda: GenderCount;
  dilantik: GenderCount;
  siapPelantikan: GenderCount;
}

type StageKey = 'pendaftar' | 'lolosAdmin' | 'lolosWawancara' | 'lulusGaruda';

const COLOR_L = '#1E4E79';
const COLOR_P = '#9D174D';

const STAGE_META: Array<{
  key: StageKey;
  label: string;
  shortLabel: string;
  subtitle: string;
  accentHex: string;
  surfaceBg: string;
}> = [
  {
    key: 'pendaftar',
    label: 'Pendaftar',
    shortLabel: 'Pendaftar',
    subtitle: 'Total peserta terdaftar',
    accentHex: '#231A16',
    surfaceBg: '#FAF9F7',
  },
  {
    key: 'lolosAdmin',
    label: 'Lolos Seleksi Administrasi',
    shortLabel: 'Lolos Admin',
    subtitle: 'Berkas lengkap terverifikasi',
    accentHex: '#0369A1',
    surfaceBg: '#F4F9FC',
  },
  {
    key: 'lolosWawancara',
    label: 'Lolos Seleksi Wawancara',
    shortLabel: 'Lolos Wawancara',
    subtitle: 'Rekomendasi lulus uji wawancara',
    accentHex: '#0F766E',
    surfaceBg: '#F2FAF9',
  },
  {
    key: 'lulusGaruda',
    label: 'Lulus Pramuka Garuda',
    shortLabel: 'Lulus Garuda',
    subtitle: 'Tervalidasi SK & resmi dilantik',
    accentHex: '#B45309',
    surfaceBg: '#FDF9F2',
  },
];

const LOLOS_ADMIN_STATUSES = new Set([
  'lolos_administrasi',
  'belum_lulus_wawancara',
  'lulus_garuda',
  'tervalidasi_pelantikan',
  'dilantik',
]);

const LOLOS_WAWANCARA_STATUSES = new Set([
  'lulus_garuda',
  'tervalidasi_pelantikan',
  'dilantik',
]);

const LULUS_GARUDA_STATUSES = new Set(['tervalidasi_pelantikan', 'dilantik']);

function emptyGenderCount(): GenderCount {
  return { total: 0, L: 0, P: 0 };
}

function bumpGender(target: GenderCount, p: Participant) {
  target.total += 1;
  if (p.gender === 'Putra') target.L += 1;
  else target.P += 1;
}

function computeBreakdown(list: Participant[]): StageBreakdown {
  const result: StageBreakdown = {
    pendaftar: emptyGenderCount(),
    lolosAdmin: emptyGenderCount(),
    lolosWawancara: emptyGenderCount(),
    lulusGaruda: emptyGenderCount(),
    dilantik: emptyGenderCount(),
    siapPelantikan: emptyGenderCount(),
  };

  for (const p of list) {
    bumpGender(result.pendaftar, p);
    if (LOLOS_ADMIN_STATUSES.has(p.status)) {
      bumpGender(result.lolosAdmin, p);
    }
    if (LOLOS_WAWANCARA_STATUSES.has(p.status)) {
      bumpGender(result.lolosWawancara, p);
    }
    if (LULUS_GARUDA_STATUSES.has(p.status)) {
      bumpGender(result.lulusGaruda, p);
    }
    if (p.status === 'dilantik') {
      bumpGender(result.dilantik, p);
    }
    if (p.status === 'tervalidasi_pelantikan') {
      bumpGender(result.siapPelantikan, p);
    }
  }
  return result;
}

function formatPct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

interface StackedLPBarProps {
  count: GenderCount;
  maxScale: number;
  heightClass?: string;
}

function StackedLPBar({ count, maxScale, heightClass = 'h-2.5' }: StackedLPBarProps) {
  const safeMax = Math.max(maxScale, 1);
  const widthL = (count.L / safeMax) * 100;
  const widthP = (count.P / safeMax) * 100;

  return (
    <div
      className={`w-full ${heightClass} bg-stone-100 rounded-full overflow-hidden flex`}
      role="img"
      aria-label={`Total ${count.total}: ${count.L} Laki-laki, ${count.P} Perempuan`}
    >
      {count.L > 0 && (
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${widthL}%`, backgroundColor: COLOR_L }}
        />
      )}
      {count.P > 0 && (
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${widthP}%`, backgroundColor: COLOR_P }}
        />
      )}
    </div>
  );
}

interface DashboardRecapSectionProps {
  participants: Participant[];
  scopeText: string;
  onOpenParticipants: () => void;
  onOpenSop: () => void;
  canRegister: boolean;
  onOpenRegister: () => void;
}

export function DashboardRecapSection({
  participants,
  scopeText,
  onOpenParticipants,
  onOpenSop,
  canRegister,
  onOpenRegister,
}: DashboardRecapSectionProps) {
  const [viewMode, setViewMode] = useState<'both' | 'cards' | 'table'>('both');
  const [selectedStage, setSelectedStage] = useState<StageKey | 'semua'>('semua');

  const overall = useMemo(() => computeBreakdown(participants), [participants]);

  const byGolongan = useMemo(() => {
    return GOLONGAN_ORDER.map((golongan: Golongan) => ({
      golongan,
      color: SOP_DATA[golongan].headerColor,
      softBg: SOP_DATA[golongan].softBg,
      textColor: SOP_DATA[golongan].textColor,
      stats: computeBreakdown(participants.filter((p) => p.golongan === golongan)),
    }));
  }, [participants]);

  const maxGolonganTotal = useMemo(
    () => Math.max(1, ...byGolongan.map((g) => g.stats.pendaftar.total)),
    [byGolongan]
  );

  const showCards = viewMode === 'both' || viewMode === 'cards';
  const showTable = viewMode === 'both' || viewMode === 'table';

  return (
    <section
      aria-label="Rekapitulasi Seleksi dan Jenis Kelamin per Golongan"
      className="border border-stone-200/90 rounded-2xl shadow-[0_1px_4px_rgba(28,25,23,0.05)] bg-white overflow-hidden"
    >
      {/* Top Executive Header Band */}
      <div className="bg-[#231A16] text-white px-4 py-5 sm:px-7 sm:py-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-5">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-amber-200 tracking-wide">
            Ringkasan Utama · {scopeText}
          </div>
          <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-balance">
            Rekapitulasi Tahapan Seleksi & Jenis Kelamin (L/P) per Golongan
          </h2>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-stone-300">
            <span className="inline-flex items-center gap-2">
              <span
                className="inline-block w-3 h-2.5 shrink-0"
                style={{ backgroundColor: '#5B9BD5' }}
                aria-hidden="true"
              />
              <span>
                <strong className="text-white font-semibold">L</strong> = Putra (Laki-laki)
              </span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                className="inline-block w-3 h-2.5 shrink-0"
                style={{ backgroundColor: '#EC6FA0' }}
                aria-hidden="true"
              />
              <span>
                <strong className="text-white font-semibold">P</strong> = Putri (Perempuan)
              </span>
            </span>
            <span aria-hidden="true" className="text-stone-600 hidden sm:inline">
              ·
            </span>
            <span className="tabular-nums text-stone-200">
              Total aktif: <strong className="text-white">{overall.pendaftar.total}</strong> peserta
              ({overall.pendaftar.L} L / {overall.pendaftar.P} P)
            </span>
          </div>
        </div>

        {/* Interactive View Switcher & Quick Link */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="inline-flex items-center bg-[#322620] p-1 rounded-xl border border-white/10"
            role="group"
            aria-label="Mode tampilan rekapitulasi"
          >
            <button
              type="button"
              onClick={() => setViewMode('both')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'both'
                  ? 'bg-white text-[#231A16] shadow-xs'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              Lengkap
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-white text-[#231A16] shadow-xs'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Golongan
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white text-[#231A16] shadow-xs'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Matriks
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenParticipants}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500 text-[#231A16] hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Lihat Peserta
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4 Dominant Overall Stage KPI Columns with L/P Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px bg-stone-200 border-b border-stone-200">
        {STAGE_META.map((stage) => {
          const count = overall[stage.key];
          const isSelected = selectedStage === stage.key;
          const pctFromTotal = formatPct(count.total, overall.pendaftar.total);
          const pctL = formatPct(count.L, count.total);
          const pctP = count.total > 0 ? 100 - pctL : 0;

          return (
            <button
              key={stage.key}
              type="button"
              onClick={() =>
                setSelectedStage((prev) => (prev === stage.key ? 'semua' : stage.key))
              }
              style={{
                backgroundColor: isSelected ? stage.surfaceBg : '#FFFFFF',
              }}
              className="text-left p-4 sm:p-6 transition-colors hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-700 flex flex-col justify-between gap-3.5 sm:gap-4 cursor-pointer"
            >
              <div className="space-y-2.5 sm:space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div
                      className="h-1 w-8 rounded-full"
                      style={{ backgroundColor: stage.accentHex }}
                      aria-hidden="true"
                    />
                    <div className="text-xs font-semibold text-stone-700 pt-1">
                      {stage.label}
                    </div>
                  </div>
                  {stage.key !== 'pendaftar' && (
                    <span className="font-mono text-xs font-semibold tabular-nums text-stone-600 shrink-0">
                      {pctFromTotal}%
                    </span>
                  )}
                </div>

                <div className="flex items-baseline gap-2.5">
                  <span
                    className="text-4xl font-bold tracking-tight tabular-nums font-display leading-none"
                    style={{ color: stage.accentHex }}
                  >
                    {count.total}
                  </span>
                  <span className="text-xs text-stone-500">peserta</span>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-stone-200/80">
                <StackedLPBar count={count} maxScale={Math.max(count.total, 1)} heightClass="h-2.5" />

                <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold" style={{ color: COLOR_L }}>
                      L (Putra)
                    </span>
                    <span className="font-mono font-bold text-stone-900">
                      {count.L}
                      <span className="text-stone-400 font-normal ml-1">({pctL}%)</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 border-l border-stone-200 pl-3">
                    <span className="font-semibold" style={{ color: COLOR_P }}>
                      P (Putri)
                    </span>
                    <span className="font-mono font-bold text-stone-900">
                      {count.P}
                      <span className="text-stone-400 font-normal ml-1">({pctP}%)</span>
                    </span>
                  </div>
                </div>

                <div className="text-[11px] text-stone-500 leading-snug pt-0.5">
                  {stage.key === 'lulusGaruda'
                    ? `${overall.dilantik.total} dilantik (${overall.dilantik.L} L / ${overall.dilantik.P} P) · ${overall.siapPelantikan.total} siap dilantik`
                    : stage.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Empty State Prompt (preserves layout frame without collapsing) */}
      {participants.length === 0 ? (
        <div className="px-6 py-10 text-center space-y-3 bg-stone-50/60">
          <div className="text-sm font-semibold text-stone-900">
            Belum ada data peserta pada cakupan ini
          </div>
          <p className="text-xs text-stone-600 max-w-md mx-auto">
            Rekapitulasi jumlah pendaftar, kelulusan administrasi, wawancara, lulus Pramuka Garuda,
            serta sebaran L/P tiap golongan akan terisi otomatis begitu peserta didaftarkan.
          </p>
          {canRegister && (
            <button
              type="button"
              onClick={onOpenRegister}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] transition-colors cursor-pointer"
            >
              Daftarkan Peserta Pertama
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <>
          {/* 4-Column Dominant Golongan Breakdown with 4-Stage L/P Funnels */}
          {showCards && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-px bg-stone-200 border-b border-stone-200">
              {byGolongan.map((g) => {
                const gTotal = g.stats.pendaftar.total;
                const gShare = formatPct(gTotal, overall.pendaftar.total);
                const gGradRate = formatPct(g.stats.lulusGaruda.total, gTotal);

                return (
                  <article key={g.golongan} className="flex flex-col bg-white">
                    {/* Top Golongan Color Strip */}
                    <div
                      className="h-1.5 w-full"
                      style={{ backgroundColor: g.color }}
                      aria-hidden="true"
                    />

                    {/* Golongan Header */}
                    <div
                      className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-stone-100 flex items-start justify-between gap-2"
                      style={{ backgroundColor: g.softBg }}
                    >
                      <div>
                        <h3
                          className="text-base font-bold tracking-tight"
                          style={{ color: g.textColor }}
                        >
                          {g.golongan} Garuda
                        </h3>
                        <div className="text-[11px] text-stone-600 mt-0.5 tabular-nums">
                          {gShare}% dari total · kelulusan {gGradRate}%
                        </div>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <div
                          className="text-2xl font-bold leading-none font-display"
                          style={{ color: g.color }}
                        >
                          {gTotal}
                        </div>
                        <div className="text-[11px] font-mono text-stone-600 mt-1">
                          {g.stats.pendaftar.L} L / {g.stats.pendaftar.P} P
                        </div>
                      </div>
                    </div>

                    {/* 4 Stages Funnel Rows with Stacked L/P Bars */}
                    <div className="p-4 sm:p-5 space-y-3.5 sm:space-y-4 flex-1">
                      {STAGE_META.map((stage) => {
                        const c = g.stats[stage.key];
                        const isDimmed = selectedStage !== 'semua' && selectedStage !== stage.key;
                        const isHighlighted = selectedStage === stage.key;
                        const convPct = formatPct(c.total, gTotal);

                        return (
                          <div
                            key={stage.key}
                            className={`space-y-1.5 transition-opacity duration-200 ${
                              isDimmed ? 'opacity-40' : 'opacity-100'
                            } ${isHighlighted ? 'bg-stone-50 -mx-2 px-2 py-1.5' : ''}`}
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-xs font-medium text-stone-800 truncate">
                                {stage.shortLabel}
                              </span>
                              <div className="flex items-baseline gap-1.5 tabular-nums shrink-0">
                                <span className="font-mono text-sm font-bold text-stone-900">
                                  {c.total}
                                </span>
                                {stage.key !== 'pendaftar' && (
                                  <span className="font-mono text-[11px] text-stone-400">
                                    ({convPct}%)
                                  </span>
                                )}
                              </div>
                            </div>

                            <StackedLPBar
                              count={c}
                              maxScale={maxGolonganTotal}
                              heightClass="h-2"
                            />

                            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                              <span style={{ color: COLOR_L }} className="font-semibold">
                                L: {c.L}
                              </span>
                              <span style={{ color: COLOR_P }} className="font-semibold">
                                P: {c.P}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Subtle Pelantikan Sub-Summary Footer */}
                    <div className="px-5 py-3 bg-stone-50/70 border-t border-stone-100 text-[11px] text-stone-600 flex items-center justify-between gap-2 tabular-nums">
                      <span>Resmi dilantik</span>
                      <span className="font-mono font-semibold text-stone-900">
                        {g.stats.dilantik.total} ({g.stats.dilantik.L} L / {g.stats.dilantik.P} P)
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Complete Consolidated Matrix Table (Golongan x 4 Tahapan x Jml/L/P) */}
          {showTable && (
            <div className="overflow-x-auto touch-scroll-x">
              <div className="px-4 sm:px-6 py-3.5 bg-stone-50 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs font-semibold text-stone-900">
                  Tabel Matriks Lengkap per Golongan & Tahapan (Jml · L · P)
                </div>
                <div className="flex items-center gap-4 text-[11px] text-stone-600">
                  {selectedStage !== 'semua' && (
                    <button
                      type="button"
                      onClick={() => setSelectedStage('semua')}
                      className="text-amber-800 hover:text-amber-950 font-semibold cursor-pointer"
                    >
                      Tampilkan semua kolom
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenSop}
                    className="font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    Lihat SOP Penilaian
                  </button>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-stone-100/80 border-b border-stone-200 text-stone-800">
                    <th
                      rowSpan={2}
                      className="py-2.5 px-5 font-semibold align-middle min-w-[155px] border-r border-stone-200"
                    >
                      Golongan
                    </th>
                    {STAGE_META.map((stage, idx) => {
                      const isDimmed = selectedStage !== 'semua' && selectedStage !== stage.key;
                      return (
                        <th
                          key={stage.key}
                          colSpan={3}
                          className={`py-2 px-3 text-center font-semibold transition-opacity ${
                            idx < STAGE_META.length - 1 ? 'border-r border-stone-200' : ''
                          } ${isDimmed ? 'opacity-40' : 'opacity-100'}`}
                          style={{
                            borderBottom: `2px solid ${stage.accentHex}`,
                          }}
                        >
                          {stage.shortLabel}
                        </th>
                      );
                    })}
                    <th
                      rowSpan={2}
                      className="py-2.5 px-4 text-right font-semibold align-middle border-l border-stone-200 whitespace-nowrap"
                    >
                      Rasio Lulus
                    </th>
                  </tr>
                  <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-mono">
                    {STAGE_META.map((stage, idx) => {
                      const isDimmed = selectedStage !== 'semua' && selectedStage !== stage.key;
                      return (
                        <th
                          key={`${stage.key}-sub`}
                          colSpan={3}
                          className={`p-0 ${
                            idx < STAGE_META.length - 1 ? 'border-r border-stone-200' : ''
                          } ${isDimmed ? 'opacity-40' : 'opacity-100'}`}
                        >
                          <div className="grid grid-cols-3 text-center py-1.5">
                            <span className="font-bold text-stone-700">Jml</span>
                            <span className="font-bold" style={{ color: COLOR_L }}>
                              L
                            </span>
                            <span className="font-bold" style={{ color: COLOR_P }}>
                              P
                            </span>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {byGolongan.map((g) => {
                    const gradRate = formatPct(
                      g.stats.lulusGaruda.total,
                      g.stats.pendaftar.total
                    );
                    return (
                      <tr key={g.golongan} className="hover:bg-stone-50/80 transition-colors">
                        <td className="py-3 px-5 font-semibold text-stone-900 border-r border-stone-200 whitespace-nowrap">
                          <span
                            className="inline-block w-2 h-2 mr-2.5 align-middle"
                            style={{ backgroundColor: g.color }}
                            aria-hidden="true"
                          />
                          {g.golongan}
                        </td>
                        {STAGE_META.map((stage, idx) => {
                          const c = g.stats[stage.key];
                          const isDimmed =
                            selectedStage !== 'semua' && selectedStage !== stage.key;
                          return (
                            <td
                              key={stage.key}
                              colSpan={3}
                              className={`p-0 font-mono ${
                                idx < STAGE_META.length - 1 ? 'border-r border-stone-200' : ''
                              } ${isDimmed ? 'opacity-35' : 'opacity-100'} ${
                                selectedStage === stage.key ? 'bg-stone-50' : ''
                              }`}
                            >
                              <div className="grid grid-cols-3 text-center py-3">
                                <span className="font-bold text-stone-900">{c.total}</span>
                                <span style={{ color: COLOR_L }} className="font-medium">
                                  {c.L}
                                </span>
                                <span style={{ color: COLOR_P }} className="font-medium">
                                  {c.P}
                                </span>
                              </div>
                            </td>
                          );
                        })}
                        <td className="py-3 px-4 text-right font-mono font-semibold text-stone-800 border-l border-stone-200">
                          {gradRate}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-stone-100 border-t-2 border-stone-300 font-mono tabular-nums font-bold text-stone-900">
                    <td className="py-3.5 px-5 font-sans border-r border-stone-300">
                      Total Keseluruhan
                    </td>
                    {STAGE_META.map((stage, idx) => {
                      const c = overall[stage.key];
                      const isDimmed = selectedStage !== 'semua' && selectedStage !== stage.key;
                      return (
                        <td
                          key={stage.key}
                          colSpan={3}
                          className={`p-0 ${
                            idx < STAGE_META.length - 1 ? 'border-r border-stone-300' : ''
                          } ${isDimmed ? 'opacity-40' : 'opacity-100'}`}
                        >
                          <div className="grid grid-cols-3 text-center py-3.5">
                            <span style={{ color: stage.accentHex }}>{c.total}</span>
                            <span style={{ color: COLOR_L }}>{c.L}</span>
                            <span style={{ color: COLOR_P }}>{c.P}</span>
                          </div>
                        </td>
                      );
                    })}
                    <td className="py-3.5 px-4 text-right border-l border-stone-300 text-amber-900">
                      {formatPct(overall.lulusGaruda.total, overall.pendaftar.total)}%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}

      {/* Clean Typographic Definition Legend */}
      <div className="px-4 sm:px-6 py-3 bg-stone-50/60 border-t border-stone-200 text-[11px] text-stone-500 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>
          <strong className="text-stone-700">Lolos Admin:</strong> berkas lolos verifikasi (termasuk
          peserta tahap wawancara)
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <strong className="text-stone-700">Lolos Wawancara:</strong> lulus wawancara, siap
          pelantikan, dan dilantik
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <strong className="text-stone-700">Lulus Garuda:</strong> tervalidasi SK pelantikan &
          resmi dilantik
        </span>
        <span aria-hidden="true">·</span>
        <span>Klik kartu tahapan di atas untuk menyorot tahapan tertentu.</span>
      </div>
    </section>
  );
}
