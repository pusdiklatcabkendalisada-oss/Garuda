import { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Printer, QrCode, RefreshCw, Search, Square } from 'lucide-react';
import { DEFAULT_APP_SETTINGS } from '../data/roleConfig';
import { GOLONGAN_ORDER, SOP_DATA, STATUS_META } from '../data/sopData';
import {
  buildCertificateVerifyUrl,
  CERTIFICATE_THEMES,
  isCertificateEligibleStatus,
} from '../lib/certificateVerify';
import type { AppSettings, Golongan, Participant } from '../types';
import { GarudaCertificate } from './GarudaCertificate';
import {
  formatSeatCode,
  ID_CARD_THEMES,
  parseSeatFromText,
  PelantikanIdCard,
  type IdCardHolderRole,
  type SeatAssignment,
} from './PelantikanIdCard';
import { RealQrCode } from './RealQrCode';

export type DocType = 'kartu' | 'id' | 'sertifikat';

interface DocumentsViewProps {
  participants: Participant[];
  initialParticipantId?: string;
  initialDocType?: DocType;
  appSettings?: AppSettings;
  pelantikanDate?: string;
  onOpenVerify?: () => void;
  canBulkPrintCerts?: boolean;
  canSyncPublicQr?: boolean;
  onSyncPublicQr?: () => Promise<void>;
}

function formatTanggalPanjang(dateStr?: string) {
  if (!dateStr) return '18 April 2026';
  const d = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function DocumentsView({
  participants,
  initialParticipantId,
  initialDocType = 'kartu',
  appSettings = DEFAULT_APP_SETTINGS,
  pelantikanDate,
  onOpenVerify,
  canBulkPrintCerts = false,
  canSyncPublicQr = false,
  onSyncPublicQr,
}: DocumentsViewProps) {
  const scoped = participants;

  const [selectedId, setSelectedId] = useState<string>(
    initialParticipantId || scoped[0]?.id || participants[0]?.id || ''
  );
  const [docType, setDocType] = useState<DocType>(initialDocType);

  // Pelantikan ID Card controls
  const [idLayoutMode, setIdLayoutMode] = useState<'single_pair' | 'a4_sheet'>('a4_sheet');
  const [idGolonganFilter, setIdGolonganFilter] = useState<'semua' | Golongan>('semua');
  const [idRoleFilter, setIdRoleFilter] = useState<'both' | 'PESERTA' | 'ORANG TUA'>('both');
  const [useHyphen, setUseHyphen] = useState<boolean>(false);
  const [syncingQr, setSyncingQr] = useState<boolean>(false);

  // Certificate bulk print controls (Admin Kwarcab & Super Admin)
  const [certPrintMode, setCertPrintMode] = useState<'single' | 'bulk'>('single');
  const [certGolonganFilter, setCertGolonganFilter] = useState<'semua' | Golongan>('semua');
  const [certKwarranFilter, setCertKwarranFilter] = useState<string>('semua');
  const [certStatusFilter, setCertStatusFilter] = useState<'eligible' | 'dilantik' | 'semua'>(
    'eligible'
  );
  const [certSearch, setCertSearch] = useState<string>('');
  const [excludedCertIds, setExcludedCertIds] = useState<Set<string>>(() => new Set());
  const [showAllCertPreviews, setShowAllCertPreviews] = useState<boolean>(false);
  const [showCertChecklist, setShowCertChecklist] = useState<boolean>(false);

  useEffect(() => {
    if (initialParticipantId) {
      setSelectedId(initialParticipantId);
    }
  }, [initialParticipantId]);

  useEffect(() => {
    setDocType(initialDocType);
  }, [initialDocType]);

  const participant =
    scoped.find((p) => p.id === selectedId) ||
    participants.find((p) => p.id === selectedId) ||
    scoped[0] ||
    participants[0];

  if (!participant) {
    return (
      <div className="p-10 text-center border border-stone-200 bg-white text-sm text-stone-600">
        Belum ada data peserta untuk dicetak.
      </div>
    );
  }

  const sop = SOP_DATA[participant.golongan];
  const isEligibleForId = ['lulus_garuda', 'tervalidasi_pelantikan', 'dilantik'].includes(
    participant.status
  );
  const isEligibleForCert = ['lulus_garuda', 'dilantik'].includes(participant.status);

  const filteredIdParticipants = useMemo(() => {
    const base = idGolonganFilter === 'semua'
      ? scoped
      : scoped.filter((p) => p.golongan === idGolonganFilter);
    return base;
  }, [scoped, idGolonganFilter]);

  // Resolve ID Pelantikan (Banjar–Saf) strictly from Data Peserta (realtime sync)
  const resolvePelantikanCode = (p: Participant): {
    seat: SeatAssignment | null;
    fallbackCode: string;
  } => {
    const seatFromSesi = parseSeatFromText(p.sesiPelantikan);
    if (seatFromSesi) return { seat: seatFromSesi, fallbackCode: '' };
    const seatFromId = parseSeatFromText(p.nomorIdPelantikan);
    if (seatFromId) return { seat: seatFromId, fallbackCode: '' };
    const rawSesi = (p.sesiPelantikan || '').trim();
    if (rawSesi) return { seat: null, fallbackCode: rawSesi };
    const rawId = (p.nomorIdPelantikan || '').trim();
    if (rawId && !/^PLT-/i.test(rawId)) return { seat: null, fallbackCode: rawId };
    return { seat: null, fallbackCode: '' };
  };

  const singleResolved = useMemo(
    () => resolvePelantikanCode(participant),
    [participant]
  );

  const idCardItems = useMemo(() => {
    const items: Array<{
      key: string;
      participant: Participant;
      holderRole: IdCardHolderRole;
      seat: SeatAssignment | null;
      fallbackCode: string;
    }> = [];

    filteredIdParticipants.forEach((p) => {
      const resolved = resolvePelantikanCode(p);

      if (idRoleFilter === 'both' || idRoleFilter === 'PESERTA') {
        items.push({
          key: `${p.id}-peserta`,
          participant: p,
          holderRole: 'PESERTA',
          seat: resolved.seat,
          fallbackCode: resolved.fallbackCode,
        });
      }
      if (idRoleFilter === 'both' || idRoleFilter === 'ORANG TUA') {
        items.push({
          key: `${p.id}-ortu`,
          participant: p,
          holderRole: 'ORANG TUA',
          seat: resolved.seat,
          fallbackCode: resolved.fallbackCode,
        });
      }
    });
    return items;
  }, [filteredIdParticipants, idRoleFilter]);

  const idCardSheets = useMemo(() => {
    const sheets: Array<typeof idCardItems> = [];
    for (let i = 0; i < idCardItems.length; i += 9) {
      sheets.push(idCardItems.slice(i, i + 9));
    }
    return sheets;
  }, [idCardItems]);

  const dbSeatAssignedCount = useMemo(
    () =>
      filteredIdParticipants.filter((p) => {
        const r = resolvePelantikanCode(p);
        return Boolean(r.seat || r.fallbackCode);
      }).length,
    [filteredIdParticipants]
  );

  const availableKwarrans = useMemo(() => {
    const set = new Set<string>();
    for (const p of scoped) {
      const k = (p.kwarran || '').trim();
      if (k) set.add(k);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [scoped]);

  const bulkCertCandidates = useMemo(() => {
    const q = certSearch.trim().toLowerCase();
    return scoped.filter((p) => {
      if (certGolonganFilter !== 'semua' && p.golongan !== certGolonganFilter) return false;
      if (certKwarranFilter !== 'semua' && (p.kwarran || '').trim() !== certKwarranFilter) {
        return false;
      }
      if (certStatusFilter === 'dilantik' && p.status !== 'dilantik') return false;
      if (certStatusFilter === 'eligible' && !isCertificateEligibleStatus(p.status)) {
        return false;
      }
      if (q) {
        const hay = `${p.namaLengkap} ${p.noRegistrasi} ${p.namaPangkalan} ${p.kwarran}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scoped, certGolonganFilter, certKwarranFilter, certStatusFilter, certSearch]);

  const bulkCertSelected = useMemo(
    () => bulkCertCandidates.filter((p) => !excludedCertIds.has(p.id)),
    [bulkCertCandidates, excludedCertIds]
  );

  const isBulkCertActive = canBulkPrintCerts && docType === 'sertifikat' && certPrintMode === 'bulk';

  function toggleCertExcluded(id: string) {
    setExcludedCertIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllBulkCerts() {
    setExcludedCertIds((prev) => {
      const next = new Set(prev);
      for (const p of bulkCertCandidates) next.delete(p.id);
      return next;
    });
  }

  function clearAllBulkCerts() {
    setExcludedCertIds((prev) => {
      const next = new Set(prev);
      for (const p of bulkCertCandidates) next.add(p.id);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      {/* Toolbar (hidden when printing) */}
      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-stone-500">
            Layanan Dokumen Resmi · Kwartir Cabang Bojonegoro
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 mt-1">
            Pusat Cetak Dokumen Peserta
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Cetak Kartu Peserta, ID Peserta Pelantikan, hingga E-Sertifikat Pramuka Garuda langsung
            ke PDF atau printer.
          </p>
        </div>

        <button
          onClick={() => window.print()}
          disabled={isBulkCertActive && bulkCertSelected.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          {isBulkCertActive
            ? `Cetak Massal (${bulkCertSelected.length} Sertifikat)`
            : 'Cetak / Simpan PDF'}
        </button>
      </div>

      {/* Selector Controls (hidden when printing) */}
      <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-md w-fit overflow-x-auto max-w-full">
          <button
            onClick={() => setDocType('kartu')}
            className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              docType === 'kartu' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            1. Kartu Peserta
          </button>
          <button
            onClick={() => setDocType('id')}
            className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              docType === 'id' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            2. ID Peserta Pelantikan
          </button>
          <button
            onClick={() => setDocType('sertifikat')}
            className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              docType === 'sertifikat' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            3. E-Sertifikat
          </button>
        </div>

        {!isBulkCertActive && (
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-stone-600 whitespace-nowrap">
              Pilih Peserta:
            </label>
            <select
              value={participant.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="px-3 py-2 text-xs font-medium border border-stone-300 bg-white min-w-[240px]"
            >
              {(scoped.length > 0 ? scoped : participants).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.noRegistrasi} — {p.namaLengkap} ({p.golongan})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Contextual Notice if participant not yet at stage */}
      {docType === 'id' && idLayoutMode === 'single_pair' && !isEligibleForId && (
        <div className="no-print px-4 py-3 border border-amber-200 bg-amber-50 text-xs text-amber-900">
          Catatan: Status peserta saat ini adalah{' '}
          <strong>{STATUS_META[participant.status].label}</strong>. ID Peserta Pelantikan resmi
          diterbitkan setelah peserta dinyatakan lulus wawancara dan tervalidasi.
        </div>
      )}
      {docType === 'id' && (
        <div className="no-print space-y-3 border border-stone-200 bg-white p-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-stone-500 mr-1">Mode Cetak:</span>
              <button
                onClick={() => setIdLayoutMode('a4_sheet')}
                className={`px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                  idLayoutMode === 'a4_sheet'
                    ? 'bg-[#231A16] text-white border-[#231A16]'
                    : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                }`}
              >
                Lembar A4 (9 Kartu · 3×3)
              </button>
              <button
                onClick={() => setIdLayoutMode('single_pair')}
                className={`px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                  idLayoutMode === 'single_pair'
                    ? 'bg-[#231A16] text-white border-[#231A16]'
                    : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                }`}
              >
                1 Peserta (Peserta & Orang Tua)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-stone-700">
              {GOLONGAN_ORDER.map((g) => (
                <span key={g} className="inline-flex items-center gap-1.5 font-medium">
                  <span
                    className="w-3 h-3 rounded-xs border border-black/15 inline-block"
                    style={{ backgroundColor: ID_CARD_THEMES[g].swatchBg }}
                  />
                  {g}: {ID_CARD_THEMES[g].colorName}
                </span>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              {idLayoutMode === 'a4_sheet' && (
                <label className="space-y-1 min-w-[210px]">
                  <span className="text-[11px] font-medium text-stone-600 block">
                    Filter Golongan
                  </span>
                  <select
                    value={idGolonganFilter}
                    onChange={(e) => setIdGolonganFilter(e.target.value as 'semua' | Golongan)}
                    className="w-full px-2.5 py-1.5 border border-stone-300 bg-white text-xs"
                  >
                    <option value="semua">Semua Golongan ({scoped.length})</option>
                    {GOLONGAN_ORDER.map((g) => (
                      <option key={g} value={g}>
                        {g} — {ID_CARD_THEMES[g].colorName} (
                        {scoped.filter((p) => p.golongan === g).length})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="space-y-1 min-w-[220px]">
                <span className="text-[11px] font-medium text-stone-600 block">Jenis Kartu</span>
                <select
                  value={idRoleFilter}
                  onChange={(e) =>
                    setIdRoleFilter(e.target.value as 'both' | 'PESERTA' | 'ORANG TUA')
                  }
                  className="w-full px-2.5 py-1.5 border border-stone-300 bg-white text-xs"
                >
                  <option value="both">Peserta & Orang Tua (2/peserta)</option>
                  <option value="PESERTA">Hanya Peserta</option>
                  <option value="ORANG TUA">Hanya Orang Tua</option>
                </select>
              </label>

              {idLayoutMode === 'single_pair' && (
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-stone-600 block">
                    ID Pelantikan (dari Data Peserta)
                  </span>
                  <div className="px-3 py-1.5 bg-stone-50 border border-stone-200 text-xs font-mono font-bold text-stone-900">
                    {singleResolved.seat
                      ? formatSeatCode(singleResolved.seat, useHyphen)
                      : singleResolved.fallbackCode || 'Belum diisi'}
                  </div>
                </div>
              )}
            </div>

            <label className="inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-end pb-1 text-[11px] text-stone-700">
              <input
                type="checkbox"
                checked={useHyphen}
                onChange={(e) => setUseHyphen(e.target.checked)}
                className="accent-[#231A16]"
              />
              Format tanda hubung ({useHyphen ? '25-A' : '25A'})
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 text-[11px] text-stone-600">
            <span>
              <strong>Tersinkron otomatis dari Data Peserta:</strong>{' '}
              {dbSeatAssignedCount}/{filteredIdParticipants.length} peserta sudah memiliki kode ID
              Pelantikan. Ubah atau impor Excel di menu <strong>Data Peserta</strong> untuk
              memperbarui nomor secara realtime.
            </span>
            <span>
              <strong>Total Cetak:</strong>{' '}
              <strong>
                {idLayoutMode === 'a4_sheet'
                  ? `${idCardItems.length} kartu (${idCardSheets.length} lembar A4)`
                  : idRoleFilter === 'both'
                    ? '2 kartu (Peserta & Orang Tua)'
                    : '1 kartu'}
              </strong>
            </span>
          </div>
        </div>
      )}
      {docType === 'sertifikat' && (
        <div className="no-print space-y-3 border border-stone-200 bg-white p-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px] text-stone-700">
              {canBulkPrintCerts && (
                <div className="flex flex-wrap items-center gap-1.5 mr-2">
                  <span className="font-semibold text-stone-500">Mode Cetak:</span>
                  <button
                    type="button"
                    onClick={() => setCertPrintMode('single')}
                    className={`px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                      certPrintMode === 'single'
                        ? 'bg-[#231A16] text-white border-[#231A16]'
                        : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    1 Peserta
                  </button>
                  <button
                    type="button"
                    onClick={() => setCertPrintMode('bulk')}
                    className={`px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                      certPrintMode === 'bulk'
                        ? 'bg-[#231A16] text-white border-[#231A16]'
                        : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    Cetak Massal (A4)
                  </button>
                </div>
              )}
              <span className="font-semibold text-stone-500">Warna Sertifikat:</span>
              {GOLONGAN_ORDER.map((g) => (
                <span key={g} className="inline-flex items-center gap-1.5 font-medium">
                  <span
                    className="w-3 h-3 rounded-xs border border-black/15 inline-block"
                    style={{ backgroundColor: CERTIFICATE_THEMES[g].primary }}
                  />
                  {g}: {CERTIFICATE_THEMES[g].colorName}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canSyncPublicQr && onSyncPublicQr && (
                <button
                  type="button"
                  disabled={syncingQr}
                  onClick={async () => {
                    setSyncingQr(true);
                    try {
                      await onSyncPublicQr();
                    } finally {
                      setSyncingQr(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingQr ? 'animate-spin' : ''}`} />
                  {syncingQr ? 'Menyinkronkan...' : 'Sinkronkan QR ke Publik'}
                </button>
              )}
              {onOpenVerify && (
                <button
                  type="button"
                  onClick={onOpenVerify}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Scan Verifikasi Keaslian
                </button>
              )}
            </div>
          </div>

          {isBulkCertActive && (
            <div className="pt-3 border-t border-stone-200 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-stone-600 block">
                    Filter Golongan
                  </span>
                  <select
                    value={certGolonganFilter}
                    onChange={(e) => setCertGolonganFilter(e.target.value as 'semua' | Golongan)}
                    className="w-full px-2.5 py-1.5 border border-stone-300 bg-white text-xs"
                  >
                    <option value="semua">Semua Golongan ({scoped.length})</option>
                    {GOLONGAN_ORDER.map((g) => (
                      <option key={g} value={g}>
                        {g} — {CERTIFICATE_THEMES[g].colorName} (
                        {scoped.filter((p) => p.golongan === g).length})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-stone-600 block">
                    Filter Kwarran
                  </span>
                  <select
                    value={certKwarranFilter}
                    onChange={(e) => setCertKwarranFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-stone-300 bg-white text-xs"
                  >
                    <option value="semua">Semua Kwarran ({availableKwarrans.length})</option>
                    {availableKwarrans.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-stone-600 block">
                    Filter Status Peserta
                  </span>
                  <select
                    value={certStatusFilter}
                    onChange={(e) =>
                      setCertStatusFilter(e.target.value as 'eligible' | 'dilantik' | 'semua')
                    }
                    className="w-full px-2.5 py-1.5 border border-stone-300 bg-white text-xs"
                  >
                    <option value="eligible">Lulus / Tervalidasi / Dilantik</option>
                    <option value="dilantik">Hanya Resmi Dilantik</option>
                    <option value="semua">Semua Status (termasuk Draf)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-stone-600 block">
                    Cari Peserta / Pangkalan
                  </span>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={certSearch}
                      onChange={(e) => setCertSearch(e.target.value)}
                      placeholder="Nama, No. Reg, Gudep..."
                      className="w-full pl-8 pr-2.5 py-1.5 border border-stone-300 bg-white text-xs"
                    />
                  </div>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 text-[11px] text-stone-600">
                <div className="flex flex-wrap items-center gap-2">
                  <span>
                    Siap cetak:{' '}
                    <strong className="text-stone-900">
                      {bulkCertSelected.length} dari {bulkCertCandidates.length} peserta
                    </strong>{' '}
                    ({bulkCertSelected.length} halaman A4)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCertChecklist((v) => !v)}
                    className="font-semibold text-amber-900 underline cursor-pointer"
                  >
                    {showCertChecklist ? 'Sembunyikan Daftar Pilih' : 'Pilih Peserta Tertentu'}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllBulkCerts}
                    className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 cursor-pointer"
                  >
                    <CheckSquare className="w-3 h-3" />
                    Pilih Semua
                  </button>
                  <button
                    type="button"
                    onClick={clearAllBulkCerts}
                    className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 cursor-pointer"
                  >
                    <Square className="w-3 h-3" />
                    Kosongkan
                  </button>
                </div>
              </div>

              {showCertChecklist && (
                <div className="max-h-52 overflow-y-auto border border-stone-200 bg-stone-50 divide-y divide-stone-200/80">
                  {bulkCertCandidates.length === 0 ? (
                    <div className="p-4 text-center text-xs text-stone-500">
                      Tidak ada peserta sesuai filter yang dipilih.
                    </div>
                  ) : (
                    bulkCertCandidates.map((p) => {
                      const checked = !excludedCertIds.has(p.id);
                      return (
                        <label
                          key={p.id}
                          className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-white cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCertExcluded(p.id)}
                              className="accent-[#231A16] shrink-0"
                            />
                            <span className="min-w-0">
                              <span className="font-semibold text-stone-900 truncate block">
                                {p.namaLengkap}
                              </span>
                              <span className="text-[10.5px] text-stone-500 font-mono truncate block">
                                {p.noRegistrasi} · {p.namaPangkalan} ({p.kwarran})
                              </span>
                            </span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span
                              className="px-1.5 py-0.5 text-[10px] font-bold border rounded-xs"
                              style={{
                                color: CERTIFICATE_THEMES[p.golongan].textAccent,
                                backgroundColor: CERTIFICATE_THEMES[p.golongan].softBg,
                                borderColor: CERTIFICATE_THEMES[p.golongan].softBorder,
                              }}
                            >
                              {p.golongan}
                            </span>
                            <span className="text-[10px] text-stone-500 hidden sm:inline">
                              {STATUS_META[p.status].label}
                            </span>
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          {!isBulkCertActive && !isEligibleForCert && (
            <div className="px-3.5 py-2.5 border border-amber-200 bg-amber-50 rounded-lg text-xs text-amber-900">
              Catatan: Status peserta saat ini adalah{' '}
              <strong>{STATUS_META[participant.status].label}</strong>. E-Sertifikat resmi terbit
              setelah dikonfirmasi Resmi Dilantik oleh Admin/Super Admin Kwarcab.
            </div>
          )}
        </div>
      )}

      {/* Printable Preview Canvas */}
      <div className="print-area bg-stone-200/50 border border-stone-200 p-6 sm:p-10 flex justify-center overflow-x-auto">
        {docType === 'kartu' && (
          <div className="print-area-clean w-full max-w-[680px] bg-white border border-stone-300 shadow-sm overflow-hidden">
            {/* Header Strip */}
            <div
              className="px-6 py-4 text-white flex items-center justify-between gap-4"
              style={{ backgroundColor: '#231A16' }}
            >
              <div className="flex items-center gap-3.5">
                <img
                  src={appSettings.logoUrl}
                  alt={`Logo ${appSettings.appName}`}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border border-amber-300/60 bg-[#FAF6EB] shrink-0"
                />
                <div>
                  <div className="text-[11px] tracking-wider text-amber-200 font-medium uppercase">
                    {appSettings.organizationName}
                  </div>
                  <div className="text-lg font-bold tracking-tight">
                    KARTU PESERTA UJI KECAKAPAN
                  </div>
                  <div className="text-xs text-stone-300">
                    Pramuka Garuda
                  </div>
                </div>
              </div>
              <div
                className="px-3 py-1.5 text-xs font-bold text-white shrink-0"
                style={{ backgroundColor: sop.headerColor }}
              >
                {participant.golongan.toUpperCase()}
              </div>
            </div>

            <div className="h-1.5 w-full" style={{ backgroundColor: sop.headerColor }} />

            <div className="p-6 flex flex-col sm:flex-row gap-6 justify-between items-start">
              <dl className="grid grid-cols-[140px_1fr] gap-y-2.5 gap-x-4 text-xs flex-1">
                <dt className="text-stone-500">No. Registrasi</dt>
                <dd className="font-mono font-bold text-stone-900 tabular-nums">
                  {participant.noRegistrasi}
                </dd>

                <dt className="text-stone-500">Nama Lengkap</dt>
                <dd className="font-bold text-sm text-stone-900">{participant.namaLengkap}</dd>

                <dt className="text-stone-500">Satuan</dt>
                <dd className="text-stone-800">{participant.gender}</dd>

                <dt className="text-stone-500">NTA Ayo Pramuka</dt>
                <dd className="font-mono text-stone-900 tabular-nums">{participant.ntaKta}</dd>

                <dt className="text-stone-500">Pangkalan</dt>
                <dd className="font-medium text-stone-900">{participant.namaPangkalan}</dd>

                <dt className="text-stone-500">Nomor Gudep</dt>
                <dd className="font-mono text-stone-800 tabular-nums">{participant.gudepNomor}</dd>

                <dt className="text-stone-500">Kwartir Ranting</dt>
                <dd className="text-stone-800">{participant.kwarran}</dd>

                <dt className="text-stone-500">Tanggal Daftar</dt>
                <dd className="text-stone-800">{formatTanggalPanjang(participant.tanggalDaftar)}</dd>
              </dl>

              <div className="flex flex-col items-center gap-2 shrink-0 self-center sm:self-start">
                <RealQrCode
                  value={buildCertificateVerifyUrl(participant.noRegistrasi)}
                  size={72}
                  alt={`QR Code verifikasi ${participant.noRegistrasi}`}
                />
                <div className="text-[10px] font-mono text-stone-500 tabular-nums">
                  {participant.noRegistrasi}
                </div>
              </div>
            </div>

            <div className="px-6 py-3 bg-stone-50 border-t border-stone-200 flex items-center justify-between text-[11px] text-stone-600">
              <span>Wajib dibawa saat Uji Kecakapan Wawancara & Gelar Karya.</span>
              <span className="font-semibold text-stone-800">
                Status: {STATUS_META[participant.status].label}
              </span>
            </div>
          </div>
        )}

        {docType === 'id' && idLayoutMode === 'single_pair' && (
          <div className="id-card-print-root w-full flex flex-col items-center gap-6">
            <div className="no-print flex flex-wrap justify-center gap-6">
              {(idRoleFilter === 'both' || idRoleFilter === 'PESERTA') && (
                <PelantikanIdCard
                  participant={participant}
                  holderRole="PESERTA"
                  seat={singleResolved.seat}
                  fallbackCode={singleResolved.fallbackCode}
                  withHyphen={useHyphen}
                  organizationShortName={appSettings.organizationShortName}
                />
              )}
              {(idRoleFilter === 'both' || idRoleFilter === 'ORANG TUA') && (
                <PelantikanIdCard
                  participant={participant}
                  holderRole="ORANG TUA"
                  seat={singleResolved.seat}
                  fallbackCode={singleResolved.fallbackCode}
                  withHyphen={useHyphen}
                  organizationShortName={appSettings.organizationShortName}
                />
              )}
            </div>

            {/* True-scale A4 9-up sheet used when printing single participant pair */}
            <div className="hidden print:grid id-card-a4-sheet">
              {(idRoleFilter === 'both' || idRoleFilter === 'PESERTA') && (
                <PelantikanIdCard
                  participant={participant}
                  holderRole="PESERTA"
                  seat={singleResolved.seat}
                  fallbackCode={singleResolved.fallbackCode}
                  withHyphen={useHyphen}
                  organizationShortName={appSettings.organizationShortName}
                  compactForSheet
                />
              )}
              {(idRoleFilter === 'both' || idRoleFilter === 'ORANG TUA') && (
                <PelantikanIdCard
                  participant={participant}
                  holderRole="ORANG TUA"
                  seat={singleResolved.seat}
                  fallbackCode={singleResolved.fallbackCode}
                  withHyphen={useHyphen}
                  organizationShortName={appSettings.organizationShortName}
                  compactForSheet
                />
              )}
            </div>
          </div>
        )}

        {docType === 'id' && idLayoutMode === 'a4_sheet' && (
          <div className="id-card-print-root w-full flex flex-col items-center gap-8">
            {idCardSheets.length === 0 ? (
              <div className="p-8 bg-white border border-stone-300 text-xs text-stone-600">
                Tidak ada peserta pada filter golongan yang dipilih.
              </div>
            ) : (
              idCardSheets.map((sheet, sheetIdx) => (
                <div key={`sheet-${sheetIdx}`} className="w-full flex flex-col items-center gap-2">
                  <div className="no-print text-[11px] font-semibold text-stone-600">
                    Lembar A4 #{sheetIdx + 1} — {sheet.length} dari 9 kartu (ukuran potong 3×3)
                  </div>
                  <div className="id-card-a4-sheet w-full max-w-[760px] aspect-[210/297] bg-white p-3 border border-stone-300 shadow-sm grid grid-cols-3 grid-rows-3 gap-1.5">
                    {sheet.map((card) => (
                      <PelantikanIdCard
                        key={card.key}
                        participant={card.participant}
                        holderRole={card.holderRole}
                        seat={card.seat}
                        fallbackCode={card.fallbackCode}
                        withHyphen={useHyphen}
                        organizationShortName={appSettings.organizationShortName}
                        compactForSheet
                      />
                    ))}
                    {Array.from({ length: Math.max(0, 9 - sheet.length) }).map((_, emptyIdx) => (
                      <div
                        key={`empty-${emptyIdx}`}
                        className="no-print border border-dashed border-stone-200 bg-stone-50/50 flex items-center justify-center text-[10px] text-stone-400"
                      >
                        Slot kosong
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {docType === 'sertifikat' && !isBulkCertActive && (
          <GarudaCertificate
            participant={participant}
            appSettings={appSettings}
            defaultPelantikanDate={pelantikanDate}
          />
        )}

        {isBulkCertActive && (
          <div className="certificate-bulk-print-root w-full flex flex-col items-center gap-8">
            {bulkCertSelected.length === 0 ? (
              <div className="no-print p-8 bg-white border border-stone-300 text-xs text-stone-600 text-center max-w-md">
                Tidak ada sertifikat yang dipilih untuk dicetak massal. Ubah filter status/golongan
                atau centang peserta di panel atas.
              </div>
            ) : (
              <>
                {bulkCertSelected.map((p, idx) => {
                  const hiddenOnScreen = !showAllCertPreviews && idx >= 3;
                  return (
                    <div
                      key={p.id}
                      className={`certificate-bulk-page w-full flex flex-col items-center gap-2 ${
                        hiddenOnScreen ? 'hidden print:block' : ''
                      }`}
                    >
                      <div className="no-print text-[11px] font-semibold text-stone-600">
                        Halaman {idx + 1} / {bulkCertSelected.length} — {p.namaLengkap} ({p.golongan} ·{' '}
                        {p.noRegistrasi})
                      </div>
                      <GarudaCertificate
                        participant={p}
                        appSettings={appSettings}
                        defaultPelantikanDate={pelantikanDate}
                      />
                    </div>
                  );
                })}
                {bulkCertSelected.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setShowAllCertPreviews((v) => !v)}
                    className="no-print px-4 py-2 text-xs font-semibold border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 cursor-pointer"
                  >
                    {showAllCertPreviews
                      ? 'Ringkas Pratinjau (3 Halaman Pertama)'
                      : `Tampilkan Semua Pratinjau (${bulkCertSelected.length} Halaman)`}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
