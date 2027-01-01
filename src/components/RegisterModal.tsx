import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, FileText, Trash2, Upload, X } from 'lucide-react';
import { formatFileSize, registerSessionFilePreview } from '../data/roleConfig';
import {
  cacheSessionEvidenceFile,
  getCachedEvidencePreview,
  slotIdToFileDocId,
  type ResolvedEvidencePreview,
} from '../lib/evidenceStorage';
import { EvidencePreviewModal } from './EvidencePreviewModal';
import {
  checkAgeEligibility,
  formatTanggalIdPanjang,
  GOLONGAN_ORDER,
  KWARRAN_BOJONEGORO,
  MAX_AGE_BY_GOLONGAN,
  SOP_DATA,
} from '../data/sopData';
import {
  buildBatchRegNo,
  buildYearGolonganRegNo,
  getNextRegSeqForGolongan,
} from '../data/batchSeed';
import { findMatchingMasterForRegistration } from '../data/masterDatabaseSeed';
import type {
  AdminEvaluation,
  GarudaMaster,
  Gender,
  Golongan,
  InterviewEvaluation,
  Participant,
  SelectionBatch,
  UploadedEvidenceFile,
  UserAccount,
} from '../types';

interface RegisterModalProps {
  currentUser: UserAccount;
  pelantikanDate: string;
  activeBatch?: SelectionBatch | null;
  defaultKwarran?: string;
  nextSequenceNumber: number;
  existingParticipants?: Participant[];
  garudaMasters?: GarudaMaster[];
  onClose: () => void;
  onCreate: (participant: Participant, rawFiles: Record<string, File>) => void;
}

const ACCEPTED_MIME = '.pdf,.jpg,.jpeg,.png';

export function RegisterModal({
  currentUser,
  pelantikanDate,
  activeBatch = null,
  defaultKwarran = 'Sukosewu',
  nextSequenceNumber,
  existingParticipants = [],
  garudaMasters = [],
  onClose,
  onCreate,
}: RegisterModalProps) {
  const isGudep = currentUser.role === 'gudep';
  const isApprovedGudep = !isGudep || currentUser.status === 'disetujui';

  const [namaLengkap, setNamaLengkap] = useState('');
  const [gender, setGender] = useState<Gender>('Putra');
  const [tempatLahir, setTempatLahir] = useState('Bojonegoro');
  const [tanggalLahir, setTanggalLahir] = useState('2012-05-10');
  const [golongan, setGolongan] = useState<Golongan>('Siaga');
  const [ntaKta, setNtaKta] = useState('');
  const [kwarran, setKwarran] = useState(
    isGudep && currentUser.kwarran ? currentUser.kwarran : defaultKwarran
  );
  const [gudepNomor, setGudepNomor] = useState(
    isGudep && currentUser.gudepNomor ? currentUser.gudepNomor : ''
  );
  const [namaPangkalan, setNamaPangkalan] = useState(
    isGudep && currentUser.namaPangkalan ? currentUser.namaPangkalan : ''
  );
  const [namaPembina, setNamaPembina] = useState(isGudep ? currentUser.nama : '');
  const [noHpPembina, setNoHpPembina] = useState(
    isGudep && currentUser.noHp ? currentUser.noHp : ''
  );

  // Key: slotId -> UploadedEvidenceFile
  const [uploadedMap, setUploadedMap] = useState<Record<string, UploadedEvidenceFile>>({});
  const rawFilesRef = useRef<Record<string, File>>({});
  const [previewState, setPreviewState] = useState<{
    title: string;
    preview: ResolvedEvidencePreview | null;
  } | null>(null);
  const [linkedMaster, setLinkedMaster] = useState<GarudaMaster | null>(null);
  const [error, setError] = useState('');

  const sop = SOP_DATA[golongan];
  const previewYear = activeBatch?.tahun ?? new Date().getFullYear();
  const nextSeqForGolongan = useMemo(() => {
    if (existingParticipants.length === 0) return Math.max(1, nextSequenceNumber);
    return getNextRegSeqForGolongan(
      existingParticipants,
      golongan,
      previewYear,
      activeBatch?.id,
      activeBatch?.batchCode
    );
  }, [existingParticipants, golongan, previewYear, activeBatch?.id, activeBatch?.batchCode, nextSequenceNumber]);
  const previewNoReg = activeBatch
    ? buildBatchRegNo(activeBatch.tahun, activeBatch.batchNumber, nextSeqForGolongan, golongan)
    : buildYearGolonganRegNo(previewYear, golongan, nextSeqForGolongan);

  const matchingMaster = useMemo(() => {
    if (linkedMaster || garudaMasters.length === 0) return null;
    if (!namaLengkap.trim() && !ntaKta.trim()) return null;
    return findMatchingMasterForRegistration(
      {
        namaLengkap,
        tanggalLahir,
        gender,
        ntaKta,
        kwarranAsal: kwarran,
        gudepAsalNomor: gudepNomor,
      },
      garudaMasters
    );
  }, [linkedMaster, garudaMasters, namaLengkap, tanggalLahir, gender, ntaKta, kwarran, gudepNomor]);

  const ageCheck = useMemo(
    () => checkAgeEligibility(tanggalLahir, pelantikanDate, golongan),
    [tanggalLahir, pelantikanDate, golongan]
  );
  const isAgeBlocked = ageCheck ? !ageCheck.valid : true;

  const allRequiredSlots = useMemo(() => {
    const slots: Array<{
      itemId: string;
      slotId: string;
      label: string;
      isTkk: boolean;
      tingkat?: 'Utama' | 'Madya' | 'Purwa' | 'Purwa/Madya/Utama';
    }> = [];
    for (const item of sop.administrasi) {
      for (const s of item.evidenceSlots || []) {
        slots.push({ itemId: item.id, slotId: s.id, label: s.label, isTkk: false });
      }
      if (item.isTkkGroup) {
        for (const tkk of sop.tkkConfig.slots) {
          slots.push({
            itemId: item.id,
            slotId: tkk.slotId,
            label: tkk.label,
            isTkk: true,
            tingkat: tkk.tingkat,
          });
        }
      }
    }
    return slots;
  }, [sop]);

  const totalRequiredCount = allRequiredSlots.length;
  const uploadedCount = allRequiredSlots.filter((s) => Boolean(uploadedMap[s.slotId])).length;
  const tkkUploadedCount = sop.tkkConfig.slots.filter((t) => Boolean(uploadedMap[t.slotId])).length;
  const missingCount = totalRequiredCount - uploadedCount;

  function storeSingleFile(
    slotId: string,
    label: string,
    file: File,
    tkkTingkat?: 'Utama' | 'Madya' | 'Purwa' | 'Purwa/Madya/Utama'
  ) {
    if (file.size > 5_500_000) {
      setError(`Ukuran file "${file.name}" melebihi batas maksimal 5,5 MB.`);
      return;
    }
    registerSessionFilePreview(slotId, file);
    cacheSessionEvidenceFile('draft', slotId, file, label);
    rawFilesRef.current[slotId] = file;
    const meta: UploadedEvidenceFile = {
      slotId,
      label,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type || 'application/octet-stream',
      uploadedAt: new Date().toISOString().slice(0, 10),
      storageFileId: slotIdToFileDocId(slotId),
      tkkTingkat:
        tkkTingkat === 'Utama' || tkkTingkat === 'Madya' || tkkTingkat === 'Purwa'
          ? tkkTingkat
          : undefined,
    };
    setUploadedMap((prev) => ({ ...prev, [slotId]: meta }));
    setError('');
  }

  function removeFile(slotId: string) {
    delete rawFilesRef.current[slotId];
    setUploadedMap((prev) => {
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
  }

  function openDraftPreview(slotId: string, label: string) {
    const cached = getCachedEvidencePreview('draft', slotId);
    if (!cached) return;
    setPreviewState({ title: label, preview: cached });
  }

  function handleBulkTkkUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploadedMap((prev) => {
      const next = { ...prev };
      const emptySlots = sop.tkkConfig.slots.filter((t) => !next[t.slotId]);
      let fileIdx = 0;
      for (const slot of emptySlots) {
        if (fileIdx >= files.length) break;
        const file = files[fileIdx++];
        if (file.size > 5_500_000) continue;
        registerSessionFilePreview(slot.slotId, file);
        cacheSessionEvidenceFile('draft', slot.slotId, file, slot.label);
        rawFilesRef.current[slot.slotId] = file;
        next[slot.slotId] = {
          slotId: slot.slotId,
          label: slot.label,
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type || 'application/octet-stream',
          uploadedAt: new Date().toISOString().slice(0, 10),
          storageFileId: slotIdToFileDocId(slot.slotId),
          tkkTingkat:
            slot.tingkat === 'Utama' || slot.tingkat === 'Madya' || slot.tingkat === 'Purwa'
              ? slot.tingkat
              : undefined,
        };
      }
      return next;
    });
    setError('');
    e.target.value = '';
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isApprovedGudep) {
      setError('Akun Gudep Anda belum disetujui Admin Kwarcab.');
      return;
    }
    if (!namaLengkap.trim() || !ntaKta.trim() || !namaPangkalan.trim() || !gudepNomor.trim()) {
      setError(
        'Mohon lengkapi nama peserta, nomor KTA Ayo Pramuka, nomor Gudep, dan nama pangkalan.'
      );
      return;
    }
    if (!ageCheck || !ageCheck.valid) {
      setError(
        ageCheck
          ? `Pendaftaran tidak dapat dilanjutkan: ${ageCheck.message}`
          : 'Mohon isi tanggal lahir peserta yang valid.'
      );
      return;
    }
    if (missingCount > 0) {
      setError(
        `Masih ada ${missingCount} file bukti administrasi / sertifikat TKK yang belum diunggah. Setiap bukti wajib diunggah dalam 1 file terpisah.`
      );
      return;
    }

    const adminEvaluations: Record<string, AdminEvaluation> = {};

    for (const item of sop.administrasi) {
      const itemFiles: UploadedEvidenceFile[] = [];
      for (const s of item.evidenceSlots || []) {
        if (uploadedMap[s.id]) itemFiles.push(uploadedMap[s.id]);
      }
      if (item.isTkkGroup) {
        for (const tkk of sop.tkkConfig.slots) {
          if (uploadedMap[tkk.slotId]) itemFiles.push(uploadedMap[tkk.slotId]);
        }
      }
      adminEvaluations[item.id] = {
        status: 'belum',
        catatan: '',
        fileUploaded: itemFiles.length > 0,
        fileName: `${itemFiles.length} file terlampir`,
        uploadedFiles: itemFiles,
      };
    }

    const interviewEvaluations: Record<string, InterviewEvaluation> = {};
    for (const item of sop.wawancara) {
      interviewEvaluations[item.id] = {
        score: null,
        catatan: '',
      };
    }

    const generatedNoReg = previewNoReg;

    const newParticipant: Participant = {
      id: `p-${Date.now()}`,
      masterId: linkedMaster?.id,
      idInduk: linkedMaster?.idInduk,
      batchId: activeBatch?.id,
      batchCode: activeBatch?.batchCode,
      batchNumber: activeBatch?.batchNumber,
      noRegistrasi: generatedNoReg,
      namaLengkap: namaLengkap.trim(),
      gender,
      tempatLahir: tempatLahir.trim() || 'Bojonegoro',
      tanggalLahir,
      golongan,
      ntaKta: ntaKta.trim(),
      kwarran,
      gudepNomor: gudepNomor.trim(),
      namaPangkalan: namaPangkalan.trim(),
      namaPembina: namaPembina.trim() || '-',
      noHpPembina: noHpPembina.trim() || '-',
      tanggalDaftar: new Date().toISOString().slice(0, 10),
      tanggalPelantikan: pelantikanDate,
      registeredByAccountId: currentUser.id,
      status: 'terdaftar',
      adminEvaluations,
      interviewEvaluations,
    };

    onCreate(newParticipant, { ...rawFilesRef.current });
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-stone-200 w-full max-w-4xl max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-lg font-bold text-stone-900">
              Pendaftaran Calon Pramuka Garuda
            </h2>
            <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
              {activeBatch ? `${activeBatch.namaBatch} (${activeBatch.batchCode}) · ` : ''}
              No. Registrasi otomatis ({golongan}):{' '}
              <span className="font-mono font-semibold text-stone-800">{previewNoReg}</span>{' '}
              · Kelengkapan berkas: {uploadedCount}/{totalRequiredCount} file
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

        {!isApprovedGudep ? (
          <div className="p-8 space-y-4">
            <div className="p-5 border border-amber-200 bg-amber-50 text-sm text-amber-950 space-y-1.5">
              <div className="font-bold">
                Pendaftaran Peserta Belum Dapat Dilakukan
              </div>
              <p className="text-xs leading-relaxed text-amber-900">
                Status akun Gudep <strong>{currentUser.namaPangkalan || currentUser.nama}</strong>{' '}
                saat ini adalah{' '}
                <strong>
                  {currentUser.status === 'menunggu'
                    ? 'Menunggu Persetujuan Admin Kwarcab'
                    : 'Ditolak'}
                </strong>
                . {currentUser.rejectionNote ? `Catatan: ${currentUser.rejectionNote}. ` : ''}
                Pendaftaran calon Pramuka Garuda akan otomatis terbuka setelah Admin Kwarcab
                menyetujui akun Anda.
              </p>
            </div>
            <div className="flex justify-end">
              <button
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium bg-[#231A16] text-white cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-6 space-y-6">
            {error && (
              <div className="px-4 py-3 bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
                {error}
              </div>
            )}

            {linkedMaster && (
              <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Terhubung ke Profil Induk permanen <strong>{linkedMaster.namaLengkap}</strong> (
                  <span className="font-mono font-semibold">{linkedMaster.idInduk}</span>). Tidak
                  akan membuat profil induk ganda.
                </span>
                <button
                  type="button"
                  onClick={() => setLinkedMaster(null)}
                  className="font-semibold underline cursor-pointer"
                >
                  Lepas Tautan
                </button>
              </div>
            )}

            {!linkedMaster && matchingMaster && (
              <div className="px-4 py-3 bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1.5">
                <div className="font-bold">
                  Terdeteksi profil induk serupa di Database Induk: {matchingMaster.master.namaLengkap}{' '}
                  (<span className="font-mono">{matchingMaster.master.idInduk}</span>) · kemiripan{' '}
                  {matchingMaster.score}%
                </div>
                <div className="text-[11px] text-amber-900">
                  {matchingMaster.reasons.join(' · ')}. Jika peserta ini orang yang sama dari periode
                  sebelumnya, tautkan agar riwayatnya menyatu dan tidak terjadi duplikasi.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLinkedMaster(matchingMaster.master);
                    setNamaLengkap(matchingMaster.master.namaLengkap);
                    setTanggalLahir(matchingMaster.master.tanggalLahir);
                    setTempatLahir(matchingMaster.master.tempatLahir);
                    setGender(matchingMaster.master.gender);
                    setNtaKta(matchingMaster.master.ntaKta);
                  }}
                  className="inline-flex items-center px-3 py-1 bg-[#231A16] text-white text-[11px] font-semibold cursor-pointer"
                >
                  Gunakan Profil Induk Ini
                </button>
              </div>
            )}

            {/* Biodata Section */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="text-xs space-y-1 sm:col-span-2">
                <span className="font-semibold text-stone-700">Nama Lengkap Peserta *</span>
                <input
                  type="text"
                  value={namaLengkap}
                  onChange={(e) => setNamaLengkap(e.target.value)}
                  placeholder="Sesuai akta / ijazah untuk pencetakan E-Sertifikat"
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white focus:outline-none focus:border-stone-800"
                />
              </label>

              <label className="text-xs space-y-1">
                <span className="font-semibold text-stone-700">Golongan Pramuka *</span>
                <select
                  value={golongan}
                  onChange={(e) => {
                    setGolongan(e.target.value as Golongan);
                    setUploadedMap({});
                    setError('');
                  }}
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                >
                  {GOLONGAN_ORDER.map((g) => (
                    <option key={g} value={g}>
                      {g} Garuda ({SOP_DATA[g].tkkConfig.total} file TKK)
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs space-y-1">
                <span className="font-semibold text-stone-700">Satuan (Putra / Putri)</span>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                >
                  <option value="Putra">Putra</option>
                  <option value="Putri">Putri</option>
                </select>
              </label>

              <label className="text-xs space-y-1">
                <span className="font-semibold text-stone-700">Tempat Lahir</span>
                <input
                  type="text"
                  value={tempatLahir}
                  onChange={(e) => setTempatLahir(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                />
              </label>

              <label className="text-xs space-y-1">
                <span className="font-semibold text-stone-700">Tanggal Lahir *</span>
                <input
                  type="date"
                  value={tanggalLahir}
                  onChange={(e) => {
                    setTanggalLahir(e.target.value);
                    setError('');
                  }}
                  className={`w-full px-3 py-2 text-sm border bg-white font-mono ${
                    ageCheck && !ageCheck.valid ? 'border-red-500 bg-red-50/40' : 'border-stone-300'
                  }`}
                />
              </label>

              {/* Live Age Eligibility Feedback */}
              <div className="sm:col-span-2">
                {ageCheck && (
                  <div
                    className={`px-4 py-3 border text-xs flex items-start gap-2.5 ${
                      ageCheck.valid
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-300 text-red-900'
                    }`}
                  >
                    {ageCheck.valid ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-0.5">
                      <div className="font-semibold">
                        Usia pada tanggal pelantikan ({formatTanggalIdPanjang(pelantikanDate)}):{' '}
                        <span className="font-mono tabular-nums">
                          {ageCheck.years} tahun {ageCheck.months} bulan {ageCheck.days} hari
                        </span>
                      </div>
                      <div>{ageCheck.message}</div>
                      {!ageCheck.valid && (
                        <div className="font-medium text-red-800">
                          Batas maksimal {golongan}: belum berulang tahun ke-
                          {MAX_AGE_BY_GOLONGAN[golongan]} (tanggal lahir paling awal:{' '}
                          <span className="font-mono">
                            {formatTanggalIdPanjang(ageCheck.minAllowedBirthDate)}
                          </span>
                          ). Pendaftaran tidak dapat dilanjutkan.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <label className="text-xs space-y-1">
                <span className="font-semibold text-stone-700">Nomor KTA Ayo Pramuka *</span>
                <input
                  type="text"
                  value={ntaKta}
                  onChange={(e) => setNtaKta(e.target.value)}
                  placeholder="Contoh: 1322.24.09912.2026"
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white font-mono"
                />
              </label>

              <label className="text-xs space-y-1">
                <span className="font-semibold text-stone-700">Kwartir Ranting (Kwarran) *</span>
                <select
                  value={kwarran}
                  disabled={isGudep && Boolean(currentUser.kwarran)}
                  onChange={(e) => setKwarran(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white disabled:bg-stone-100"
                >
                  {KWARRAN_BOJONEGORO.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs space-y-1">
                <span className="font-semibold text-stone-700">Nomor Gugus Depan *</span>
                <input
                  type="text"
                  value={gudepNomor}
                  disabled={isGudep && Boolean(currentUser.gudepNomor)}
                  onChange={(e) => setGudepNomor(e.target.value)}
                  placeholder="Contoh: 24.073 / 24.074"
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white font-mono disabled:bg-stone-100"
                />
              </label>

              <label className="text-xs space-y-1">
                <span className="font-semibold text-stone-700">Nama Pangkalan / Sekolah *</span>
                <input
                  type="text"
                  value={namaPangkalan}
                  disabled={isGudep && Boolean(currentUser.namaPangkalan)}
                  onChange={(e) => setNamaPangkalan(e.target.value)}
                  placeholder="Contoh: SMAN 1 Sukosewu"
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white disabled:bg-stone-100"
                />
              </label>

              <label className="text-xs space-y-1">
                <span className="font-semibold text-stone-700">Nama Pembina Pendamping</span>
                <input
                  type="text"
                  value={namaPembina}
                  onChange={(e) => setNamaPembina(e.target.value)}
                  placeholder="Nama lengkap & gelar"
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                />
              </label>

              <label className="text-xs space-y-1">
                <span className="font-semibold text-stone-700">No. HP / WhatsApp Pembina</span>
                <input
                  type="tel"
                  value={noHpPembina}
                  onChange={(e) => setNoHpPembina(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white font-mono"
                />
              </label>
            </div>

            {/* Per-Evidence File Upload Section */}
            <div className="pt-4 border-t border-stone-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-stone-900">
                    Unggah Berkas Tahap Administrasi ({golongan} Garuda)
                  </h3>
                  <p className="text-xs text-stone-600 mt-0.5">
                    Masing-masing bukti wajib <strong>1 file terpisah</strong> (PDF / JPG / PNG).
                    Khusus sertifikat TKK wajib diunggah sejumlah{' '}
                    <strong>{sop.tkkConfig.total} file</strong>.
                  </p>
                </div>
                <div className="text-xs font-mono tabular-nums font-semibold shrink-0">
                  <span className={missingCount === 0 ? 'text-emerald-800' : 'text-amber-800'}>
                    Terunggah: {uploadedCount} / {totalRequiredCount}
                  </span>
                </div>
              </div>

              <div className="h-1.5 w-full bg-stone-200 overflow-hidden">
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${totalRequiredCount > 0 ? Math.round((uploadedCount / totalRequiredCount) * 100) : 0}%`,
                    backgroundColor: missingCount === 0 ? '#15803D' : sop.headerColor,
                  }}
                />
              </div>

              <div className="border border-stone-200 divide-y divide-stone-200">
                {sop.administrasi.map((item) => (
                  <div key={item.id} className="p-4 space-y-3 text-xs">
                    <div>
                      <div className="font-bold text-stone-900">
                        {item.no}. {item.materi}
                      </div>
                      <div className="text-stone-600 mt-0.5 leading-relaxed">{item.syarat}</div>
                      {item.catatanKhusus && gender === 'Putri' && (
                        <div className="mt-1 text-red-700 italic">{item.catatanKhusus}</div>
                      )}
                    </div>

                    {/* Standard 1-file-per-evidence slots */}
                    <div className="space-y-2">
                      {(item.evidenceSlots || []).map((slot) => {
                        const existing = uploadedMap[slot.id];
                        return (
                          <div
                            key={slot.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 bg-stone-50 border border-stone-200"
                          >
                            <div className="min-w-0 flex items-center gap-2">
                              {existing ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                              ) : (
                                <FileText className="w-4 h-4 text-stone-400 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="font-medium text-stone-900">{slot.label}</div>
                                {existing && (
                                  <div className="text-[11px] font-mono text-emerald-800 truncate">
                                    {existing.fileName} ({formatFileSize(existing.fileSize)})
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 cursor-pointer whitespace-nowrap">
                                <Upload className="w-3 h-3" />
                                {existing ? 'Ganti File' : 'Pilih 1 File'}
                                <input
                                  type="file"
                                  accept={ACCEPTED_MIME}
                                  className="sr-only"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) storeSingleFile(slot.id, slot.label, file);
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              {existing && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openDraftPreview(slot.id, slot.label)}
                                    className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                                  >
                                    <Eye className="w-3 h-3" />
                                    Lihat
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeFile(slot.id)}
                                    className="p-1.5 text-stone-500 hover:text-red-700 cursor-pointer"
                                    aria-label={`Hapus ${slot.label}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Dedicated TKK Certificate Slots (20 / 25 / 45 individual files) */}
                    {item.isTkkGroup && (
                      <div className="pt-2 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-stone-200">
                          <div>
                            <div className="font-semibold text-stone-900">
                              Bukti Sertifikat / Surat Keterangan Lulus TKK ({tkkUploadedCount}/
                              {sop.tkkConfig.total} file)
                            </div>
                            <div className="text-[11px] text-stone-500">
                              {sop.tkkSummary} — 1 file sertifikat untuk setiap nomor TKK.
                            </div>
                          </div>

                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer whitespace-nowrap shrink-0">
                            <Upload className="w-3.5 h-3.5" />
                            Pilih Banyak File Sekaligus
                            <input
                              type="file"
                              multiple
                              accept={ACCEPTED_MIME}
                              className="sr-only"
                              onChange={handleBulkTkkUpload}
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
                          {sop.tkkConfig.slots.map((tkk) => {
                            const existing = uploadedMap[tkk.slotId];
                            return (
                              <div
                                key={tkk.slotId}
                                className={`flex items-center justify-between gap-2 px-2.5 py-2 border text-[11px] ${
                                  existing
                                    ? 'bg-emerald-50/50 border-emerald-200'
                                    : 'bg-white border-stone-200'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-stone-800 truncate">
                                    {tkk.label}
                                  </div>
                                  <div className="font-mono text-[10px] text-stone-500 truncate">
                                    {existing
                                      ? `${existing.fileName} · ${formatFileSize(existing.fileSize)}`
                                      : 'Belum diunggah'}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <label className="px-2 py-1 border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 cursor-pointer font-medium whitespace-nowrap">
                                    {existing ? 'Ganti' : 'Unggah'}
                                    <input
                                      type="file"
                                      accept={ACCEPTED_MIME}
                                      className="sr-only"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file)
                                          storeSingleFile(
                                            tkk.slotId,
                                            tkk.label,
                                            file,
                                            tkk.tingkat
                                          );
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>
                                  {existing && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openDraftPreview(tkk.slotId, tkk.label)}
                                        className="px-1.5 py-1 border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer"
                                        aria-label={`Lihat ${tkk.label}`}
                                        title="Lihat file"
                                      >
                                        <Eye className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => removeFile(tkk.slotId)}
                                        className="p-1 text-stone-400 hover:text-red-700 cursor-pointer"
                                        aria-label={`Hapus ${tkk.label}`}
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-stone-200">
              <div className="text-xs text-stone-600 tabular-nums">
                {isAgeBlocked
                  ? `Pendaftaran dikunci: usia peserta melebihi batas ${golongan} pada tanggal pelantikan.`
                  : missingCount > 0
                    ? `${missingCount} file bukti wajib belum diunggah.`
                    : 'Usia memenuhi syarat & semua berkas sudah lengkap.'}
              </div>
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isAgeBlocked}
                  className="px-5 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:bg-stone-300 disabled:text-stone-500 disabled:cursor-not-allowed cursor-pointer"
                >
                  Simpan Pendaftaran
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
      {previewState && (
        <EvidencePreviewModal
          title={previewState.title}
          loading={false}
          error={null}
          preview={previewState.preview}
          onClose={() => setPreviewState(null)}
        />
      )}
    </div>
  );
}
