import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Printer,
  Save,
  Upload,
  X,
} from 'lucide-react';
import {
  canRoleScoreInterviewGolongan,
  formatFileSize,
  getEligibleAdminAssessors,
  getInterviewAuthorityLabel,
} from '../data/roleConfig';
import { SOP_DATA, STATUS_META } from '../data/sopData';
import {
  cacheSessionEvidenceFile,
  fetchEvidenceFilePreview,
  getCachedEvidencePreview,
  listUploadedFileIdsForParticipant,
  slotIdToFileDocId,
  uploadSingleEvidenceFileToFirestore,
  type ResolvedEvidencePreview,
} from '../lib/evidenceStorage';
import type {
  AdminEvaluation,
  AdminItemResult,
  InterviewEvaluation,
  Participant,
  UploadedEvidenceFile,
  UserAccount,
  UserRole,
} from '../types';
import { EvidencePreviewModal } from './EvidencePreviewModal';

interface AssessmentDrawerProps {
  participant: Participant;
  role: UserRole;
  currentUserName?: string;
  accounts: UserAccount[];
  initialTab?: 'admin' | 'wawancara' | 'pelantikan';
  onClose: () => void;
  onUpdate: (updated: Participant) => Promise<void> | void;
  onPrintDocument: (p: Participant, docType: 'kartu' | 'id' | 'sertifikat') => void;
}

export function AssessmentDrawer({
  participant,
  role,
  currentUserName,
  accounts,
  initialTab,
  onClose,
  onUpdate,
  onPrintDocument,
}: AssessmentDrawerProps) {
  const sop = SOP_DATA[participant.golongan];
  const statusInfo = STATUS_META[participant.status];
  const adminAssessors = getEligibleAdminAssessors(participant.golongan, accounts);

  const [adminEvals, setAdminEvals] = useState<Record<string, AdminEvaluation>>(() => {
    const copy: Record<string, AdminEvaluation> = {};
    for (const item of sop.administrasi) {
      copy[item.id] = participant.adminEvaluations[item.id] || {
        status: 'belum',
        catatan: '',
        fileUploaded: true,
        fileName: `${item.materi.toLowerCase().replace(/\s+/g, '_')}.pdf`,
        uploadedFiles: [],
      };
    }
    return copy;
  });
  const [expandedFileItems, setExpandedFileItems] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const item of sop.administrasi) {
      const files = participant.adminEvaluations[item.id]?.uploadedFiles || [];
      if (
        files.length > 0 &&
        (role === 'pelatih_pusdik' ||
          role === 'admin_kwarcab' ||
          role === 'super_admin' ||
          initialTab === 'admin' ||
          files.length <= 5)
      ) {
        init[item.id] = true;
      }
    }
    return init;
  });
  const [cloudFileIds, setCloudFileIds] = useState<Set<string>>(new Set());
  const [cloudStatusLoaded, setCloudStatusLoaded] = useState(false);
  const [uploadingSlotId, setUploadingSlotId] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [savingDecision, setSavingDecision] = useState(false);
  const [savingActionLabel, setSavingActionLabel] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    title: string;
    subtitle: string;
    loading: boolean;
    error: string | null;
    preview: ResolvedEvidencePreview | null;
  } | null>(null);
  const [adminSummaryNote, setAdminSummaryNote] = useState(participant.adminSummaryNote || '');

  // Keep uploadedFiles metadata synchronized when realtime Firestore updates arrive
  useEffect(() => {
    setAdminEvals((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const item of sop.administrasi) {
        const incoming = participant.adminEvaluations[item.id];
        if (!incoming) continue;
        const curr = next[item.id];
        const prevFilesJson = JSON.stringify(curr?.uploadedFiles || []);
        const nextFilesJson = JSON.stringify(incoming.uploadedFiles || []);
        if (prevFilesJson !== nextFilesJson) {
          changed = true;
          next[item.id] = {
            ...curr,
            fileUploaded: incoming.fileUploaded,
            fileName: incoming.fileName,
            uploadedFiles: incoming.uploadedFiles || [],
          };
        }
      }
      return changed ? next : prev;
    });
    if (
      role === 'pelatih_pusdik' ||
      role === 'admin_kwarcab' ||
      role === 'super_admin' ||
      initialTab === 'admin'
    ) {
      setExpandedFileItems((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const item of sop.administrasi) {
          const files = participant.adminEvaluations[item.id]?.uploadedFiles || [];
          if (files.length > 0 && !(item.id in next)) {
            next[item.id] = true;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }, [participant.adminEvaluations, sop.administrasi, role, initialTab]);

  const totalUploadedFiles = useMemo(
    () =>
      sop.administrasi.reduce(
        (sum, item) => sum + (adminEvals[item.id]?.uploadedFiles?.length || 0),
        0
      ),
    [sop.administrasi, adminEvals]
  );
  const allExpanded = useMemo(() => {
    const withFiles = sop.administrasi.filter(
      (item) => (adminEvals[item.id]?.uploadedFiles?.length || 0) > 0
    );
    return withFiles.length > 0 && withFiles.every((item) => Boolean(expandedFileItems[item.id]));
  }, [sop.administrasi, adminEvals, expandedFileItems]);

  useEffect(() => {
    let cancelled = false;
    setCloudStatusLoaded(false);
    void listUploadedFileIdsForParticipant(participant.id).then((ids) => {
      if (!cancelled) {
        setCloudFileIds(ids);
        setCloudStatusLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [participant.id]);

  async function handleOpenEvidenceFile(uf: UploadedEvidenceFile) {
    setPreviewState({
      title: uf.label,
      subtitle: `${uf.fileName} · ${formatFileSize(uf.fileSize)}`,
      loading: true,
      error: null,
      preview: null,
    });
    try {
      const resolved = await fetchEvidenceFilePreview(participant.id, uf);
      setPreviewState({
        title: uf.label,
        subtitle: `${resolved.fileName} · ${formatFileSize(resolved.fileSize)}`,
        loading: false,
        error: null,
        preview: resolved,
      });
    } catch (err) {
      setPreviewState({
        title: uf.label,
        subtitle: `${uf.fileName} · ${formatFileSize(uf.fileSize)}`,
        loading: false,
        error: err instanceof Error ? err.message : 'Gagal memuat berkas dari server.',
        preview: null,
      });
    }
  }

  async function handleReplaceEvidenceFile(
    itemId: string,
    uf: UploadedEvidenceFile,
    file: File
  ) {
    if (file.size > 5_500_000) {
      setUploadNotice(`Ukuran "${file.name}" melebihi batas maksimal 5,5 MB.`);
      return;
    }
    setUploadingSlotId(uf.slotId);
    setUploadNotice(null);
    try {
      cacheSessionEvidenceFile(participant.id, uf.slotId, file, uf.label);
      const nextMeta: UploadedEvidenceFile = {
        ...uf,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type || 'application/octet-stream',
        uploadedAt: new Date().toISOString().slice(0, 10),
        storageFileId: uf.storageFileId || slotIdToFileDocId(uf.slotId),
        storedInCloud: true,
      };
      const fileId = await uploadSingleEvidenceFileToFirestore(participant.id, nextMeta, file);
      setCloudFileIds((prev) => {
        const next = new Set(prev);
        next.add(fileId);
        next.add(uf.slotId);
        return next;
      });
      const updatedAdminEvals: Record<string, AdminEvaluation> = {
        ...adminEvals,
        [itemId]: {
          ...adminEvals[itemId],
          fileUploaded: true,
          uploadedFiles: (adminEvals[itemId].uploadedFiles || []).map((existing) =>
            existing.slotId === uf.slotId ? nextMeta : existing
          ),
        },
      };
      setAdminEvals(updatedAdminEvals);
      await onUpdate({
        ...participant,
        adminEvaluations: updatedAdminEvals,
      });
      setUploadNotice(`Berkas "${uf.label}" berhasil diperbarui & tersimpan di server.`);
    } catch (err) {
      setUploadNotice(
        `Gagal mengunggah "${file.name}": ${err instanceof Error ? err.message : 'izin ditolak'}`
      );
    } finally {
      setUploadingSlotId(null);
    }
  }

  async function handleUploadLegacyItemFile(
    itemId: string,
    itemLabel: string,
    file: File
  ) {
    if (file.size > 5_500_000) {
      setUploadNotice(`Ukuran "${file.name}" melebihi batas maksimal 5,5 MB.`);
      return;
    }
    const slotId = `${itemId}-file`;
    setUploadingSlotId(slotId);
    setUploadNotice(null);
    try {
      cacheSessionEvidenceFile(participant.id, slotId, file, itemLabel);
      const nextMeta: UploadedEvidenceFile = {
        slotId,
        label: itemLabel,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type || 'application/octet-stream',
        uploadedAt: new Date().toISOString().slice(0, 10),
        storageFileId: slotIdToFileDocId(slotId),
        storedInCloud: true,
      };
      const fileId = await uploadSingleEvidenceFileToFirestore(participant.id, nextMeta, file);
      setCloudFileIds((prev) => {
        const next = new Set(prev);
        next.add(fileId);
        next.add(slotId);
        return next;
      });
      const updatedAdminEvals: Record<string, AdminEvaluation> = {
        ...adminEvals,
        [itemId]: {
          ...adminEvals[itemId],
          fileUploaded: true,
          fileName: file.name,
          uploadedFiles: [nextMeta],
        },
      };
      setAdminEvals(updatedAdminEvals);
      setExpandedFileItems((prev) => ({ ...prev, [itemId]: true }));
      await onUpdate({
        ...participant,
        adminEvaluations: updatedAdminEvals,
      });
      setUploadNotice(`Berkas "${itemLabel}" berhasil diunggah & siap dibuka online.`);
    } catch (err) {
      setUploadNotice(
        `Gagal mengunggah "${file.name}": ${err instanceof Error ? err.message : 'izin ditolak'}`
      );
    } finally {
      setUploadingSlotId(null);
    }
  }

  function handleToggleExpandAll() {
    if (allExpanded) {
      setExpandedFileItems({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const item of sop.administrasi) {
      if ((adminEvals[item.id]?.uploadedFiles?.length || 0) > 0) {
        next[item.id] = true;
      }
    }
    setExpandedFileItems(next);
  }

  const [interviewEvals, setInterviewEvals] = useState<Record<string, InterviewEvaluation>>(() => {
    const copy: Record<string, InterviewEvaluation> = {};
    for (const item of sop.wawancara) {
      copy[item.id] = participant.interviewEvaluations[item.id] || {
        score: null,
        catatan: '',
      };
    }
    return copy;
  });
  const [interviewSummaryNote, setInterviewSummaryNote] = useState(
    participant.interviewSummaryNote || ''
  );
  const [gelarKaryaJudul, setGelarKaryaJudul] = useState(participant.gelarKaryaJudul || '');
  const [klarifikasiNote, setKlarifikasiNote] = useState(participant.klarifikasiNote || '');
  const [sesiPelantikan, setSesiPelantikan] = useState(
    participant.sesiPelantikan || ''
  );
  const [tanggalPelantikan, setTanggalPelantikan] = useState(
    participant.tanggalPelantikan || '2026-04-18'
  );
  const [activeTab, setActiveTab] = useState<'admin' | 'wawancara' | 'pelantikan'>(() => {
    if (initialTab) return initialTab;
    if (role === 'kwarran') return 'wawancara';
    if (
      role === 'admin_kwarcab' &&
      participant.status === 'lolos_administrasi' &&
      canRoleScoreInterviewGolongan(role, participant.golongan)
    ) {
      return 'wawancara';
    }
    if (
      (role === 'admin_kwarcab' || role === 'super_admin') &&
      ['lulus_garuda', 'tervalidasi_pelantikan', 'dilantik'].includes(participant.status)
    ) {
      return 'pelantikan';
    }
    return 'admin';
  });

  const canScoreAdmin = role === 'pelatih_pusdik' || role === 'super_admin';
  const canReplaceFiles = role === 'gudep' || role === 'admin_kwarcab' || role === 'super_admin';
  const canScoreInterview = canRoleScoreInterviewGolongan(role, participant.golongan);
  const canValidateAndInaugurate = role === 'admin_kwarcab' || role === 'super_admin';
  const canKlarifikasiSubmit =
    (role === 'gudep' || role === 'admin_kwarcab' || role === 'super_admin') &&
    participant.status === 'revisi_klarifikasi';

  const scoreValues = sop.wawancara
    .map((item) => interviewEvals[item.id]?.score)
    .filter((s): s is number => typeof s === 'number' && !Number.isNaN(s));
  const avgScore =
    scoreValues.length > 0
      ? Number((scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length).toFixed(1))
      : undefined;

  async function runSave(actionKey: string, payload: Participant) {
    if (savingDecision) return;
    setSavingDecision(true);
    setSavingActionLabel(actionKey);
    setSaveError(null);
    try {
      await onUpdate(payload);
      onClose();
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan perubahan ke Cloud Firestore. Silakan coba lagi.'
      );
    } finally {
      setSavingDecision(false);
      setSavingActionLabel(null);
    }
  }

  function saveAdminDecision(nextStatus: Participant['status']) {
    const reviewerLabel =
      currentUserName?.trim() ||
      (role === 'pelatih_pusdik'
        ? 'Pelatih Pusdik'
        : 'Tim Seleksi Kwarcab Bojonegoro');
    void runSave(nextStatus, {
      ...participant,
      status: nextStatus,
      adminEvaluations: adminEvals,
      adminReviewer: reviewerLabel,
      adminReviewDate: new Date().toISOString().slice(0, 10),
      adminSummaryNote: adminSummaryNote.trim(),
    });
  }

  function saveKlarifikasi() {
    const fixed: Record<string, AdminEvaluation> = { ...adminEvals };
    for (const key of Object.keys(fixed)) {
      if (fixed[key].status === 'revisi') {
        fixed[key] = {
          ...fixed[key],
          status: 'belum',
          fileUploaded: true,
          fileName: `${key}_revisi_final.pdf`,
          catatan: `${fixed[key].catatan} (Telah diperbaiki oleh Gudep)`,
        };
      }
    }
    void runSave('terdaftar', {
      ...participant,
      status: 'terdaftar',
      adminEvaluations: fixed,
      klarifikasiNote: klarifikasiNote.trim() || 'Berkas perbaikan telah diunggah ulang oleh Gudep.',
    });
  }

  function saveInterviewDecision(nextStatus: Participant['status']) {
    const reviewerLabel =
      currentUserName?.trim() ||
      (role === 'kwarran'
        ? `Tim Penguji Kwarran ${participant.kwarran}`
        : 'Tim Penguji Kwarcab Bojonegoro');
    void runSave(nextStatus, {
      ...participant,
      status: nextStatus,
      interviewEvaluations: interviewEvals,
      interviewAverage: avgScore,
      interviewReviewer: reviewerLabel,
      interviewReviewDate: new Date().toISOString().slice(0, 10),
      interviewSummaryNote: interviewSummaryNote.trim(),
      gelarKaryaJudul: gelarKaryaJudul.trim(),
    });
  }

  function validateForPelantikan() {
    const codePrefix =
      participant.golongan === 'Siaga'
        ? 'S'
        : participant.golongan === 'Penggalang'
          ? 'G'
          : participant.golongan === 'Penegak'
            ? 'T'
            : 'D';
    const seq = participant.noRegistrasi.split('-').pop() || '001';
    const pelantikanCode = sesiPelantikan.trim();
    void runSave('tervalidasi_pelantikan', {
      ...participant,
      status: 'tervalidasi_pelantikan',
      nomorSk: participant.nomorSk || 'SK/014/KWC-BJN/IV/2026',
      nomorIdPelantikan: pelantikanCode || participant.nomorIdPelantikan,
      sesiPelantikan: pelantikanCode,
      tanggalPelantikan,
      gelarKaryaJudul: gelarKaryaJudul.trim() || participant.gelarKaryaJudul,
    });
  }

  function confirmInauguration() {
    const codePrefix =
      participant.golongan === 'Siaga'
        ? 'S'
        : participant.golongan === 'Penggalang'
          ? 'G'
          : participant.golongan === 'Penegak'
            ? 'T'
            : 'D';
    const seq = participant.noRegistrasi.split('-').pop() || '001';
    const pelantikanCode = sesiPelantikan.trim();
    void runSave('dilantik', {
      ...participant,
      status: 'dilantik',
      nomorSk: participant.nomorSk || 'SK/014/KWC-BJN/IV/2026',
      nomorIdPelantikan: pelantikanCode || participant.nomorIdPelantikan,
      nomorSertifikat:
        participant.nomorSertifikat || `SERT/GRD-${codePrefix}/2026/${seq.slice(-3)}`,
      sesiPelantikan: pelantikanCode,
      tanggalPelantikan,
    });
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
      <div className="bg-white w-full max-w-4xl h-full flex flex-col border-l border-stone-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="text-xs text-stone-500 flex flex-wrap items-center gap-x-2">
              <span className="font-mono tabular-nums">{participant.noRegistrasi}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold" style={{ color: sop.headerColor }}>
                {participant.golongan} Garuda ({participant.gender})
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${statusInfo.textClass}`}>{statusInfo.label}</span>
            </div>
            <h2 className="text-xl font-bold text-stone-900 mt-1 truncate">
              {participant.namaLengkap}
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              {participant.namaPangkalan} · Gudep {participant.gudepNomor} · Kwarran{' '}
              {participant.kwarran} · KTA {participant.ntaKta}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-stone-500 hover:text-stone-900 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-navigation tabs */}
        <div className="px-6 border-b border-stone-200 bg-stone-50 flex items-center justify-between gap-4 shrink-0 overflow-x-auto">
          <div className="flex items-center gap-6">
            <button
              onClick={() => setActiveTab('admin')}
              className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'admin'
                  ? 'border-[#231A16] text-stone-900'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              Administrasi & Berkas ({totalUploadedFiles} file)
            </button>
            <button
              onClick={() => setActiveTab('wawancara')}
              className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'wawancara'
                  ? 'border-[#231A16] text-stone-900'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              Seleksi Wawancara ({sop.wawancara.length})
            </button>
            <button
              onClick={() => setActiveTab('pelantikan')}
              className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'pelantikan'
                  ? 'border-[#231A16] text-stone-900'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              Validasi & Pelantikan
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 shrink-0 py-2">
            <button
              onClick={() => onPrintDocument(participant, 'kartu')}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-700 hover:text-stone-950 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Kartu
            </button>
            {['lulus_garuda', 'tervalidasi_pelantikan', 'dilantik'].includes(
              participant.status
            ) && (
              <>
                <span className="text-stone-300">·</span>
                <button
                  onClick={() => onPrintDocument(participant, 'id')}
                  className="text-[11px] font-medium text-stone-700 hover:text-stone-950 cursor-pointer"
                >
                  ID Pelantikan
                </button>
                <span className="text-stone-300">·</span>
                <button
                  onClick={() => onPrintDocument(participant, 'sertifikat')}
                  className="text-[11px] font-semibold text-amber-800 hover:text-amber-950 cursor-pointer"
                >
                  E-Sertifikat
                </button>
              </>
            )}
          </div>
        </div>

        {/* Assessor Assignment Bar for Admin Kwarcab / Super Admin */}
        {canValidateAndInaugurate && (
          <div className="px-6 py-3 bg-stone-50 border-b border-stone-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs shrink-0">
            <label className="space-y-1">
              <span className="font-semibold text-stone-700">
                Penilai Administrasi (Khusus {participant.golongan})
              </span>
              <select
                value={
                  adminAssessors.some((a) => a.id === participant.assignedAdminAssessorId)
                    ? participant.assignedAdminAssessorId || ''
                    : ''
                }
                onChange={(e) => {
                  setSaveError(null);
                  void Promise.resolve(
                    onUpdate({
                      ...participant,
                      assignedAdminAssessorId: e.target.value || undefined,
                    })
                  ).catch((err) => {
                    setSaveError(
                      err instanceof Error ? err.message : 'Gagal memperbarui penilai.'
                    );
                  });
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-stone-300 bg-white text-stone-800"
              >
                <option value="">
                  {adminAssessors.length === 0
                    ? `Belum ada pelatih ${participant.golongan}`
                    : 'Belum ditugaskan'}
                </option>
                {adminAssessors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nama}
                  </option>
                ))}
              </select>
            </label>
            <div className="space-y-1 flex flex-col justify-center">
              <span className="font-semibold text-stone-700">
                Penilai Wawancara (Berbasis Kwarran)
              </span>
              <div className="px-2.5 py-1.5 text-xs border border-stone-200 bg-white text-stone-700">
                Kwarran {participant.kwarran} — via template Excel / input akun Kwarran
              </div>
            </div>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'admin' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-stone-50 border border-stone-200 text-xs">
                <div className="flex items-center gap-2 text-stone-700 min-w-0">
                  <FileText className="w-4 h-4 text-amber-800 shrink-0" />
                  <span>
                    Total <strong>{totalUploadedFiles} file</strong> bukti terlampir. Klik baris
                    atau tombol <strong>Buka</strong> untuk menampilkan isi file.
                  </span>
                </div>
                {totalUploadedFiles > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleExpandAll}
                    className="px-2.5 py-1 text-[11px] font-semibold border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 cursor-pointer shrink-0"
                  >
                    {allExpanded ? 'Tutup semua daftar' : 'Buka semua daftar'}
                  </button>
                )}
              </div>

              {uploadNotice && (
                <div className="px-3.5 py-2 text-xs bg-amber-50 border border-amber-200 text-amber-900">
                  {uploadNotice}
                </div>
              )}

              {canKlarifikasiSubmit && (
                <div className="p-4 bg-amber-50 border border-amber-200 space-y-3">
                  <div className="text-xs font-semibold text-amber-900">
                    Tahap Klarifikasi & Validasi — Perbaikan Berkas
                  </div>
                  <p className="text-xs text-amber-800">
                    Pelatih Pusdik meminta perbaikan pada butir bertanda &ldquo;Perlu Revisi&rdquo;.
                    Unggah ulang / konfirmasi perbaikan di bawah ini agar dapat diverifikasi kembali.
                  </p>
                  <input
                    type="text"
                    value={klarifikasiNote}
                    onChange={(e) => setKlarifikasiNote(e.target.value)}
                    placeholder="Catatan perbaikan dari Gudep (contoh: Foto TKK tampak samping kiri sudah diperjelas)"
                    className="w-full px-3 py-2 text-xs border border-amber-300 bg-white"
                  />
                  <button
                    type="button"
                    disabled={savingDecision}
                    onClick={saveKlarifikasi}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingActionLabel === 'terdaftar'
                      ? 'Menyimpan...'
                      : 'Kirim Ulang Perbaikan Berkas'}
                  </button>
                </div>
              )}

              <div className="border border-stone-200 divide-y divide-stone-200">
                {sop.administrasi.map((item) => {
                  const ev: AdminEvaluation = adminEvals[item.id] || {
                    status: 'belum',
                    catatan: '',
                    fileUploaded: false,
                    fileName: '',
                    uploadedFiles: [],
                  };
                  return (
                    <div key={item.id} className="p-4 space-y-2.5 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-stone-900">
                            {item.no}. {item.materi}
                          </div>
                          <div className="text-stone-600 mt-0.5 leading-relaxed whitespace-pre-line">
                            {item.buktiFisik}
                          </div>
                          {item.catatanKhusus && participant.gender === 'Putri' && (
                            <div className="mt-1.5 text-red-700 italic">{item.catatanKhusus}</div>
                          )}
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="font-mono text-[11px] text-stone-500">
                              Berkas:{' '}
                              {ev.uploadedFiles && ev.uploadedFiles.length > 0
                                ? `${ev.uploadedFiles.length} file terlampir`
                                : ev.fileUploaded
                                  ? ev.fileName || 'terlampir.pdf'
                                  : 'Belum diunggah'}
                            </span>
                            {ev.uploadedFiles && ev.uploadedFiles.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedFileItems((prev) => ({
                                    ...prev,
                                    [item.id]: !prev[item.id],
                                  }))
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 hover:text-amber-950 cursor-pointer"
                              >
                                {expandedFileItems[item.id]
                                  ? 'Sembunyikan daftar file'
                                  : `Lihat ${ev.uploadedFiles.length} file`}
                                {expandedFileItems[item.id] ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>

                          {expandedFileItems[item.id] && ev.uploadedFiles && (
                            <div className="mt-2 border border-stone-200 bg-stone-50 max-h-64 overflow-y-auto divide-y divide-stone-200">
                              {ev.uploadedFiles.map((uf) => {
                                const fileDocId = uf.storageFileId || slotIdToFileDocId(uf.slotId);
                                const isAvailableLocally = Boolean(
                                  getCachedEvidencePreview(participant.id, uf.slotId) ||
                                    getCachedEvidencePreview('draft', uf.slotId)
                                );
                                const isAvailableInCloud =
                                  Boolean(uf.storedInCloud) ||
                                  cloudFileIds.has(fileDocId) ||
                                  cloudFileIds.has(uf.slotId);
                                const isAvailable =
                                  isAvailableLocally || isAvailableInCloud || Boolean(uf.fileUrl);
                                return (
                                  <div
                                    key={uf.slotId}
                                    className="px-3 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-[11px] hover:bg-amber-50/40 transition-colors"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => void handleOpenEvidenceFile(uf)}
                                      className="min-w-0 flex-1 text-left cursor-pointer group"
                                    >
                                      <span className="font-semibold text-stone-900 group-hover:text-amber-900 group-hover:underline">
                                        {uf.label}
                                      </span>
                                      <span className="mx-1.5 text-stone-300">·</span>
                                      <span className="font-mono text-stone-600 break-all">
                                        {uf.fileName}
                                      </span>
                                      <span className="ml-1.5 text-stone-400 font-mono">
                                        ({formatFileSize(uf.fileSize)})
                                      </span>
                                      {cloudStatusLoaded && (
                                        <span
                                          className={`ml-2 text-[10px] font-medium ${
                                            isAvailable ? 'text-emerald-700' : 'text-stone-400'
                                          }`}
                                        >
                                          {isAvailable ? '· Tersedia' : '· Belum diunggah'}
                                        </span>
                                      )}
                                    </button>

                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => void handleOpenEvidenceFile(uf)}
                                        className={`inline-flex items-center gap-1 underline font-semibold cursor-pointer text-[11px] whitespace-nowrap ${
                                          isAvailable
                                            ? 'text-amber-800 hover:text-amber-950'
                                            : 'text-stone-600 hover:text-stone-900'
                                        }`}
                                        title="Buka & tampilkan isi file"
                                      >
                                        <span>Buka</span>
                                        <ExternalLink className="w-3 h-3" />
                                      </button>
                                      {canReplaceFiles && (
                                        <label
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 cursor-pointer text-[11px] font-medium"
                                          title="Unggah / ganti file asli ke server"
                                        >
                                          <Upload className="w-3 h-3" />
                                          {uploadingSlotId === uf.slotId ? '...' : 'Ganti'}
                                          <input
                                            type="file"
                                            accept=".pdf,.jpg,.jpeg,.png"
                                            className="sr-only"
                                            disabled={uploadingSlotId === uf.slotId}
                                            onChange={(e) => {
                                              const file = e.target.files?.[0];
                                              if (file) {
                                                void handleReplaceEvidenceFile(item.id, uf, file);
                                              }
                                              e.target.value = '';
                                            }}
                                          />
                                        </label>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {(!ev.uploadedFiles || ev.uploadedFiles.length === 0) && (
                            <div className="mt-2 border border-stone-200 bg-stone-50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="min-w-0">
                                <span className="font-mono text-stone-700 break-all">
                                  {ev.fileName || `${item.materi.toLowerCase().replace(/\s+/g, '_')}.pdf`}
                                </span>
                                {cloudStatusLoaded && (
                                  <span className="ml-2 text-[10px] font-medium text-amber-700">
                                    · Belum ada file asli di server
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {ev.fileUploaded && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleOpenEvidenceFile({
                                        slotId: `${item.id}-file`,
                                        label: item.materi,
                                        fileName:
                                          ev.fileName ||
                                          `${item.materi.toLowerCase().replace(/\s+/g, '_')}.pdf`,
                                        fileSize: 0,
                                        fileType: 'application/pdf',
                                        uploadedAt: participant.tanggalDaftar,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 underline font-semibold text-amber-800 hover:text-amber-950 text-[11px] cursor-pointer whitespace-nowrap"
                                    title="Buka & tampilkan isi file"
                                  >
                                    <span>Buka</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </button>
                                )}
                                {canReplaceFiles && (
                                  <label
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer text-[11px] font-semibold"
                                    title="Unggah file bukti asli ke server"
                                  >
                                    <Upload className="w-3 h-3" />
                                    {uploadingSlotId === `${item.id}-file` ? '...' : 'Unggah'}
                                    <input
                                      type="file"
                                      accept=".pdf,.jpg,.jpeg,.png"
                                      className="sr-only"
                                      disabled={uploadingSlotId === `${item.id}-file`}
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                          void handleUploadLegacyItemFile(
                                            item.id,
                                            item.materi,
                                            file
                                          );
                                        }
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="shrink-0 sm:w-44">
                          <select
                            disabled={!canScoreAdmin}
                            value={ev.status}
                            onChange={(e) =>
                              setAdminEvals((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...(prev[item.id] || ev),
                                  status: e.target.value as AdminItemResult,
                                },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-medium border border-stone-300 bg-white disabled:bg-stone-50 disabled:text-stone-600"
                          >
                            <option value="belum">Belum Dinilai</option>
                            <option value="memenuhi">Memenuhi</option>
                            <option value="revisi">Perlu Revisi</option>
                            <option value="tidak_memenuhi">Tidak Memenuhi</option>
                          </select>
                        </div>
                      </div>

                      {canScoreAdmin ? (
                        <input
                          type="text"
                          value={ev.catatan}
                          onChange={(e) =>
                            setAdminEvals((prev) => ({
                              ...prev,
                              [item.id]: { ...(prev[item.id] || ev), catatan: e.target.value },
                            }))
                          }
                          placeholder="Catatan verifikator Pelatih Pusdik..."
                          className="w-full px-3 py-1.5 text-xs border border-stone-200 bg-stone-50 focus:bg-white focus:border-stone-500 focus:outline-none"
                        />
                      ) : (
                        ev.catatan && (
                          <div className="text-stone-600 bg-stone-50 px-3 py-1.5 border border-stone-100">
                            Catatan: {ev.catatan}
                          </div>
                        )
                      )}
                    </div>
                  );
                })}
              </div>

              <label className="block text-xs space-y-1.5">
                <span className="font-semibold text-stone-700">
                  Ringkasan Berita Acara Seleksi Administrasi
                </span>
                <textarea
                  rows={2}
                  disabled={!canScoreAdmin}
                  value={adminSummaryNote}
                  onChange={(e) => setAdminSummaryNote(e.target.value)}
                  placeholder="Ringkasan hasil verifikasi keseluruhan berkas..."
                  className="w-full px-3 py-2 text-xs border border-stone-300 bg-white disabled:bg-stone-50"
                />
              </label>

              {participant.adminReviewer && (
                <div className="text-xs text-stone-500">
                  Terakhir diperiksa oleh {participant.adminReviewer} pada{' '}
                  <span className="font-mono">{participant.adminReviewDate}</span>.
                </div>
              )}

              {saveError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs bg-red-50 border border-red-200 text-red-900 leading-relaxed"
                >
                  <strong>Gagal menyimpan:</strong> {saveError}
                </div>
              )}

              {canScoreAdmin && (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t border-stone-200">
                  <button
                    type="button"
                    disabled={savingDecision}
                    onClick={() => saveAdminDecision('tidak_lolos_admin')}
                    className="px-3.5 py-2 text-xs font-medium border border-red-200 text-red-800 bg-red-50 hover:bg-red-100 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {savingActionLabel === 'tidak_lolos_admin'
                      ? 'Menyimpan...'
                      : 'Belum Lolos Admin'}
                  </button>
                  <button
                    type="button"
                    disabled={savingDecision}
                    onClick={() => saveAdminDecision('revisi_klarifikasi')}
                    className="px-3.5 py-2 text-xs font-medium border border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {savingActionLabel === 'revisi_klarifikasi'
                      ? 'Menyimpan...'
                      : 'Minta Klarifikasi / Revisi'}
                  </button>
                  <button
                    type="button"
                    disabled={savingDecision}
                    onClick={() => saveAdminDecision('lolos_administrasi')}
                    className="px-4 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {savingActionLabel === 'lolos_administrasi'
                      ? 'Menyimpan...'
                      : 'Tetapkan Lolos Administrasi'}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'wawancara' && (
            <div className="space-y-5">
              {!canScoreInterview && (
                <div className="px-4 py-3 bg-stone-50 border border-stone-200 text-xs text-stone-700 leading-relaxed">
                  Mode baca saja: Penilaian wawancara golongan{' '}
                  <strong>{participant.golongan}</strong> dikelola melalui{' '}
                  <strong>{getInterviewAuthorityLabel(participant.golongan)}</strong>
                  {participant.golongan === 'Siaga' || participant.golongan === 'Penggalang'
                    ? ` (Kwarran ${participant.kwarran})`
                    : ''}
                  .
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-stone-50 border border-stone-200">
                <div className="text-xs text-stone-600">
                  Ambang kelulusan wawancara Kwarcab Bojonegoro: rata-rata nilai minimal{' '}
                  <span className="font-mono font-semibold text-stone-900">75.0</span>
                </div>
                <div className="text-sm font-bold text-stone-900 font-mono tabular-nums">
                  Rata-rata: {typeof avgScore === 'number' ? avgScore.toFixed(1) : '—'}
                </div>
              </div>

              <div className="border border-stone-200 divide-y divide-stone-200">
                {sop.wawancara.map((item) => {
                  const ev = interviewEvals[item.id];
                  return (
                    <div key={item.id} className="p-4 space-y-2.5 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold text-stone-900">
                            {item.no}. {item.materi}
                          </div>
                          <div className="text-stone-600 mt-0.5 leading-relaxed whitespace-pre-line">
                            {item.uraian}
                          </div>
                          <div className="text-[11px] text-stone-500 mt-1">
                            Bukti fisik: {item.buktiFisik}
                          </div>
                        </div>

                        <label className="shrink-0 sm:w-28 space-y-1">
                          <span className="text-[11px] font-medium text-stone-500">Skor (0–100)</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            disabled={!canScoreInterview}
                            value={ev.score ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const num = raw === '' ? null : Math.max(0, Math.min(100, Number(raw)));
                              setInterviewEvals((prev) => ({
                                ...prev,
                                [item.id]: { ...(prev[item.id] || ev), score: num },
                              }));
                            }}
                            className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-stone-300 bg-white disabled:bg-stone-50"
                          />
                        </label>
                      </div>

                      {canScoreInterview ? (
                        <input
                          type="text"
                          value={ev.catatan}
                          onChange={(e) =>
                            setInterviewEvals((prev) => ({
                              ...prev,
                              [item.id]: { ...(prev[item.id] || ev), catatan: e.target.value },
                            }))
                          }
                          placeholder="Catatan penilaian penguji wawancara..."
                          className="w-full px-3 py-1.5 text-xs border border-stone-200 bg-stone-50 focus:bg-white focus:border-stone-500 focus:outline-none"
                        />
                      ) : (
                        ev.catatan && (
                          <div className="text-stone-600 bg-stone-50 px-3 py-1.5 border border-stone-100">
                            Catatan: {ev.catatan}
                          </div>
                        )
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-4">
                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">
                    Judul Karya untuk Gelar Karya Pramuka Garuda (Tahap 12)
                  </span>
                  <input
                    type="text"
                    disabled={!canScoreInterview && !canValidateAndInaugurate}
                    value={gelarKaryaJudul}
                    onChange={(e) => setGelarKaryaJudul(e.target.value)}
                    placeholder="Contoh: Kerajinan Anyaman Bambu / Proyek Wirausaha Remaja"
                    className="w-full px-3 py-2 text-xs border border-stone-300 bg-white disabled:bg-stone-50"
                  />
                </label>

                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">Catatan Akhir Penguji</span>
                  <textarea
                    rows={2}
                    disabled={!canScoreInterview}
                    value={interviewSummaryNote}
                    onChange={(e) => setInterviewSummaryNote(e.target.value)}
                    placeholder="Catatan kelebihan, rekomendasi pembinaan, dan kesimpulan kelulusan..."
                    className="w-full px-3 py-2 text-xs border border-stone-300 bg-white disabled:bg-stone-50"
                  />
                </label>
              </div>

              {saveError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs bg-red-50 border border-red-200 text-red-900 leading-relaxed"
                >
                  <strong>Gagal menyimpan:</strong> {saveError}
                </div>
              )}

              {canScoreInterview && (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t border-stone-200">
                  <button
                    type="button"
                    disabled={savingDecision}
                    onClick={() => saveInterviewDecision('belum_lulus_wawancara')}
                    className="px-3.5 py-2 text-xs font-medium border border-red-200 text-red-800 bg-red-50 hover:bg-red-100 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {savingActionLabel === 'belum_lulus_wawancara'
                      ? 'Menyimpan...'
                      : 'Belum Lulus Wawancara'}
                  </button>
                  <button
                    type="button"
                    disabled={savingDecision}
                    onClick={() => saveInterviewDecision('lulus_garuda')}
                    className="px-4 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {savingActionLabel === 'lulus_garuda'
                      ? 'Menyimpan...'
                      : 'Tetapkan Lulus Pramuka Garuda'}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'pelantikan' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border border-stone-200 p-5 bg-stone-50/70">
                <div>
                  <div className="text-stone-500">Nomor SK Pelantikan</div>
                  <div className="font-mono font-semibold text-stone-900 mt-0.5">
                    {participant.nomorSk || 'Belum diterbitkan'}
                  </div>
                </div>
                <div>
                  <div className="text-stone-500">ID Pelantikan (Banjar–Saf)</div>
                  <div className="font-mono font-semibold text-stone-900 mt-0.5">
                    {sesiPelantikan.trim() || participant.sesiPelantikan || 'Belum ditentukan'}
                  </div>
                </div>
                <div>
                  <div className="text-stone-500">Nomor E-Sertifikat</div>
                  <div className="font-mono font-semibold text-stone-900 mt-0.5">
                    {participant.nomorSertifikat || 'Diterbitkan saat konfirmasi pelantikan'}
                  </div>
                </div>
                <div>
                  <div className="text-stone-500">Gelar Karya Produktif</div>
                  <div className="font-medium text-stone-900 mt-0.5">
                    {participant.gelarKaryaJudul || 'Belum dicatat'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">
                    Kode ID Pelantikan (Banjar–Saf)
                  </span>
                  <input
                    type="text"
                    disabled={!canValidateAndInaugurate}
                    value={sesiPelantikan}
                    onChange={(e) => setSesiPelantikan(e.target.value)}
                    placeholder="Contoh: 25A (Banjar 25, Saf A)"
                    className="w-full px-3 py-2 text-xs border border-stone-300 bg-white font-mono disabled:bg-stone-50"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Tanggal Pelantikan</span>
                  <input
                    type="date"
                    disabled={!canValidateAndInaugurate}
                    value={tanggalPelantikan}
                    onChange={(e) => setTanggalPelantikan(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 bg-white font-mono disabled:bg-stone-50"
                  />
                </label>
              </div>

              {saveError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs bg-red-50 border border-red-200 text-red-900 leading-relaxed"
                >
                  <strong>Gagal menyimpan:</strong> {saveError}
                </div>
              )}

              {canValidateAndInaugurate && (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t border-stone-200">
                  <button
                    type="button"
                    disabled={savingDecision}
                    onClick={validateForPelantikan}
                    className="px-4 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-900 hover:bg-stone-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {savingActionLabel === 'tervalidasi_pelantikan'
                      ? 'Menyimpan...'
                      : 'Validasi & Terbitkan ID Pelantikan'}
                  </button>
                  <button
                    type="button"
                    disabled={savingDecision}
                    onClick={confirmInauguration}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {savingActionLabel === 'dilantik'
                      ? 'Menyimpan...'
                      : 'Konfirmasi Dilantik & Terbitkan E-Sertifikat'}
                  </button>
                </div>
              )}

              <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => onPrintDocument(participant, 'kartu')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Kartu Peserta
                </button>
                <button
                  onClick={() => onPrintDocument(participant, 'id')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak ID Pelantikan
                </button>
                <button
                  onClick={() => onPrintDocument(participant, 'sertifikat')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-amber-800 text-white hover:bg-amber-900 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak E-Sertifikat
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      {previewState && (
        <EvidencePreviewModal
          title={previewState.title}
          subtitle={previewState.subtitle}
          loading={previewState.loading}
          error={previewState.error}
          preview={previewState.preview}
          onClose={() => setPreviewState(null)}
        />
      )}
    </div>
  );
}
