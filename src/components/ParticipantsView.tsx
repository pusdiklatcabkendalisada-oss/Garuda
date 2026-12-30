import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Plus,
  Printer,
  Search,
  Shuffle,
  Unlock,
  X,
} from 'lucide-react';
import {
  canRoleScoreInterviewGolongan,
  exportParticipantsCsv,
  getEligibleAdminAssessors,
  ROLE_MAP,
  type AdminDistributionSummary,
} from '../data/roleConfig';
import { GOLONGAN_ORDER, KWARRAN_BOJONEGORO, SOP_DATA, STATUS_META } from '../data/sopData';
import type {
  Golongan,
  Participant,
  ParticipantStatus,
  RegistrationLockState,
  UserAccount,
  UserRole,
} from '../types';

interface ParticipantsViewProps {
  role: UserRole;
  scopeText: string;
  participants: Participant[];
  accounts: UserAccount[];
  registrationLock: RegistrationLockState;
  onOpenRegister: () => void;
  onSelectParticipant: (p: Participant) => void;
  onViewFiles?: (p: Participant) => void;
  onPrintDocument: (p: Participant, docType: 'kartu' | 'id' | 'sertifikat') => void;
  onAssignAssessor: (
    participantId: string,
    field: 'assignedAdminAssessorId',
    assessorId: string | undefined
  ) => void;
  onToggleRegistrationClosed: () => void;
  onToggleDataFinalized: () => void;
  onDistributeAdminRandom: (mode: 'hanya_belum' | 'acak_ulang') => AdminDistributionSummary | null;
}

function countParticipantFiles(p: Participant): number {
  let total = 0;
  for (const ev of Object.values(p.adminEvaluations || {})) {
    total += ev?.uploadedFiles?.length || 0;
  }
  return total;
}

export function ParticipantsView({
  role,
  scopeText,
  participants,
  accounts,
  registrationLock,
  onOpenRegister,
  onSelectParticipant,
  onViewFiles,
  onPrintDocument,
  onAssignAssessor,
  onToggleRegistrationClosed,
  onToggleDataFinalized,
  onDistributeAdminRandom,
}: ParticipantsViewProps) {
  const [query, setQuery] = useState('');
  const [golonganFilter, setGolonganFilter] = useState<'Semua' | Golongan>('Semua');
  const [kwarranFilter, setKwarranFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | ParticipantStatus>('Semua');
  const [assignmentFilter, setAssignmentFilter] = useState<'Semua' | 'belum_admin'>('Semua');
  const [distModalOpen, setDistModalOpen] = useState(false);
  const [distMode, setDistMode] = useState<'hanya_belum' | 'acak_ulang'>('acak_ulang');
  const [lastSummary, setLastSummary] = useState<AdminDistributionSummary | null>(null);

  const canRegister = role === 'gudep' || role === 'admin_kwarcab' || role === 'super_admin';
  const canAssign = role === 'admin_kwarcab' || role === 'super_admin';
  const canGenerateDistribution =
    canAssign && registrationLock.registrationClosed && registrationLock.dataFinalized;

  const golonganDistributionPreview = useMemo(() => {
    return GOLONGAN_ORDER.map((g) => {
      const groupParticipants = participants.filter((p) => p.golongan === g);
      const trainers = getEligibleAdminAssessors(g, accounts);
      const unassigned = groupParticipants.filter(
        (p) =>
          !p.assignedAdminAssessorId ||
          !trainers.some((t) => t.id === p.assignedAdminAssessorId)
      ).length;
      const minLoad = trainers.length > 0 ? Math.floor(groupParticipants.length / trainers.length) : 0;
      const maxLoad = trainers.length > 0 ? Math.ceil(groupParticipants.length / trainers.length) : 0;
      return {
        golongan: g,
        totalParticipants: groupParticipants.length,
        unassigned,
        trainerCount: trainers.length,
        loadLabel:
          trainers.length === 0
            ? 'Belum ada pelatih'
            : minLoad === maxLoad
              ? `${minLoad} peserta/pelatih`
              : `${minLoad}–${maxLoad} peserta/pelatih`,
      };
    });
  }, [participants, accounts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return participants.filter((p) => {
      if (golonganFilter !== 'Semua' && p.golongan !== golonganFilter) return false;
      if (canAssign && kwarranFilter !== 'Semua' && p.kwarran !== kwarranFilter) return false;
      if (statusFilter !== 'Semua' && p.status !== statusFilter) return false;
      if (canAssign && assignmentFilter === 'belum_admin' && p.assignedAdminAssessorId) {
        return false;
      }
      if (q) {
        const hay = [
          p.namaLengkap,
          p.noRegistrasi,
          p.ntaKta,
          p.namaPangkalan,
          p.kwarran,
          p.gudepNomor,
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [participants, query, golonganFilter, kwarranFilter, statusFilter, assignmentFilter, canAssign]);

  const getPrimaryActionLabel = (p: Participant) => {
    if (role === 'pelatih_pusdik') {
      return p.status === 'terdaftar' || p.status === 'revisi_klarifikasi'
        ? 'Nilai Admin'
        : 'Lihat Berkas';
    }
    if (role === 'kwarran') {
      return p.status === 'lolos_administrasi' && canRoleScoreInterviewGolongan(role, p.golongan)
        ? 'Nilai Wawancara'
        : 'Detail Nilai';
    }
    if (role === 'gudep') {
      return p.status === 'revisi_klarifikasi' ? 'Perbaiki' : 'Detail';
    }
    if (role === 'admin_kwarcab' || role === 'super_admin') {
      if (p.status === 'lolos_administrasi' && canRoleScoreInterviewGolongan(role, p.golongan)) {
        return 'Nilai Wawancara';
      }
      if (p.status === 'lulus_garuda') return 'Validasi';
      if (p.status === 'tervalidasi_pelantikan') return 'Lantik';
      return 'Kelola';
    }
    return 'Detail';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-stone-500">
            {ROLE_MAP[role].name}
            <span className="mx-2 text-stone-300">·</span>
            {scopeText}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 mt-1">
            Data Peserta Uji Kecakapan
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            {filtered.length} dari {participants.length} peserta dalam cakupan akun Anda.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canAssign && (
            <button
              type="button"
              disabled={!canGenerateDistribution}
              onClick={() => {
                if (!canGenerateDistribution) return;
                setLastSummary(null);
                setDistModalOpen(true);
              }}
              title={
                !registrationLock.registrationClosed
                  ? 'Tutup pendaftaran peserta terlebih dahulu'
                  : !registrationLock.dataFinalized
                    ? 'Finalisasi data peserta terlebih dahulu'
                    : 'Generate pembagian tugas acak & seimbang'
              }
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
                canGenerateDistribution
                  ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100 cursor-pointer'
                  : 'border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
              Bagi Acak Penilai Admin
            </button>
          )}
          <button
            onClick={() =>
              exportParticipantsCsv(
                filtered.map((p) => ({
                  ...p,
                  status: STATUS_META[p.status].label,
                })),
                `peserta_garuda_${role}.csv`
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV
          </button>
          {canRegister && (
            <button
              type="button"
              disabled={registrationLock.registrationClosed}
              onClick={onOpenRegister}
              className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                registrationLock.registrationClosed
                  ? 'bg-stone-200 text-stone-500 cursor-not-allowed'
                  : 'bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              {registrationLock.registrationClosed ? 'Pendaftaran Ditutup' : 'Daftarkan Peserta'}
            </button>
          )}
        </div>
      </div>

      {/* Registration Close & Data Finalization Gate (Admin Kwarcab / Super Admin) */}
      {canAssign && (
        <div className="border border-stone-200/90 rounded-2xl shadow-[0_1px_3px_rgba(28,25,23,0.04)] bg-white p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-stone-900">
              Syarat Generate Pembagian Tugas Penilai Administrasi
            </div>
            <p className="text-xs text-stone-600">
              {canGenerateDistribution
                ? 'Pendaftaran sudah ditutup dan data peserta sudah final. Pembagian tugas acak siap dijalankan.'
                : !registrationLock.registrationClosed
                  ? 'Tutup pendaftaran peserta terlebih dahulu (Tahap 3), lalu finalisasi data peserta sebelum melakukan generate pembagian tugas.'
                  : 'Pendaftaran sudah ditutup. Klik Finalisasi Data Peserta untuk mengaktifkan generate pembagian tugas.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
            <button
              type="button"
              onClick={onToggleRegistrationClosed}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl font-medium border cursor-pointer whitespace-nowrap transition-colors ${
                registrationLock.registrationClosed
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                  : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
              }`}
            >
              {registrationLock.registrationClosed ? (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  1. Ditutup (Buka Kembali)
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  1. Tutup Pendaftaran
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!registrationLock.registrationClosed}
              onClick={onToggleDataFinalized}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl font-medium border whitespace-nowrap transition-colors ${
                !registrationLock.registrationClosed
                  ? 'border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed'
                  : registrationLock.dataFinalized
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 cursor-pointer'
                    : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50 cursor-pointer'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {registrationLock.dataFinalized
                ? '2. Data Final (Batalkan)'
                : '2. Finalisasi Data Peserta'}
            </button>
          </div>
        </div>
      )}

      {/* Closed Registration Notice for Gudep */}
      {!canAssign && registrationLock.registrationClosed && (
        <div className="px-4 py-3 border border-stone-200 rounded-xl bg-stone-50 text-xs text-stone-700 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-stone-500 shrink-0" />
          <span>
            Pendaftaran peserta telah ditutup oleh Admin Kwarcab
            {registrationLock.dataFinalized ? ' dan data peserta telah dinyatakan final.' : '.'}
          </span>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 sm:gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, no. registrasi, KTA, atau pangkalan..."
            className="w-full pl-10 pr-3.5 py-2.5 min-h-[42px] rounded-xl text-sm border border-stone-300 bg-white focus:outline-none focus:border-stone-700"
          />
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <select
            value={golonganFilter}
            onChange={(e) => setGolonganFilter(e.target.value as 'Semua' | Golongan)}
            className="px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-800"
            aria-label="Filter Golongan"
          >
            <option value="Semua">Semua Golongan</option>
            {GOLONGAN_ORDER.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          {canAssign && (
            <select
              value={kwarranFilter}
              onChange={(e) => setKwarranFilter(e.target.value)}
              className="px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-800"
              aria-label="Filter Kwarran"
            >
              <option value="Semua">Semua Kwarran</option>
              {KWARRAN_BOJONEGORO.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          )}

          {canAssign && (
            <select
              value={assignmentFilter}
              onChange={(e) => setAssignmentFilter(e.target.value as 'Semua' | 'belum_admin')}
              className="px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-800"
              aria-label="Filter Penugasan Penilai"
            >
              <option value="Semua">Semua Penugasan</option>
              <option value="belum_admin">Belum Ada Penilai Admin</option>
            </select>
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'Semua' | ParticipantStatus)}
            className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-800 ${
              canAssign ? '' : 'col-span-1'
            }`}
            aria-label="Filter Status"
          >
            <option value="Semua">Semua Status</option>
            {(Object.keys(STATUS_META) as ParticipantStatus[]).map((st) => (
              <option key={st} value={st}>
                {STATUS_META[st].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="border border-stone-200/90 rounded-2xl shadow-[0_1px_3px_rgba(28,25,23,0.04)] bg-white p-10 text-center space-y-3">
          <div className="text-sm font-medium text-stone-700">
            {participants.length === 0 && role === 'pelatih_pusdik'
              ? 'Belum ada peserta yang ditugaskan oleh Admin Kwarcab kepada akun Anda.'
              : 'Belum ada peserta yang cocok dengan filter saat ini.'}
          </div>
          {canRegister && (
            <button
              onClick={onOpenRegister}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Daftarkan Peserta Pertama
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Card List (thumb-friendly on smartphones) */}
          <div className="md:hidden space-y-3">
            {filtered.map((p) => {
              const statusInfo = STATUS_META[p.status];
              const sopColor = SOP_DATA[p.golongan].headerColor;
              const lpCode = p.gender === 'Putra' ? 'L' : 'P';
              const canPrintCert = p.status === 'dilantik' || p.status === 'lulus_garuda';
              const canPrintId =
                p.status === 'tervalidasi_pelantikan' ||
                p.status === 'dilantik' ||
                p.status === 'lulus_garuda';
              const eligibleAdmins = canAssign ? getEligibleAdminAssessors(p.golongan, accounts) : [];
              const isValidAdmin =
                canAssign &&
                Boolean(p.assignedAdminAssessorId) &&
                eligibleAdmins.some((a) => a.id === p.assignedAdminAssessorId);

              return (
                <article
                  key={p.id}
                  className="bg-white border border-stone-200/90 rounded-2xl shadow-[0_1px_3px_rgba(28,25,23,0.04)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-stone-900 leading-snug">
                        {p.namaLengkap}
                      </h3>
                      <div className="mt-1 text-[11px] text-stone-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono tabular-nums">
                        <span>{p.noRegistrasi}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans font-semibold" style={{ color: sopColor }}>
                          {p.golongan}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            lpCode === 'L' ? 'text-[#1E4E79]' : 'text-[#9D174D]'
                          }`}
                        >
                          {lpCode}
                        </span>
                      </div>
                    </div>
                    {typeof p.interviewAverage === 'number' && (
                      <div className="text-right shrink-0">
                        <div className="text-[10px] text-stone-400">Wawancara</div>
                        <div className="font-mono text-sm font-bold text-stone-900 tabular-nums">
                          {p.interviewAverage.toFixed(1)}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="text-xs text-stone-600 flex flex-col gap-0.5 border-t border-stone-100 pt-2.5">
                    <div className="font-medium text-stone-800">{p.namaPangkalan}</div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-stone-500">
                        Kwarran {p.kwarran} · Gudep {p.gudepNomor}
                      </span>
                      <span className={`font-semibold ${statusInfo.textClass}`}>
                        {statusInfo.label}
                      </span>
                    </div>
                  </div>

                  {canAssign && (
                    <div className="space-y-1">
                      <label className="block text-[10px] font-medium text-stone-500">
                        Penilai Admin (Khusus {p.golongan})
                      </label>
                      <select
                        value={isValidAdmin ? p.assignedAdminAssessorId || '' : ''}
                        onChange={(e) =>
                          onAssignAssessor(
                            p.id,
                            'assignedAdminAssessorId',
                            e.target.value || undefined
                          )
                        }
                        aria-label={`Penilai Admin ${p.golongan} untuk ${p.namaLengkap}`}
                        className={`w-full px-3 py-2 min-h-[40px] rounded-xl text-xs border bg-white ${
                          isValidAdmin
                            ? 'border-stone-300 text-stone-800'
                            : 'border-amber-300 bg-amber-50 text-amber-900'
                        }`}
                      >
                        <option value="">
                          {eligibleAdmins.length === 0
                            ? `Belum ada pelatih ${p.golongan}`
                            : 'Belum ditugaskan'}
                        </option>
                        {eligibleAdmins.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.nama}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectParticipant(p)}
                      className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] transition-colors cursor-pointer"
                    >
                      {getPrimaryActionLabel(p)}
                    </button>
                    {onViewFiles &&
                      (role === 'pelatih_pusdik' ||
                        role === 'admin_kwarcab' ||
                        role === 'super_admin') && (
                        <button
                          type="button"
                          onClick={() => onViewFiles(p)}
                          className="min-h-[42px] px-3 py-2 inline-flex items-center justify-center gap-1 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          title="Pantau & buka semua berkas yang diunggah"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{countParticipantFiles(p)}</span>
                        </button>
                      )}
                    {(role === 'gudep' || role === 'admin_kwarcab' || role === 'super_admin') && (
                      <button
                        type="button"
                        onClick={() =>
                          onPrintDocument(
                            p,
                            canPrintCert ? 'sertifikat' : canPrintId ? 'id' : 'kartu'
                          )
                        }
                        className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 cursor-pointer"
                        title={
                          canPrintCert
                            ? 'Cetak E-Sertifikat'
                            : canPrintId
                              ? 'Cetak ID Pelantikan'
                              : 'Cetak Kartu Peserta'
                        }
                        aria-label="Cetak Dokumen"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Data Table */}
          <div className="hidden md:block border border-stone-200/90 rounded-2xl shadow-[0_1px_3px_rgba(28,25,23,0.04)] bg-white overflow-x-auto touch-scroll-x">
            <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <th className="py-3 px-4 font-semibold whitespace-nowrap">No. Reg / KTA</th>
                <th className="py-3 px-4 font-semibold min-w-[190px]">Nama Peserta</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Golongan</th>
                <th className="py-3 px-4 font-semibold min-w-[170px]">Pangkalan / Kwarran</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Status Tahap</th>
                {canAssign && (
                  <th className="py-3 px-3 font-semibold min-w-[170px]">Penilai Admin</th>
                )}
                <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">
                  Skor Wawancara
                </th>
                <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((p) => {
                const statusInfo = STATUS_META[p.status];
                const sopColor = SOP_DATA[p.golongan].headerColor;
                const canPrintCert = p.status === 'dilantik' || p.status === 'lulus_garuda';
                const canPrintId =
                  p.status === 'tervalidasi_pelantikan' ||
                  p.status === 'dilantik' ||
                  p.status === 'lulus_garuda';
                return (
                  <tr key={p.id} className="hover:bg-stone-50/80 transition-colors">
                    <td className="py-3 px-4 align-top">
                      <div className="font-mono font-medium text-stone-900 tabular-nums">
                        {p.noRegistrasi}
                      </div>
                      <div className="font-mono text-[11px] text-stone-500 tabular-nums mt-0.5">
                        {p.ntaKta}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-semibold text-stone-900 text-[13px]">
                        {p.namaLengkap}
                      </div>
                      <div className="text-[11px] text-stone-500 mt-0.5">
                        {p.gender} · Gudep {p.gudepNomor}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span className="font-semibold" style={{ color: sopColor }}>
                        {p.golongan}
                      </span>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="text-stone-800 font-medium">{p.namaPangkalan}</div>
                      <div className="text-[11px] text-stone-500 mt-0.5">
                        Kwarran {p.kwarran}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <div className={`font-semibold ${statusInfo.textClass}`}>
                        {statusInfo.label}
                      </div>
                      <div className="text-[11px] text-stone-400 mt-0.5">
                        Fase {statusInfo.macroPhase}
                      </div>
                    </td>
                    {canAssign && (() => {
                      const eligibleAdmins = getEligibleAdminAssessors(p.golongan, accounts);
                      const isValidAdmin =
                        Boolean(p.assignedAdminAssessorId) &&
                        eligibleAdmins.some((a) => a.id === p.assignedAdminAssessorId);
                      return (
                        <td className="py-3 px-3 align-top">
                          <select
                            value={isValidAdmin ? p.assignedAdminAssessorId || '' : ''}
                            onChange={(e) =>
                              onAssignAssessor(
                                p.id,
                                'assignedAdminAssessorId',
                                e.target.value || undefined
                              )
                            }
                            aria-label={`Penilai Admin ${p.golongan} untuk ${p.namaLengkap}`}
                            className={`w-full px-2 py-1 text-[11px] border bg-white ${
                              isValidAdmin
                                ? 'border-stone-300 text-stone-800'
                                : 'border-amber-300 bg-amber-50 text-amber-900'
                            }`}
                          >
                            <option value="">
                              {eligibleAdmins.length === 0
                                ? `Belum ada pelatih ${p.golongan}`
                                : 'Belum ditugaskan'}
                            </option>
                            {eligibleAdmins.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.nama}
                              </option>
                            ))}
                          </select>
                          <div className="text-[10px] text-stone-400 mt-0.5">
                            Khusus {p.golongan}
                          </div>
                        </td>
                      );
                    })()}
                    <td className="py-3 px-4 align-top text-right font-mono tabular-nums">
                      {typeof p.interviewAverage === 'number' ? (
                        <span className="font-semibold text-stone-900">
                          {p.interviewAverage.toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-stone-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {onViewFiles &&
                          (role === 'pelatih_pusdik' ||
                            role === 'admin_kwarcab' ||
                            role === 'super_admin') && (
                            <button
                              type="button"
                              onClick={() => onViewFiles(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer transition-colors"
                              title="Pantau & buka semua berkas yang diunggah"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Berkas ({countParticipantFiles(p)})</span>
                            </button>
                          )}
                        <button
                          onClick={() => onSelectParticipant(p)}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 cursor-pointer transition-colors"
                        >
                          {getPrimaryActionLabel(p)}
                        </button>
                        {(role === 'gudep' ||
                          role === 'admin_kwarcab' ||
                          role === 'super_admin') && (
                          <button
                            onClick={() =>
                              onPrintDocument(
                                p,
                                canPrintCert ? 'sertifikat' : canPrintId ? 'id' : 'kartu'
                              )
                            }
                            className="p-1.5 rounded-lg border border-stone-200 bg-white text-stone-600 hover:text-stone-900 hover:bg-stone-100 cursor-pointer transition-colors"
                            title={
                              canPrintCert
                                ? 'Cetak E-Sertifikat'
                                : canPrintId
                                  ? 'Cetak ID Pelantikan'
                                  : 'Cetak Kartu Peserta'
                            }
                            aria-label="Cetak Dokumen"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            </table>
          </div>
        </>
      )}

      {/* Random Balanced Admin Assessor Distribution Modal */}
      {distModalOpen && canGenerateDistribution && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-stone-200 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Pembagian Acak Tim Penilai Administrasi
                </h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  Peserta dibagi acak dan seimbang antar Pelatih Pusdik dengan satu pelatih khusus
                  satu golongan. Peserta dari Gudep yang sama dikelompokkan agar dinilai oleh pelatih
                  yang sama sebisa mungkin.
                </p>
              </div>
              <button
                onClick={() => setDistModalOpen(false)}
                className="p-1 text-stone-500 hover:text-stone-900 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto text-xs">
              {/* Mode selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label
                  className={`p-3 border cursor-pointer flex items-start gap-2.5 ${
                    distMode === 'acak_ulang'
                      ? 'border-[#231A16] bg-stone-50'
                      : 'border-stone-200 bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="distMode"
                    checked={distMode === 'acak_ulang'}
                    onChange={() => setDistMode('acak_ulang')}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block font-semibold text-stone-900">
                      Acak Ulang & Ratakan Semua
                    </span>
                    <span className="text-stone-500">
                      Mengacak ulang seluruh peserta per golongan agar beban tiap pelatih sama besar.
                    </span>
                  </span>
                </label>
                <label
                  className={`p-3 border cursor-pointer flex items-start gap-2.5 ${
                    distMode === 'hanya_belum'
                      ? 'border-[#231A16] bg-stone-50'
                      : 'border-stone-200 bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="distMode"
                    checked={distMode === 'hanya_belum'}
                    onChange={() => setDistMode('hanya_belum')}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block font-semibold text-stone-900">
                      Hanya yang Belum Ditugaskan
                    </span>
                    <span className="text-stone-500">
                      Mempertahankan penugasan yang sudah sesuai golongan dan meratakan peserta baru.
                    </span>
                  </span>
                </label>
              </div>

              {/* Per-golongan preview */}
              <div className="border border-stone-200 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                      <th className="py-2.5 px-3 font-semibold">Golongan</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Total Peserta</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Belum Ditugaskan</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Jumlah Pelatih</th>
                      <th className="py-2.5 px-3 font-semibold">Estimasi Beban</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {golonganDistributionPreview.map((row) => (
                      <tr key={row.golongan}>
                        <td
                          className="py-2.5 px-3 font-semibold"
                          style={{ color: SOP_DATA[row.golongan].headerColor }}
                        >
                          {row.golongan}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {row.totalParticipants}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {row.unassigned}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {row.trainerCount}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-medium ${
                            row.trainerCount === 0 ? 'text-red-700' : 'text-stone-700'
                          }`}
                        >
                          {row.loadLabel}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Result after execution */}
              {lastSummary && (
                <div className="p-4 border border-emerald-200 bg-emerald-50 space-y-3">
                  <div className="font-semibold text-emerald-950">
                    Pembagian selesai: {lastSummary.assignedCount} peserta berhasil ditugaskan secara
                    acak & seimbang.
                  </div>
                  {lastSummary.splitGudepCount > 0 ? (
                    <div className="text-amber-900">
                      Catatan: {lastSummary.splitGudepCount} Gudep dibagi antar pelatih karena jumlah
                      Gudep pada golongan tersebut lebih sedikit dari jumlah pelatih.
                    </div>
                  ) : (
                    <div className="text-emerald-800">
                      Seluruh peserta dari Gudep yang sama berhasil dikelompokkan ke pelatih yang sama.
                    </div>
                  )}
                  {lastSummary.skippedGolongans.length > 0 && (
                    <div className="text-red-800">
                      Perhatian: golongan {lastSummary.skippedGolongans.join(', ')} belum memiliki
                      Pelatih Pusdik aktif.
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {lastSummary.byGolongan.map((g) => (
                      <div key={g.golongan} className="bg-white border border-emerald-200 p-3">
                        <div
                          className="font-semibold mb-1.5"
                          style={{ color: SOP_DATA[g.golongan].headerColor }}
                        >
                          {g.golongan} ({g.totalParticipants} peserta · {g.gudepCount} Gudep)
                        </div>
                        {g.assessors.length === 0 ? (
                          <div className="text-stone-500">Belum ada pelatih golongan ini.</div>
                        ) : (
                          <ul className="space-y-1">
                            {g.assessors.map((a) => (
                              <li
                                key={a.id}
                                className="flex items-center justify-between gap-2 text-stone-700"
                              >
                                <span className="truncate">{a.nama}</span>
                                <span className="font-mono font-semibold text-stone-900 tabular-nums shrink-0">
                                  {a.count} peserta ({a.gudepCount} Gudep)
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-stone-200 flex items-center justify-end gap-2 bg-stone-50">
              <button
                onClick={() => setDistModalOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-700 cursor-pointer"
              >
                Tutup
              </button>
              <button
                onClick={() => {
                  const summary = onDistributeAdminRandom(distMode);
                  if (summary) setLastSummary(summary);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Jalankan Pembagian Acak
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
