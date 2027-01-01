import { ArrowRight, CalendarDays, FileText, QrCode } from 'lucide-react';
import {
  canRoleScoreInterviewGolongan,
  DEFAULT_APP_SETTINGS,
  ROLE_MAP,
} from '../data/roleConfig';
import { SOP_DATA, STATUS_META } from '../data/sopData';
import type { AppSettings, NavTab, Participant, ScheduleStage, UserRole } from '../types';
import { DashboardRecapSection } from './DashboardRecapSection';

interface DashboardViewProps {
  role: UserRole;
  participants: Participant[];
  stages: ScheduleStage[];
  scopeText: string;
  appSettings?: AppSettings;
  onNavigate: (tab: NavTab) => void;
  onOpenRegister: () => void;
  onSelectParticipant: (p: Participant) => void;
  onViewFiles?: (p: Participant) => void;
  onOpenVerify?: () => void;
}

function countParticipantFiles(p: Participant): number {
  let total = 0;
  for (const ev of Object.values(p.adminEvaluations || {})) {
    total += ev?.uploadedFiles?.length || 0;
  }
  return total;
}

export function DashboardView({
  role,
  participants,
  stages,
  scopeText,
  appSettings = DEFAULT_APP_SETTINGS,
  onNavigate,
  onOpenRegister,
  onSelectParticipant,
  onViewFiles,
  onOpenVerify,
}: DashboardViewProps) {
  const roleDef = ROLE_MAP[role];
  const scopedParticipants = participants;

  const completedStages = stages.filter((s) => s.status === 'selesai').length;
  const currentStage =
    stages.find((s) => s.status === 'berjalan') ||
    stages.find((s) => s.status === 'terjadwal') ||
    stages[stages.length - 1];

  const priorityQueue = scopedParticipants.filter((p) => {
    if (role === 'pelatih_pusdik') {
      return p.status === 'terdaftar' || p.status === 'revisi_klarifikasi';
    }
    if (role === 'kwarran') {
      return (
        p.status === 'lolos_administrasi' &&
        canRoleScoreInterviewGolongan(role, p.golongan)
      );
    }
    if (role === 'gudep') {
      return (
        p.status === 'revisi_klarifikasi' ||
        p.status === 'lulus_garuda' ||
        p.status === 'tervalidasi_pelantikan' ||
        p.status === 'dilantik'
      );
    }
    if (role === 'admin_kwarcab') {
      return (
        (p.status === 'lolos_administrasi' && canRoleScoreInterviewGolongan(role, p.golongan)) ||
        p.status === 'lulus_garuda' ||
        p.status === 'tervalidasi_pelantikan' ||
        p.status === 'revisi_klarifikasi'
      );
    }
    if (role === 'super_admin') {
      return (
        p.status === 'lolos_administrasi' ||
        p.status === 'lulus_garuda' ||
        p.status === 'tervalidasi_pelantikan' ||
        p.status === 'revisi_klarifikasi'
      );
    }
    return true;
  });

  const canRegister = role === 'gudep' || role === 'admin_kwarcab' || role === 'super_admin';

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* Compact Editorial Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 border border-stone-200/90 rounded-2xl shadow-[0_1px_3px_rgba(28,25,23,0.04)] bg-white overflow-hidden items-stretch">
        <div className="lg:col-span-8 p-5 sm:px-7 sm:py-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-stone-500 tracking-wide">
              {appSettings.organizationName}
            </div>
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-stone-900 text-balance leading-tight">
              {appSettings.appSubtitle}
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-2xl">
              {roleDef.primaryResponsibility}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 pt-3.5 border-t border-stone-200/80">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-600">
              <span className="font-semibold text-stone-900">Peran: {roleDef.name}</span>
              <span aria-hidden="true" className="text-stone-300">
                ·
              </span>
              <span>{scopeText}</span>
              <span aria-hidden="true" className="text-stone-300">
                ·
              </span>
              <span className="tabular-nums">
                Tahap {currentStage.number}/14: {currentStage.title}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canRegister ? (
                <button
                  onClick={onOpenRegister}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-initial"
                >
                  Daftarkan Peserta
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  onClick={() => onNavigate('peserta')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-initial"
                >
                  Buka Daftar Peserta
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={() => onNavigate('skenario')}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[40px] rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Lihat Skenario
              </button>
              {onOpenVerify && (
                <button
                  type="button"
                  onClick={onOpenVerify}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold border border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Verifikasi QR
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 relative h-36 sm:h-44 lg:h-auto lg:min-h-full bg-stone-800 overflow-hidden">
          <img
            src={appSettings.bannerUrl}
            alt={appSettings.organizationName}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center lg:absolute lg:inset-0"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex items-end p-4 sm:p-5">
            <div className="text-white">
              <div className="text-[11px] font-medium text-amber-200">
                Pendaftaran · Proses · Kelulusan · Pelantikan
              </div>
              <div className="text-sm font-semibold mt-0.5 tabular-nums">
                {completedStages} dari 14 tahapan telah selesai
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dominant Centerpiece: Rekap Tahapan Seleksi & Jenis Kelamin (L/P) per Golongan */}
      <DashboardRecapSection
        participants={scopedParticipants}
        scopeText={scopeText}
        onOpenParticipants={() => onNavigate('peserta')}
        onOpenSop={() => onNavigate('sop')}
        canRegister={canRegister}
        onOpenRegister={onOpenRegister}
      />

      {/* Lower Split: Action Queue + Pelantikan Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        {/* Priority Queue */}
        <section className="lg:col-span-7 border border-stone-200/90 rounded-2xl shadow-[0_1px_3px_rgba(28,25,23,0.04)] bg-white overflow-hidden flex flex-col">
          <div className="px-4 py-4 sm:px-6 border-b border-stone-200/80 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-stone-900">
                Antrean Tugas — {roleDef.shortName}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Ketuk peserta untuk membuka lembar penilaian, validasi, atau cetak.
              </p>
            </div>
            <button
              onClick={() => onNavigate('peserta')}
              className="text-xs font-semibold text-amber-800 hover:text-amber-950 whitespace-nowrap shrink-0 cursor-pointer py-1"
            >
              Lihat semua
            </button>
          </div>

          {priorityQueue.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-500 flex-1 flex items-center justify-center">
              Tidak ada antrean mendesak untuk peran {roleDef.name} saat ini.
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {priorityQueue.slice(0, 6).map((p) => {
                const sopColor = SOP_DATA[p.golongan].headerColor;
                const statusMeta = STATUS_META[p.status];
                const lpCode = p.gender === 'Putra' ? 'L' : 'P';
                const canMonitorFiles =
                  Boolean(onViewFiles) &&
                  (role === 'pelatih_pusdik' ||
                    role === 'admin_kwarcab' ||
                    role === 'super_admin');
                const fileCount = canMonitorFiles ? countParticipantFiles(p) : 0;
                return (
                  <div
                    key={p.id}
                    className="px-4 sm:px-6 py-3.5 sm:py-4 hover:bg-stone-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectParticipant(p)}
                      className="min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <div className="text-sm font-semibold text-stone-900 truncate group-hover:text-amber-950">
                        {p.namaLengkap}
                      </div>
                      <div className="mt-0.5 text-xs text-stone-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono tabular-nums">{p.noRegistrasi}</span>
                        <span aria-hidden="true">·</span>
                        <span style={{ color: sopColor }} className="font-medium">
                          {p.golongan}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-mono font-semibold ${
                            lpCode === 'L' ? 'text-[#1E4E79]' : 'text-[#9D174D]'
                          }`}
                        >
                          {lpCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{p.namaPangkalan}</span>
                      </div>
                    </button>
                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <span className={`text-xs font-medium ${statusMeta.textClass}`}>
                        {statusMeta.label}
                      </span>
                      {canMonitorFiles && onViewFiles && (
                        <button
                          type="button"
                          onClick={() => onViewFiles(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                          title="Buka & periksa semua berkas administrasi"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Berkas ({fileCount})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectParticipant(p)}
                        className="p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                        aria-label={`Buka detail ${p.namaLengkap}`}
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Pelantikan Banner */}
        <section className="lg:col-span-5 border border-stone-200/90 rounded-2xl shadow-[0_1px_3px_rgba(28,25,23,0.04)] bg-white overflow-hidden flex flex-col">
          <div className="relative flex-1 min-h-[180px] sm:min-h-[200px] bg-stone-900">
            <img
              src={appSettings.pelantikanImageUrl}
              alt={appSettings.pelantikanTitle}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center lg:absolute lg:inset-0"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-end p-4 sm:p-5">
              <div className="text-white">
                <div className="text-xs text-amber-200 font-medium flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5" />
                  Tahap 14 · Pelantikan
                </div>
                <div className="text-base font-semibold mt-0.5">
                  {appSettings.pelantikanTitle}
                </div>
              </div>
            </div>
          </div>
          <div className="p-4 sm:p-5 flex items-center justify-between gap-3 border-t border-stone-100">
            <div className="text-xs text-stone-600 leading-relaxed">
              Cetak Kartu Peserta, ID Pelantikan, dan E-Sertifikat langsung dari satu portal.
            </div>
            <button
              onClick={() =>
                onNavigate(roleDef.allowedTabs.includes('dokumen') ? 'dokumen' : 'jadwal')
              }
              className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {roleDef.allowedTabs.includes('dokumen') ? 'Pusat Cetak' : 'Lihat Jadwal'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

