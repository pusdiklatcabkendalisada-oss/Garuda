import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import {
  exportParticipantsExcel,
  formatFileSize,
  getAllowedInterviewGolongansForRole,
  getInterviewAuthorityForGolongan,
  getInterviewAuthorityLabel,
} from '../data/roleConfig';
import {
  GOLONGAN_ORDER,
  KWARRAN_BOJONEGORO,
  SOP_DATA,
  STATUS_META,
} from '../data/sopData';
import {
  downloadRawCustomTemplate,
  exportInterviewExcelTemplateByGolongan,
  parseInterviewExcelFileByGolongan,
  parseUploadedInterviewTemplateFile,
  type InterviewImportResult,
  type ParsedInterviewRow,
} from '../lib/interviewExcel';
import type {
  CustomInterviewTemplate,
  CustomInterviewTemplatesMap,
  Golongan,
  Participant,
  UserRole,
} from '../types';

interface KwarranRecapViewProps {
  role: UserRole;
  activeUserName: string;
  activeKwarran: string;
  participants: Participant[];
  customTemplates: CustomInterviewTemplatesMap;
  onApplyInterviewImports: (golongan: Golongan, rows: ParsedInterviewRow[]) => void;
  onUploadCustomTemplate: (template: CustomInterviewTemplate) => void;
  onResetCustomTemplate: (golongan: Golongan) => void;
}

export function KwarranRecapView({
  role,
  activeUserName,
  activeKwarran,
  participants,
  customTemplates,
  onApplyInterviewImports,
  onUploadCustomTemplate,
  onResetCustomTemplate,
}: KwarranRecapViewProps) {
  const [showOnlyActive, setShowOnlyActive] = useState(true);
  const [selectedImportKwarran, setSelectedImportKwarran] = useState<string>(
    role === 'kwarran' ? activeKwarran : 'Semua'
  );
  const [importingGolongan, setImportingGolongan] = useState<Golongan | null>(null);
  const [importPreview, setImportPreview] = useState<InterviewImportResult | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [templateMessage, setTemplateMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [uploadingTemplateGolongan, setUploadingTemplateGolongan] = useState<Golongan | null>(null);

  const scoreFileInputs = useRef<Partial<Record<Golongan, HTMLInputElement | null>>>({});
  const templateFileInputs = useRef<Partial<Record<Golongan, HTMLInputElement | null>>>({});

  const isKwarranRole = role === 'kwarran';
  const canManageTemplates = role === 'admin_kwarcab' || role === 'super_admin';
  const allowedScoringGolongans = useMemo(
    () => getAllowedInterviewGolongansForRole(role),
    [role]
  );
  const effectiveExcelKwarran = isKwarranRole ? activeKwarran : selectedImportKwarran;

  const kwarranRows = useMemo(() => {
    const targetList = isKwarranRole ? [activeKwarran] : KWARRAN_BOJONEGORO;
    const rows = targetList.map((kw) => {
      const list = participants.filter((p) => p.kwarran === kw);
      return {
        kwarran: kw,
        total: list.length,
        putra: list.filter((p) => p.gender === 'Putra').length,
        putri: list.filter((p) => p.gender === 'Putri').length,
        siaga: list.filter((p) => p.golongan === 'Siaga').length,
        penggalang: list.filter((p) => p.golongan === 'Penggalang').length,
        penegak: list.filter((p) => p.golongan === 'Penegak').length,
        pandega: list.filter((p) => p.golongan === 'Pandega').length,
        revisi: list.filter((p) => p.status === 'revisi_klarifikasi').length,
        lolosAdmin: list.filter((p) =>
          [
            'lolos_administrasi',
            'belum_lulus_wawancara',
            'lulus_garuda',
            'tervalidasi_pelantikan',
            'dilantik',
          ].includes(p.status)
        ).length,
        lulus: list.filter((p) =>
          ['lulus_garuda', 'tervalidasi_pelantikan', 'dilantik'].includes(p.status)
        ).length,
        dilantik: list.filter((p) => p.status === 'dilantik').length,
      };
    });
    if (!isKwarranRole && showOnlyActive) {
      return rows.filter((r) => r.total > 0);
    }
    return rows;
  }, [participants, isKwarranRole, activeKwarran, showOnlyActive]);

  const scopedParticipants = isKwarranRole
    ? participants.filter((p) => p.kwarran === activeKwarran)
    : participants;

  const excelScopeParticipants = useMemo(() => {
    if (isKwarranRole) {
      return participants.filter((p) => p.kwarran === activeKwarran);
    }
    if (effectiveExcelKwarran === 'Semua') {
      return participants;
    }
    return participants.filter((p) => p.kwarran === effectiveExcelKwarran);
  }, [participants, isKwarranRole, activeKwarran, effectiveExcelKwarran]);

  const authorityParticipants = useMemo(() => {
    const allowedSet = new Set(allowedScoringGolongans);
    return excelScopeParticipants.filter((p) => allowedSet.has(p.golongan));
  }, [excelScopeParticipants, allowedScoringGolongans]);

  const readyForInterviewCount = authorityParticipants.filter(
    (p) => p.status === 'lolos_administrasi'
  ).length;
  const scoredInterviewCount = authorityParticipants.filter(
    (p) => typeof p.interviewAverage === 'number'
  ).length;
  const passedInterviewCount = authorityParticipants.filter((p) =>
    ['lulus_garuda', 'tervalidasi_pelantikan', 'dilantik'].includes(p.status)
  ).length;

  const totals = kwarranRows.reduce(
    (acc, r) => ({
      total: acc.total + r.total,
      putra: acc.putra + r.putra,
      putri: acc.putri + r.putri,
      siaga: acc.siaga + r.siaga,
      penggalang: acc.penggalang + r.penggalang,
      penegak: acc.penegak + r.penegak,
      pandega: acc.pandega + r.pandega,
      revisi: acc.revisi + r.revisi,
      lolosAdmin: acc.lolosAdmin + r.lolosAdmin,
      lulus: acc.lulus + r.lulus,
      dilantik: acc.dilantik + r.dilantik,
    }),
    {
      total: 0,
      putra: 0,
      putri: 0,
      siaga: 0,
      penggalang: 0,
      penegak: 0,
      pandega: 0,
      revisi: 0,
      lolosAdmin: 0,
      lulus: 0,
      dilantik: 0,
    }
  );

  const genderByGolongan = useMemo(() => {
    return GOLONGAN_ORDER.map((golongan) => {
      const list = scopedParticipants.filter((p) => p.golongan === golongan);
      return {
        golongan,
        putra: list.filter((p) => p.gender === 'Putra').length,
        putri: list.filter((p) => p.gender === 'Putri').length,
        total: list.length,
      };
    });
  }, [scopedParticipants]);

  function handleDownloadGolonganForm(golongan: Golongan) {
    const scopeLabel =
      effectiveExcelKwarran === 'Semua' ? 'kwarcab_bojonegoro' : `kwarran_${effectiveExcelKwarran}`;
    exportInterviewExcelTemplateByGolongan(
      golongan,
      excelScopeParticipants,
      scopeLabel,
      customTemplates[golongan]
    );
  }

  async function handleScoreFileSelected(
    golongan: Golongan,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingGolongan(golongan);
    setImportFileName(file.name);
    const scopeLabel =
      effectiveExcelKwarran === 'Semua' ? 'Semua Kwarran' : `Kwarran ${effectiveExcelKwarran}`;
    const result = await parseInterviewExcelFileByGolongan(
      file,
      golongan,
      excelScopeParticipants,
      excelScopeParticipants,
      scopeLabel,
      Boolean(customTemplates[golongan])
    );
    setImportPreview(result);
    setImportingGolongan(null);
    e.target.value = '';
  }

  function handleConfirmImport() {
    if (!importPreview || importPreview.matchedRows.length === 0) return;
    onApplyInterviewImports(importPreview.golongan, importPreview.matchedRows);
    setImportPreview(null);
    setImportFileName('');
  }

  async function handleTemplateFileSelected(
    golongan: Golongan,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingTemplateGolongan(golongan);
    setTemplateMessage(null);
    const { template, error } = await parseUploadedInterviewTemplateFile(
      file,
      golongan,
      activeUserName
    );
    setUploadingTemplateGolongan(null);
    e.target.value = '';

    if (error || !template) {
      setTemplateMessage({
        type: 'error',
        text: error || 'Gagal memproses file template Excel.',
      });
      return;
    }

    onUploadCustomTemplate(template);
    setTemplateMessage({
      type: 'success',
      text: `Template terbaru golongan ${golongan} ("${template.fileName}") aktif dan tersinkronisasi (${template.detectedHeaders.length} kolom terdeteksi${template.hasNoRegColumn ? ', siap isi otomatis daftar peserta' : ''}).`,
    });
  }

  const sectionTitle = isKwarranRole
    ? 'Penilaian Wawancara Kwarran — Siaga & Penggalang'
    : role === 'admin_kwarcab'
      ? 'Penilaian Wawancara Admin Kwarcab — Penegak & Pandega'
      : 'Penilaian Wawancara Berbasis Golongan — Semua Golongan';

  const sectionDesc = isKwarranRole
    ? 'Setiap golongan memiliki file form nilai Excel terpisah. Unduh dan unggah khusus untuk golongan Siaga dan Penggalang di wilayah Kwarran Anda. Wawancara golongan Penegak dan Pandega dikelola oleh akun Admin Kwarcab.'
    : role === 'admin_kwarcab'
      ? 'Proses seleksi wawancara untuk golongan Penegak dan Pandega dilaksanakan melalui akun Admin Kwarcab. Unduh form nilai Excel terpisah untuk masing-masing golongan dan unggah kembali hasil penilaian.'
      : 'Kelola unduh dan unggah file Excel form nilai wawancara yang terpisah untuk masing-masing golongan (Siaga & Penggalang oleh Kwarran, Penegak & Pandega oleh Admin Kwarcab).';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-stone-500">
            Monitoring & Penilaian Wawancara ·{' '}
            {isKwarranRole ? `Kwarran ${activeKwarran}` : '28 Kwarran Bojonegoro'}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 mt-1">
            {isKwarranRole
              ? `Rekap & Wawancara Kwarran ${activeKwarran}`
              : 'Rekapitulasi Kwarran & Wawancara Per Golongan'}
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            {isKwarranRole
              ? 'Pantau persebaran peserta Kwarran serta kelola form nilai wawancara Excel terpisah untuk golongan Siaga & Penggalang.'
              : 'Pantau persebaran peserta per Kwarran, kelola wawancara Penegak & Pandega, dan perbarui format template Excel terbaru tiap golongan.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isKwarranRole ? (
            <div className="px-3 py-2 text-xs font-semibold border border-stone-200 bg-stone-50 text-stone-700 whitespace-nowrap">
              Wilayah: Kwarran {activeKwarran}
            </div>
          ) : (
            <button
              onClick={() => setShowOnlyActive((v) => !v)}
              className="px-3 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showOnlyActive ? 'Tampilkan 28 Kwarran' : 'Hanya yang Memiliki Peserta'}
            </button>
          )}

          <button
            onClick={() =>
              exportParticipantsExcel(
                scopedParticipants.map((p) => ({
                  ...p,
                  status: STATUS_META[p.status].label,
                })),
                `rekap_kwarran_${isKwarranRole ? activeKwarran.toLowerCase() : 'semua'}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Rekap Excel
          </button>
        </div>
      </div>

      {/* Section 1: Per-Golongan Interview Excel Download & Upload (Role-Scoped) */}
      {allowedScoringGolongans.length > 0 && (
        <section className="border border-stone-200 bg-white">
          <div className="px-5 py-4 border-b border-stone-200 bg-stone-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
                <FileSpreadsheet className="w-4 h-4 text-emerald-800" />
                {sectionTitle}
              </div>
              <p className="text-xs text-stone-600 max-w-3xl leading-relaxed">{sectionDesc}</p>
            </div>

            {!isKwarranRole && (
              <label className="text-xs space-y-1 shrink-0">
                <span className="block font-medium text-stone-600">Filter Kwarran Unduh/Unggah</span>
                <select
                  value={selectedImportKwarran}
                  onChange={(e) => setSelectedImportKwarran(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-stone-300 bg-white text-stone-900"
                >
                  <option value="Semua">Semua Kwarran</option>
                  {KWARRAN_BOJONEGORO.map((k) => (
                    <option key={k} value={k}>
                      Kwarran {k}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* Authority-Scoped KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-stone-200 gap-px bg-stone-200 text-xs">
            <div className="p-3.5 bg-white">
              <div className="text-stone-500">Peserta Cakupan Wawancara</div>
              <div className="text-xl font-bold font-mono tabular-nums text-stone-900 mt-0.5">
                {authorityParticipants.length}
              </div>
              <div className="text-[11px] font-mono text-stone-500 mt-0.5 tabular-nums">
                L: {authorityParticipants.filter((p) => p.gender === 'Putra').length} · P:{' '}
                {authorityParticipants.filter((p) => p.gender === 'Putri').length}
              </div>
            </div>
            <div className="p-3.5 bg-white">
              <div className="text-stone-500">Siap Wawancara (Lolos Admin)</div>
              <div className="text-xl font-bold font-mono tabular-nums text-sky-800 mt-0.5">
                {readyForInterviewCount}
              </div>
            </div>
            <div className="p-3.5 bg-white">
              <div className="text-stone-500">Sudah Ada Nilai</div>
              <div className="text-xl font-bold font-mono tabular-nums text-stone-900 mt-0.5">
                {scoredInterviewCount}
              </div>
            </div>
            <div className="p-3.5 bg-white">
              <div className="text-stone-500">Lulus / Dilantik</div>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-800 mt-0.5">
                {passedInterviewCount}
              </div>
            </div>
          </div>

          {/* Separate Cards per Golongan (Each Golongan = Separate Excel File) */}
          <div
            className={`grid grid-cols-1 md:grid-cols-2 ${
              allowedScoringGolongans.length === 4 ? 'xl:grid-cols-4' : ''
            } gap-px bg-stone-200`}
          >
            {allowedScoringGolongans.map((golongan) => {
              const sop = SOP_DATA[golongan];
              const gList = excelScopeParticipants.filter((p) => p.golongan === golongan);
              const gReady = gList.filter((p) => p.status === 'lolos_administrasi').length;
              const gScored = gList.filter((p) => typeof p.interviewAverage === 'number').length;
              const gPassed = gList.filter((p) =>
                ['lulus_garuda', 'tervalidasi_pelantikan', 'dilantik'].includes(p.status)
              ).length;
              const customTpl = customTemplates[golongan];
              const isBusy = importingGolongan === golongan;

              return (
                <article key={golongan} className="bg-white flex flex-col justify-between">
                  <div>
                    <div
                      className="h-1 w-full"
                      style={{ backgroundColor: sop.headerColor }}
                      aria-hidden="true"
                    />
                    <div className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3
                            className="text-base font-bold tracking-tight"
                            style={{ color: sop.textColor }}
                          >
                            Form {golongan} Garuda
                          </h3>
                          <div className="text-[11px] text-stone-500 mt-0.5">
                            Pelaksana: {getInterviewAuthorityLabel(golongan)}
                          </div>
                        </div>
                        <span
                          className="font-mono text-2xl font-bold tabular-nums leading-none"
                          style={{ color: sop.headerColor }}
                        >
                          {gList.length}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-stone-100 text-[11px] tabular-nums">
                        <div>
                          <span className="text-stone-500 block">Siap Uji</span>
                          <span className="font-mono font-bold text-sky-800">{gReady}</span>
                        </div>
                        <div>
                          <span className="text-stone-500 block">Dinilai</span>
                          <span className="font-mono font-bold text-stone-900">{gScored}</span>
                        </div>
                        <div>
                          <span className="text-stone-500 block">Lulus</span>
                          <span className="font-mono font-bold text-emerald-800">{gPassed}</span>
                        </div>
                      </div>
                      <div className="text-[11px] font-mono text-stone-600 tabular-nums">
                        Putra (L):{' '}
                        <strong className="text-[#1E4E79]">
                          {gList.filter((p) => p.gender === 'Putra').length}
                        </strong>{' '}
                        · Putri (P):{' '}
                        <strong className="text-[#9D174D]">
                          {gList.filter((p) => p.gender === 'Putri').length}
                        </strong>
                      </div>

                      <div className="pt-2 border-t border-stone-100 text-[11px] text-stone-600 leading-snug">
                        {customTpl ? (
                          <span>
                            Format aktif:{' '}
                            <strong className="text-stone-900 break-all">
                              {customTpl.fileName}
                            </strong>{' '}
                            (diperbarui Admin Kwarcab)
                          </span>
                        ) : (
                          <span>
                            Format aktif: <strong className="text-stone-800">Standar SOP</strong>{' '}
                            ({sop.wawancara.length} butir penilaian)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-5 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadGolonganForm(golongan)}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh Form {golongan} (.xlsx)
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => scoreFileInputs.current[golongan]?.click()}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-900 hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {isBusy ? 'Membaca File...' : `Unggah Nilai ${golongan}`}
                    </button>

                    <input
                      ref={(el) => {
                        scoreFileInputs.current[golongan] = el;
                      }}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => handleScoreFileSelected(golongan, e)}
                      className="sr-only"
                    />
                  </div>
                </article>
              );
            })}
          </div>

          {/* Preview Import Result */}
          {importPreview && (
            <div className="border-t border-stone-300 bg-stone-50/70 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-stone-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    Pratinjau Impor Nilai Wawancara {importPreview.golongan}: {importFileName}
                  </div>
                  <div className="text-[11px] text-stone-600 mt-0.5 tabular-nums">
                    {importPreview.matchedRows.length} peserta {importPreview.golongan} cocok ·{' '}
                    {importPreview.skippedRows.length} baris dilewati
                    {importPreview.usedCustomTemplate ? ' · menggunakan format template terbaru' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setImportPreview(null)}
                  className="p-1 text-stone-500 hover:text-stone-900 cursor-pointer"
                  aria-label="Tutup pratinjau impor"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {importPreview.errors.length > 0 && (
                <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
                  {importPreview.errors.map((err, i) => (
                    <div key={i}>{err}</div>
                  ))}
                </div>
              )}

              {importPreview.matchedRows.length > 0 && (
                <div className="bg-white border border-stone-200 overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-semibold text-stone-600">
                        <th className="py-2 px-3">No. Reg</th>
                        <th className="py-2 px-3">Nama Peserta</th>
                        <th className="py-2 px-3">L/P</th>
                        <th className="py-2 px-3">Golongan</th>
                        <th className="py-2 px-3 text-right">Butir Terisi</th>
                        <th className="py-2 px-3 text-right">Rata-rata</th>
                        <th className="py-2 px-3">Rekomendasi / Status</th>
                        <th className="py-2 px-3">Penguji</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {importPreview.matchedRows.map((row) => (
                        <tr key={row.participant.id}>
                          <td className="py-2 px-3 font-mono text-[11px]">
                            {row.participant.noRegistrasi}
                          </td>
                          <td className="py-2 px-3 font-semibold text-stone-900">
                            {row.participant.namaLengkap}
                          </td>
                          <td className="py-2 px-3 font-mono font-semibold text-stone-700">
                            {row.participant.gender === 'Putra' ? 'L' : 'P'}
                          </td>
                          <td className="py-2 px-3">{row.participant.golongan}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {row.filledCount}/{row.totalItems}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">
                            {typeof row.average === 'number' ? row.average.toFixed(1) : '—'}
                          </td>
                          <td className="py-2 px-3 font-medium">
                            {STATUS_META[row.nextStatus].label}
                          </td>
                          <td className="py-2 px-3 text-stone-600">{row.reviewer}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {importPreview.skippedRows.length > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-[11px] text-amber-950 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                    Baris dilewati ({importPreview.skippedRows.length}):
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5 max-h-28 overflow-y-auto">
                    {importPreview.skippedRows.map((s, idx) => (
                      <li key={idx}>
                        Sheet <strong>{s.sheet}</strong> baris {s.rowNumber} ({s.noRegistrasi}):{' '}
                        {s.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setImportPreview(null)}
                  className="px-3.5 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={importPreview.matchedRows.length === 0}
                  onClick={handleConfirmImport}
                  className="px-4 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:opacity-50 cursor-pointer"
                >
                  Terapkan {importPreview.matchedRows.length} Nilai {importPreview.golongan}
                </button>
              </div>
            </div>
          )}

          {isKwarranRole && (
            <div className="px-5 py-3 border-t border-stone-200 bg-stone-50 text-[11px] text-stone-600">
              Catatan kewenangan: Unduh & unggah nilai wawancara golongan{' '}
              <strong className="text-stone-900">Penegak</strong> dan{' '}
              <strong className="text-stone-900">Pandega</strong> berada pada akun{' '}
              <strong className="text-stone-900">Admin Kwarcab</strong>.
            </div>
          )}
        </section>
      )}

      {/* Section 2: Kelola Format Template Excel Wawancara Terbaru (Admin Kwarcab & Super Admin) */}
      {canManageTemplates && (
        <section className="border border-stone-200 bg-white">
          <div className="px-5 py-4 border-b border-stone-200 bg-stone-50/70 space-y-1">
            <h2 className="text-sm font-bold text-stone-900">
              Kelola Template Form Penilaian Wawancara Terbaru (Per Golongan)
            </h2>
            <p className="text-xs text-stone-600 max-w-3xl leading-relaxed">
              Unggah file template <span className="font-mono">.xlsx</span> /{' '}
              <span className="font-mono">.xls</span> format terbaru untuk masing-masing golongan
              (maksimal 1,5 MB). Template yang diunggah langsung menjadi format aktif ketika{' '}
              <strong>Kwarran</strong> mengunduh form Siaga/Penggalang maupun saat{' '}
              <strong>Admin Kwarcab</strong> mengunduh form Penegak/Pandega.
            </p>
          </div>

          {templateMessage && (
            <div
              className={`px-5 py-3 text-xs border-b flex items-center justify-between gap-3 ${
                templateMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <span>{templateMessage.text}</span>
              <button
                type="button"
                onClick={() => setTemplateMessage(null)}
                className="p-0.5 hover:opacity-75 cursor-pointer"
                aria-label="Tutup pesan"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-stone-700">
                  <th className="py-3 px-5 font-semibold min-w-[130px]">Golongan</th>
                  <th className="py-3 px-3 font-semibold min-w-[150px]">Digunakan Oleh</th>
                  <th className="py-3 px-3 font-semibold min-w-[260px]">Format Template Aktif</th>
                  <th className="py-3 px-5 font-semibold text-right min-w-[300px]">Aksi Template</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {GOLONGAN_ORDER.map((golongan) => {
                  const sop = SOP_DATA[golongan];
                  const customTpl = customTemplates[golongan];
                  const isKwarranTarget = getInterviewAuthorityForGolongan(golongan) === 'kwarran';
                  const isUploading = uploadingTemplateGolongan === golongan;

                  return (
                    <tr key={golongan} className="hover:bg-stone-50/60">
                      <td className="py-3.5 px-5 font-semibold text-stone-900 whitespace-nowrap">
                        <span
                          className="inline-block w-2 h-2 mr-2 align-middle"
                          style={{ backgroundColor: sop.headerColor }}
                          aria-hidden="true"
                        />
                        {golongan}
                      </td>
                      <td className="py-3.5 px-3 text-stone-700 whitespace-nowrap">
                        {isKwarranTarget ? 'Akun Kwarran' : 'Akun Admin Kwarcab'}
                      </td>
                      <td className="py-3.5 px-3">
                        {customTpl ? (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-stone-900 break-all">
                              {customTpl.fileName}
                            </div>
                            <div className="text-[11px] text-stone-500 tabular-nums">
                              {formatFileSize(customTpl.fileSize)} · {customTpl.detectedHeaders.length}{' '}
                              kolom
                              {customTpl.hasNoRegColumn
                                ? ' · isi otomatis peserta aktif'
                                : ' · format bebas (tanpa No Registrasi)'}{' '}
                              · {customTpl.uploadedBy}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <div className="font-medium text-stone-700">
                              Template Standar SOP Bawaan
                            </div>
                            <div className="text-[11px] text-stone-500 tabular-nums">
                              Sheet khusus {golongan} · {sop.wawancara.length} butir penilaian resmi
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isUploading}
                            onClick={() => templateFileInputs.current[golongan]?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            <Upload className="w-3 h-3" />
                            {isUploading ? 'Memproses...' : 'Unggah Format Terbaru'}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (customTpl) {
                                downloadRawCustomTemplate(customTpl);
                              } else {
                                exportInterviewExcelTemplateByGolongan(
                                  golongan,
                                  [],
                                  'template_kosong'
                                );
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 whitespace-nowrap cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            Unduh
                          </button>

                          {customTpl && (
                            <button
                              type="button"
                              onClick={() => {
                                onResetCustomTemplate(golongan);
                                setTemplateMessage({
                                  type: 'success',
                                  text: `Template golongan ${golongan} dikembalikan ke format Standar SOP.`,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-stone-200 bg-stone-50 text-stone-600 hover:text-stone-900 hover:bg-stone-100 whitespace-nowrap cursor-pointer"
                              title="Kembalikan ke template standar SOP"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reset
                            </button>
                          )}

                          <input
                            ref={(el) => {
                              templateFileInputs.current[golongan] = el;
                            }}
                            type="file"
                            accept=".xlsx,.xls"
                            onChange={(e) => handleTemplateFileSelected(golongan, e)}
                            className="sr-only"
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Gender x Golongan Summary Table */}
      <div className="border border-stone-200 bg-white overflow-x-auto">
        <div className="px-4 py-3 border-b border-stone-200 bg-stone-50/70">
          <h2 className="text-xs font-bold text-stone-900">
            Rekapitulasi Peserta Berdasarkan Golongan & Jenis Kelamin
          </h2>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-stone-700">
              <th className="py-2.5 px-4 font-semibold">Golongan</th>
              <th className="py-2.5 px-3 font-semibold text-right text-[#1E4E79]">Putra (L)</th>
              <th className="py-2.5 px-3 font-semibold text-right text-[#9D174D]">Putri (P)</th>
              <th className="py-2.5 px-4 font-semibold text-right">Jumlah</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 font-mono tabular-nums">
            {genderByGolongan.map((g) => (
              <tr key={g.golongan} className="hover:bg-stone-50">
                <td className="py-2.5 px-4 font-sans font-semibold text-stone-900">
                  <span
                    className="inline-block w-2 h-2 mr-2 align-middle"
                    style={{ backgroundColor: SOP_DATA[g.golongan].headerColor }}
                    aria-hidden="true"
                  />
                  {g.golongan}
                </td>
                <td className="py-2.5 px-3 text-right text-[#1E4E79] font-semibold">{g.putra}</td>
                <td className="py-2.5 px-3 text-right text-[#9D174D] font-semibold">{g.putri}</td>
                <td className="py-2.5 px-4 text-right font-bold text-stone-900">{g.total}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-stone-300 bg-stone-50 font-mono tabular-nums font-bold text-stone-900">
              <td className="py-2.5 px-4 font-sans">Total</td>
              <td className="py-2.5 px-3 text-right text-[#1E4E79]">{totals.putra}</td>
              <td className="py-2.5 px-3 text-right text-[#9D174D]">{totals.putri}</td>
              <td className="py-2.5 px-4 text-right">{totals.total}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Recap Matrix Table */}
      <div className="border border-stone-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-stone-700">
              <th className="py-3 px-4 font-semibold min-w-[160px]">Kwartir Ranting</th>
              <th className="py-3 px-3 font-semibold text-right text-emerald-800">Siaga</th>
              <th className="py-3 px-3 font-semibold text-right text-red-800">Penggalang</th>
              <th className="py-3 px-3 font-semibold text-right text-amber-800">Penegak</th>
              <th className="py-3 px-3 font-semibold text-right text-orange-950">Pandega</th>
              <th className="py-3 px-3 font-semibold text-right text-[#1E4E79]">Putra (L)</th>
              <th className="py-3 px-3 font-semibold text-right text-[#9D174D]">Putri (P)</th>
              <th className="py-3 px-3 font-semibold text-right">Total</th>
              <th className="py-3 px-3 font-semibold text-right">Perlu Revisi</th>
              <th className="py-3 px-3 font-semibold text-right">Lolos Admin</th>
              <th className="py-3 px-3 font-semibold text-right">Lulus</th>
              <th className="py-3 px-4 font-semibold text-right">Dilantik</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 font-mono tabular-nums">
            {kwarranRows.map((row) => (
              <tr key={row.kwarran} className="hover:bg-stone-50">
                <td className="py-3 px-4 font-sans font-semibold text-stone-900">
                  {row.kwarran}
                </td>
                <td className="py-3 px-3 text-right text-stone-700">{row.siaga}</td>
                <td className="py-3 px-3 text-right text-stone-700">{row.penggalang}</td>
                <td className="py-3 px-3 text-right text-stone-700">{row.penegak}</td>
                <td className="py-3 px-3 text-right text-stone-700">{row.pandega}</td>
                <td className="py-3 px-3 text-right font-semibold text-[#1E4E79]">
                  {row.putra}
                </td>
                <td className="py-3 px-3 text-right font-semibold text-[#9D174D]">
                  {row.putri}
                </td>
                <td className="py-3 px-3 text-right font-semibold text-stone-900">{row.total}</td>
                <td className="py-3 px-3 text-right text-amber-800">{row.revisi}</td>
                <td className="py-3 px-3 text-right text-sky-800">{row.lolosAdmin}</td>
                <td className="py-3 px-3 text-right text-emerald-800">{row.lulus}</td>
                <td className="py-3 px-4 text-right font-semibold text-amber-900">
                  {row.dilantik}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-stone-300 bg-stone-50 font-mono tabular-nums font-bold text-stone-900">
              <td className="py-3 px-4 font-sans">Total Keseluruhan</td>
              <td className="py-3 px-3 text-right">{totals.siaga}</td>
              <td className="py-3 px-3 text-right">{totals.penggalang}</td>
              <td className="py-3 px-3 text-right">{totals.penegak}</td>
              <td className="py-3 px-3 text-right">{totals.pandega}</td>
              <td className="py-3 px-3 text-right text-[#1E4E79]">{totals.putra}</td>
              <td className="py-3 px-3 text-right text-[#9D174D]">{totals.putri}</td>
              <td className="py-3 px-3 text-right">{totals.total}</td>
              <td className="py-3 px-3 text-right">{totals.revisi}</td>
              <td className="py-3 px-3 text-right">{totals.lolosAdmin}</td>
              <td className="py-3 px-3 text-right">{totals.lulus}</td>
              <td className="py-3 px-4 text-right">{totals.dilantik}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
