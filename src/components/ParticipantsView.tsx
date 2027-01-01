import { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Pencil,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Shuffle,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  exportPelantikanExcelByGolongan,
  parsePelantikanExcelFile,
  type PelantikanImportResult,
} from '../lib/pelantikanExcel';
import {
  canRoleScoreInterviewGolongan,
  exportParticipantsExcel,
  getEligibleAdminAssessors,
  ROLE_MAP,
  type AdminDistributionSummary,
} from '../data/roleConfig';
import { GOLONGAN_ORDER, KWARRAN_BOJONEGORO, SOP_DATA, STATUS_META } from '../data/sopData';
import type {
  Golongan,
  GudepBaValidasiRecord,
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
  onToggleValidationClosed?: () => void;
  onToggleDataFinalized: () => void;
  onDistributeAdminRandom: (mode: 'hanya_belum' | 'acak_ulang') => AdminDistributionSummary | null;
  onUpdateParticipantAdminFields?: (
    participantId: string,
    patch: { sesiPelantikan?: string }
  ) => Promise<void>;
  onBulkApplyPelantikanNumbers?: (
    updates: Array<{
      participantId: string;
      sesiPelantikan: string;
    }>
  ) => Promise<number>;
  onEditParticipant?: (p: Participant) => void;
  onOpenBaValidasi?: (record?: GudepBaValidasiRecord | null) => void;
  onOpenReceiptPdf?: (p: Participant) => void;
  ownGudepBaValidasi?: GudepBaValidasiRecord | null;
  gudepValidations?: GudepBaValidasiRecord[];
  onUnlockGudepValidation?: (record: GudepBaValidasiRecord) => Promise<void>;
  activeBatchCodeLabel?: string;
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
  onToggleValidationClosed,
  onToggleDataFinalized,
  onDistributeAdminRandom,
  onUpdateParticipantAdminFields,
  onBulkApplyPelantikanNumbers,
  onEditParticipant,
  onOpenBaValidasi,
  onOpenReceiptPdf,
  ownGudepBaValidasi = null,
  gudepValidations = [],
  onUnlockGudepValidation,
  activeBatchCodeLabel,
}: ParticipantsViewProps) {
  const [query, setQuery] = useState('');
  const [golonganFilter, setGolonganFilter] = useState<'Semua' | Golongan>('Semua');
  const [kwarranFilter, setKwarranFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | ParticipantStatus>('Semua');
  const [assignmentFilter, setAssignmentFilter] = useState<'Semua' | 'belum_admin'>('Semua');
  const [distModalOpen, setDistModalOpen] = useState(false);
  const [distMode, setDistMode] = useState<'hanya_belum' | 'acak_ulang'>('acak_ulang');
  const [lastSummary, setLastSummary] = useState<AdminDistributionSummary | null>(null);

  // Admin inline seat number editing (No. Reg is strictly system-generated & read-only)
  const [editingSeatId, setEditingSeatId] = useState<string | null>(null);
  const [seatDraft, setSeatDraft] = useState('');
  const [savingFieldId, setSavingFieldId] = useState<string | null>(null);

  // Excel export/import Nomor ID Pelantikan modal
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [excelGolongan, setExcelGolongan] = useState<'Semua' | Golongan>('Siaga');
  const [excelExportNotice, setExcelExportNotice] = useState<string | null>(null);
  const [excelFileName, setExcelFileName] = useState<string | null>(null);
  const [excelParsing, setExcelParsing] = useState(false);
  const [excelApplying, setExcelApplying] = useState(false);
  const [excelResult, setExcelResult] = useState<PelantikanImportResult | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [baListModalOpen, setBaListModalOpen] = useState(false);
  const [unlockingBaId, setUnlockingBaId] = useState<string | null>(null);

  async function handleSelectExcelFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelFileName(file.name);
    setExcelParsing(true);
    setExcelResult(null);
    try {
      const parsed = await parsePelantikanExcelFile(file, participants, excelGolongan);
      setExcelResult(parsed);
    } finally {
      setExcelParsing(false);
      if (excelInputRef.current) excelInputRef.current.value = '';
    }
  }

  async function handleApplyExcelImport() {
    if (!onBulkApplyPelantikanNumbers || !excelResult) return;
    const changed = excelResult.matchedRows.filter((row) => row.changed);
    if (changed.length === 0) return;
    setExcelApplying(true);
    try {
      await onBulkApplyPelantikanNumbers(
        changed.map((row) => ({
          participantId: row.participant.id,
          sesiPelantikan: row.nextCode,
        }))
      );
      setExcelModalOpen(false);
      setExcelResult(null);
      setExcelFileName(null);
      setExcelExportNotice(null);
    } catch {
      // Error toast displayed upstream
    } finally {
      setExcelApplying(false);
    }
  }

  async function saveSeatField(participantId: string) {
    if (!onUpdateParticipantAdminFields) return;
    setSavingFieldId(`seat-${participantId}`);
    try {
      await onUpdateParticipantAdminFields(participantId, {
        sesiPelantikan: seatDraft.trim(),
      });
      setEditingSeatId(null);
    } catch {
      // Toast error handled upstream
    } finally {
      setSavingFieldId(null);
    }
  }

  const canRegister = role === 'gudep' || role === 'admin_kwarcab' || role === 'super_admin';
  const canAssign = role === 'admin_kwarcab' || role === 'super_admin';
  const isGudep = role === 'gudep';
  const isValidationClosed = Boolean(registrationLock.validationClosed);
  const isBaSealed = Boolean(ownGudepBaValidasi?.locked);
  const isGudepEditLocked = isValidationClosed || isBaSealed;
  const gudepEditLockReason = isBaSealed
    ? 'BA Validasi Data Peserta sudah dicetak/disahkan oleh Gudep.'
    : isValidationClosed
      ? 'Masa Validasi pasca-kelulusan telah ditutup oleh Admin Kwarcab.'
      : '';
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
          {canAssign && onBulkApplyPelantikanNumbers && (
            <button
              type="button"
              disabled={participants.length === 0}
              onClick={() => {
                setExcelResult(null);
                setExcelFileName(null);
                setExcelExportNotice(null);
                setExcelGolongan(golonganFilter !== 'Semua' ? golonganFilter : 'Siaga');
                setExcelModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-medium border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              title="Unduh Excel data peserta per golongan & impor kode ID Pelantikan (Banjar-Saf, cth: 25A)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              ID Pelantikan (Excel)
            </button>
          )}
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
              exportParticipantsExcel(
                filtered.map((p) => ({
                  ...p,
                  status: STATUS_META[p.status].label,
                })),
                `peserta_garuda_${role}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Excel
          </button>
          {isGudep && onOpenBaValidasi && participants.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenBaValidasi(ownGudepBaValidasi)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isBaSealed
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                  : 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
              }`}
              title={
                isBaSealed
                  ? 'Lihat atau cetak ulang BA Validasi Data Peserta yang sudah disahkan'
                  : 'Cetak & kirim online BA Validasi Data Peserta (otomatis mengunci edit data)'
              }
            >
              {isBaSealed ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Lihat / Cetak BA Validasi
                </>
              ) : (
                <>
                  <Printer className="w-3.5 h-3.5" />
                  Cetak BA Validasi
                </>
              )}
            </button>
          )}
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

      {/* Registration Close, Data Finalization & Post-Graduation Validation Controls (Admin Kwarcab / Super Admin) */}
      {canAssign && (
        <div className="border border-stone-200/90 rounded-2xl shadow-[0_1px_3px_rgba(28,25,23,0.04)] bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-stone-900">
                A. Tahap Pendaftaran &amp; Pembagian Penilai
              </div>
              <p className="text-[11px] text-stone-600">
                Tutup pendaftaran lalu finalisasi daftar peserta untuk mengaktifkan{' '}
                <strong>Bagi Acak Penilai Admin</strong>. (Tidak mengunci perbaikan biodata pasca-kelulusan oleh Gudep.)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
              <button
                type="button"
                onClick={onToggleRegistrationClosed}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl font-medium border cursor-pointer whitespace-nowrap transition-colors ${
                  registrationLock.registrationClosed
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                    : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                }`}
              >
                {registrationLock.registrationClosed ? (
                  <>
                    <Unlock className="w-3.5 h-3.5" />
                    1. Pendaftaran Ditutup (Buka)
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
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl font-medium border whitespace-nowrap transition-colors ${
                  !registrationLock.registrationClosed
                    ? 'border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed'
                    : registrationLock.dataFinalized
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 cursor-pointer'
                      : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50 cursor-pointer'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {registrationLock.dataFinalized
                  ? '2. Daftar Final (Batalkan)'
                  : '2. Finalisasi Daftar Peserta'}
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-stone-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-stone-900">
                B. Validasi Data Peserta (Setelah Pengumuman Kelulusan)
              </div>
              <p className="text-[11px] text-stone-600">
                Selama <strong>Masa Validasi dibuka</strong>, akun Gudep masih bisa memperbaiki biodata
                peserta sebelum dicetak menjadi SK/ID/E-Sertifikat. Edit otomatis terkunci saat
                Masa Validasi ditutup atau setelah Gudep mencetak <strong>BA Validasi</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
              {onToggleValidationClosed && (
                <button
                  type="button"
                  onClick={onToggleValidationClosed}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl font-medium border cursor-pointer whitespace-nowrap transition-colors ${
                    isValidationClosed
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                      : 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                  }`}
                  title="Mengunci atau membuka kembali fitur Edit Data Peserta pada seluruh akun Gudep"
                >
                  {isValidationClosed ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      Validasi Ditutup (Buka Kembali)
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      Tutup Masa Validasi
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setBaListModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl font-medium border border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100 cursor-pointer whitespace-nowrap transition-colors"
                title="Lihat daftar Gugus Depan yang telah mengesahkan & mencetak BA Validasi Data Peserta"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                BA Validasi Gudep ({gudepValidations.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Status Notice for Gudep (Edit & BA Validasi) */}
      {isGudep && (
        <div className="space-y-2">
          {isBaSealed && ownGudepBaValidasi ? (
            <div className="px-4 py-3 border border-emerald-200 rounded-xl bg-emerald-50 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  <strong>BA Validasi Data Peserta ({ownGudepBaValidasi.nomorBa})</strong> telah
                  dicetak &amp; dikirim online oleh Gudep pada{' '}
                  {new Date(ownGudepBaValidasi.printedAt).toLocaleString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  . Fitur <strong>Edit Data Peserta kini terkunci</strong>.
                </span>
              </div>
              {onOpenBaValidasi && (
                <button
                  type="button"
                  onClick={() => onOpenBaValidasi(ownGudepBaValidasi)}
                  className="text-[11px] font-semibold underline text-emerald-900 cursor-pointer shrink-0"
                >
                  Cetak Ulang BA
                </button>
              )}
            </div>
          ) : isGudepEditLocked ? (
            <div className="px-4 py-3 border border-stone-200 rounded-xl bg-stone-50 text-xs text-stone-700 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-stone-500 shrink-0" />
              <span>
                Fitur <strong>Edit Data Peserta terkunci</strong>: {gudepEditLockReason}
              </span>
            </div>
          ) : (
            participants.length > 0 && (
              <div className="px-4 py-3 border border-amber-200 rounded-xl bg-amber-50/80 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2">
                  <Pencil className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Validasi Data Peserta (setelah Pengumuman Kelulusan):</strong> Gudep
                    masih dapat memperbaiki biodata lewat tombol <strong>Edit Data</strong>. Setelah
                    seluruh data benar, klik <strong>Cetak BA Validasi</strong> untuk mengirim
                    pengesahan online (setelah itu edit data otomatis terkunci).
                  </span>
                </div>
              </div>
            )
          )}
          {registrationLock.registrationClosed && !isBaSealed && !isGudepEditLocked && (
            <div className="px-4 py-2.5 border border-stone-200 rounded-xl bg-stone-50 text-[11px] text-stone-600 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-stone-500 shrink-0" />
              <span>Pendaftaran peserta baru telah ditutup oleh Admin Kwarcab.</span>
            </div>
          )}
        </div>
      )}

      {!canAssign && !isGudep && registrationLock.registrationClosed && (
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

                  {canAssign && onUpdateParticipantAdminFields && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 text-xs">
                      <span className="text-[11px] font-medium text-stone-500">
                        ID Pelantikan (Banjar–Saf):
                      </span>
                      {editingSeatId === p.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            autoFocus
                            value={seatDraft}
                            onChange={(e) => setSeatDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void saveSeatField(p.id);
                              if (e.key === 'Escape') setEditingSeatId(null);
                            }}
                            placeholder="25A"
                            maxLength={64}
                            className="w-24 px-2 py-1 text-xs font-mono border border-stone-400 rounded-lg bg-white"
                          />
                          <button
                            type="button"
                            disabled={savingFieldId === `seat-${p.id}`}
                            onClick={() => void saveSeatField(p.id)}
                            className="p-1.5 rounded-lg bg-[#231A16] text-white cursor-pointer disabled:opacity-50"
                            aria-label="Simpan ID Pelantikan"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSeatId(null)}
                            className="p-1.5 rounded-lg border border-stone-300 text-stone-600 cursor-pointer"
                            aria-label="Batal"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSeatId(p.id);
                            setSeatDraft(p.sesiPelantikan || '');
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-stone-200 bg-stone-50 text-xs font-mono font-semibold text-stone-800 hover:bg-stone-100 cursor-pointer"
                        >
                          <span>{p.sesiPelantikan || 'Isi 25A'}</span>
                          <Pencil className="w-3 h-3 text-stone-500" />
                        </button>
                      )}
                    </div>
                  )}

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

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {isGudep && onEditParticipant && (
                      <button
                        type="button"
                        disabled={isGudepEditLocked}
                        onClick={() => onEditParticipant(p)}
                        title={isGudepEditLocked ? gudepEditLockReason : 'Edit biodata peserta'}
                        className={`min-h-[42px] px-3 py-2 inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
                          isGudepEditLocked
                            ? 'border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed'
                            : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-100 cursor-pointer'
                        }`}
                      >
                        {isGudepEditLocked ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>Terkunci</span>
                          </>
                        ) : (
                          <>
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit Data</span>
                          </>
                        )}
                      </button>
                    )}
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
                    {isGudep && onOpenReceiptPdf && (
                      <button
                        type="button"
                        onClick={() => onOpenReceiptPdf(p)}
                        className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                        title="Unduh Bukti Pendaftaran (PDF)"
                        aria-label="Unduh Bukti Pendaftaran PDF"
                      >
                        <Download className="w-4 h-4" />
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
                {canAssign && (
                  <th className="py-3 px-3 font-semibold whitespace-nowrap min-w-[155px]">
                    ID Pelantikan (Banjar–Saf)
                  </th>
                )}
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
                      <div
                        className="inline-flex items-center gap-1 font-mono font-medium text-stone-900 tabular-nums"
                        title="No. Registrasi dibuat otomatis oleh sistem dan bersifat permanen (tidak dapat diedit)"
                      >
                        <span>{p.noRegistrasi}</span>
                        <Lock className="w-2.5 h-2.5 text-stone-400 shrink-0" aria-hidden="true" />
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
                    {canAssign && (
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        {onUpdateParticipantAdminFields && editingSeatId === p.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              autoFocus
                              value={seatDraft}
                              onChange={(e) => setSeatDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void saveSeatField(p.id);
                                if (e.key === 'Escape') setEditingSeatId(null);
                              }}
                              placeholder="25A"
                              maxLength={64}
                              className="w-24 px-2 py-1 text-[11px] font-mono border border-stone-400 rounded bg-white"
                            />
                            <button
                              type="button"
                              disabled={savingFieldId === `seat-${p.id}`}
                              onClick={() => void saveSeatField(p.id)}
                              className="p-1 rounded bg-[#231A16] text-white cursor-pointer disabled:opacity-50"
                              aria-label="Simpan ID Pelantikan"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSeatId(null)}
                              className="p-1 rounded border border-stone-300 text-stone-600 cursor-pointer"
                              aria-label="Batal"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (!onUpdateParticipantAdminFields) return;
                              setEditingSeatId(p.id);
                              setSeatDraft(p.sesiPelantikan || '');
                            }}
                            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] font-mono cursor-pointer transition-colors ${
                              p.sesiPelantikan
                                ? 'border-stone-300 bg-stone-50 font-semibold text-stone-900 hover:bg-stone-100'
                                : 'border-dashed border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-50'
                            }`}
                            title="Klik untuk input manual kode ID Pelantikan (contoh: 25A)"
                          >
                            <span>{p.sesiPelantikan || '+ Isi 25A'}</span>
                            {onUpdateParticipantAdminFields && (
                              <Pencil className="w-2.5 h-2.5 opacity-70" />
                            )}
                          </button>
                        )}
                        <div className="text-[10px] text-stone-400 mt-0.5">
                          Cth: 25A (Banjar 25, Saf A)
                        </div>
                      </td>
                    )}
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
                        {isGudep && onEditParticipant && (
                          <button
                            type="button"
                            disabled={isGudepEditLocked}
                            onClick={() => onEditParticipant(p)}
                            title={isGudepEditLocked ? gudepEditLockReason : 'Edit biodata peserta'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                              isGudepEditLocked
                                ? 'border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed'
                                : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-100 cursor-pointer'
                            }`}
                          >
                            {isGudepEditLocked ? (
                              <>
                                <Lock className="w-3 h-3" />
                                <span>Terkunci</span>
                              </>
                            ) : (
                              <>
                                <Pencil className="w-3 h-3" />
                                <span>Edit Data</span>
                              </>
                            )}
                          </button>
                        )}
                        <button
                          onClick={() => onSelectParticipant(p)}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 cursor-pointer transition-colors"
                        >
                          {getPrimaryActionLabel(p)}
                        </button>
                        {isGudep && onOpenReceiptPdf && (
                          <button
                            type="button"
                            onClick={() => onOpenReceiptPdf(p)}
                            className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer transition-colors"
                            title="Unduh Bukti Pendaftaran (PDF)"
                            aria-label="Unduh Bukti Pendaftaran PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}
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

      {/* Export / Import Nomor ID Pelantikan (Excel) Modal */}
      {excelModalOpen && canAssign && onBulkApplyPelantikanNumbers && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-stone-200 rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Ekspor & Impor ID Pelantikan Banjar–Saf (Excel)
                </h2>
                <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                  Unduh data peserta per golongan (.xlsx), isi kolom{' '}
                  <strong>ID Pelantikan (Banjar-Saf)</strong> contoh <strong>25A</strong> (25 =
                  Banjar, A = Saf), lalu unggah kembali untuk sinkronisasi realtime ke semua akun
                  dan langsung tercetak di ID Card Pelantikan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExcelModalOpen(false)}
                className="p-1 text-stone-500 hover:text-stone-900 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto text-xs">
              {/* Step 1: Download template per golongan */}
              <div className="p-4 border border-stone-200 rounded-xl bg-stone-50/70 space-y-3">
                <div className="font-semibold text-stone-900">
                  1. Pilih Golongan & Unduh Excel Data Peserta
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <select
                    value={excelGolongan}
                    onChange={(e) => {
                      setExcelGolongan(e.target.value as 'Semua' | Golongan);
                      setExcelResult(null);
                      setExcelFileName(null);
                      setExcelExportNotice(null);
                    }}
                    className="px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-800"
                    aria-label="Pilih Golongan Excel ID Pelantikan"
                  >
                    <option value="Semua">Semua Golongan (4 Sheet)</option>
                    {GOLONGAN_ORDER.map((g) => (
                      <option key={g} value={g}>
                        Golongan {g} ({participants.filter((p) => p.golongan === g).length} peserta)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const res = exportPelantikanExcelByGolongan(
                        excelGolongan,
                        participants,
                        activeBatchCodeLabel
                      );
                      setExcelExportNotice(
                        `Berhasil mengunduh ${res.fileName} (${res.totalExported} peserta).`
                      );
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold bg-white border border-stone-300 text-stone-900 hover:bg-stone-100 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh Excel Data Peserta
                  </button>
                </div>
                {excelExportNotice && (
                  <div className="text-emerald-800 font-medium">{excelExportNotice}</div>
                )}
              </div>

              {/* Step 2: Upload filled Excel */}
              <div className="p-4 border border-stone-200 rounded-xl bg-white space-y-3">
                <div className="font-semibold text-stone-900">
                  2. Unggah File Excel yang Sudah Diisi
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{excelParsing ? 'Membaca file...' : 'Pilih File Excel (.xlsx)'}</span>
                    <input
                      ref={excelInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleSelectExcelFile}
                      className="hidden"
                      disabled={excelParsing || excelApplying}
                    />
                  </label>
                  {excelFileName && (
                    <span className="font-mono text-[11px] text-stone-600">{excelFileName}</span>
                  )}
                </div>
                <p className="text-[11px] text-stone-500">
                  Pencocokan otomatis berdasarkan <strong>No. Registrasi</strong> (cadangan NTA jika
                  unik). Baris dengan kolom ID Pelantikan kosong tidak akan menghapus data lama.
                </p>
              </div>

              {/* Errors */}
              {excelResult && excelResult.errors.length > 0 && (
                <div className="p-3.5 border border-red-200 bg-red-50 rounded-xl text-red-900 space-y-1">
                  {excelResult.errors.map((err, i) => (
                    <div key={i}>{err}</div>
                  ))}
                </div>
              )}

              {/* Preview Summary & Table */}
              {excelResult && excelResult.matchedRows.length > 0 && (() => {
                const changedRows = excelResult.matchedRows.filter((r) => r.changed);
                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <span className="font-semibold text-stone-900">
                        Pratinjau Impor: {excelResult.matchedRows.length} cocok
                      </span>
                      <span className="font-semibold text-emerald-800">
                        {changedRows.length} berubah
                      </span>
                      {excelResult.skippedRows.length > 0 && (
                        <span className="font-semibold text-amber-800">
                          {excelResult.skippedRows.length} dilewati
                        </span>
                      )}
                    </div>

                    <div className="border border-stone-200 rounded-xl overflow-x-auto max-h-64 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead className="sticky top-0 bg-stone-50 border-b border-stone-200 text-stone-600">
                          <tr>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">No. Reg</th>
                            <th className="py-2 px-3 font-semibold">Nama Peserta</th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">Golongan</th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">
                              ID Pelantikan (Banjar–Saf)
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {excelResult.matchedRows.map((row) => (
                            <tr
                              key={row.participant.id}
                              className={row.changed ? 'bg-emerald-50/40' : 'opacity-65'}
                            >
                              <td className="py-2 px-3 font-mono whitespace-nowrap">
                                {row.participant.noRegistrasi}
                              </td>
                              <td className="py-2 px-3 font-medium text-stone-900">
                                {row.participant.namaLengkap}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {row.participant.golongan}
                              </td>
                              <td className="py-2 px-3 font-mono whitespace-nowrap">
                                {row.changed ? (
                                  <span>
                                    <span className="text-stone-400 line-through mr-1">
                                      {row.prevCode || '-'}
                                    </span>
                                    <span className="text-emerald-900 font-semibold">
                                      → {row.nextCode}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-stone-500">{row.prevCode || '—'}</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* Skipped rows */}
              {excelResult && excelResult.skippedRows.length > 0 && (
                <div className="p-3.5 border border-amber-200 bg-amber-50 rounded-xl space-y-1.5 max-h-36 overflow-y-auto">
                  <div className="font-semibold text-amber-950">
                    Baris dilewati ({excelResult.skippedRows.length}):
                  </div>
                  <ul className="space-y-1 text-[11px] text-amber-900">
                    {excelResult.skippedRows.map((sr, i) => (
                      <li key={i}>
                        Sheet <strong>{sr.sheet}</strong> baris {sr.rowNumber} ({sr.noRegistrasi} ·{' '}
                        {sr.nama}): {sr.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-stone-200 flex items-center justify-end gap-2 bg-stone-50">
              <button
                type="button"
                disabled={excelApplying}
                onClick={() => setExcelModalOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-700 rounded-xl cursor-pointer disabled:opacity-50"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={
                  excelApplying ||
                  excelParsing ||
                  !excelResult ||
                  excelResult.matchedRows.filter((r) => r.changed).length === 0
                }
                onClick={() => void handleApplyExcelImport()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {excelApplying
                  ? 'Menyinkronkan...'
                  : `Terapkan & Sinkronkan Realtime (${excelResult ? excelResult.matchedRows.filter((r) => r.changed).length : 0})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Kwarcab / Super Admin BA Validasi Gudep List Modal */}
      {baListModalOpen && canAssign && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-stone-200 rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Daftar BA Validasi Data Peserta (Gudep)
                </h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  Gugus Depan yang telah mencetak &amp; mengesahkan Berita Acara Validasi online.
                  Admin dapat mencetak arsip atau membuka kembali kunci edit jika diperlukan revisi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBaListModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto text-xs space-y-3">
              {gudepValidations.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-stone-300 rounded-xl text-stone-500">
                  Belum ada Gugus Depan yang mengesahkan &amp; mencetak BA Validasi Data Peserta.
                </div>
              ) : (
                <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl overflow-hidden">
                  {gudepValidations.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white hover:bg-stone-50/70"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-bold text-stone-900">
                          {rec.namaPangkalan || 'Gudep'} (Gudep {rec.gudepNomor || '-'})
                        </div>
                        <div className="text-[11px] text-stone-600">
                          Kwarran {rec.kwarran || '-'} ·{' '}
                          <span className="font-mono">{rec.nomorBa}</span> · {rec.participantCount}{' '}
                          peserta
                        </div>
                        <div className="text-[10.5px] text-stone-400">
                          Disahkan oleh {rec.printedByName} pada{' '}
                          {new Date(rec.printedAt).toLocaleString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {onOpenBaValidasi && (
                          <button
                            type="button"
                            onClick={() => {
                              setBaListModalOpen(false);
                              onOpenBaValidasi(rec);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 cursor-pointer font-medium"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Lihat / Cetak
                          </button>
                        )}
                        {onUnlockGudepValidation && (
                          <button
                            type="button"
                            disabled={unlockingBaId === rec.id}
                            onClick={() => {
                              setUnlockingBaId(rec.id);
                              void onUnlockGudepValidation(rec).finally(() =>
                                setUnlockingBaId(null)
                              );
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100 cursor-pointer font-medium disabled:opacity-50"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            {unlockingBaId === rec.id ? 'Membuka...' : 'Buka Kunci'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-stone-200 bg-stone-50 flex justify-end">
              <button
                type="button"
                onClick={() => setBaListModalOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-700 rounded-xl cursor-pointer hover:bg-stone-100"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
