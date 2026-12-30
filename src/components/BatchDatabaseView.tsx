import React, { useMemo, useState } from 'react';
import {
  Archive,
  CalendarPlus,
  CheckCircle2,
  Database,
  Edit3,
  Layers,
  Lock,
  Play,
  Plus,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { buildBatchCode, buildBatchId, getBatchStatusLabel } from '../data/batchSeed';
import { formatTanggalIdPanjang } from '../data/sopData';
import type { BatchStatus, GarudaParticipation, SelectionBatch } from '../types';

interface BatchDatabaseViewProps {
  batches: SelectionBatch[];
  participations: GarudaParticipation[];
  createdByName: string;
  onCreateBatch: (batch: SelectionBatch, activateImmediately: boolean) => void;
  onCreateYearBatches: (tahun: number) => void;
  onActivateBatch: (batchId: string) => void;
  onUpdateBatch: (
    batchId: string,
    updates: Partial<
      Pick<
        SelectionBatch,
        | 'namaBatch'
        | 'tanggalMulaiDaftar'
        | 'tanggalTutupDaftar'
        | 'tanggalPelantikan'
        | 'skNomorPrefix'
        | 'catatan'
      >
    >
  ) => void;
  onToggleRegistrationClosed: (batchId: string) => void;
  onArchiveBatch: (batchId: string) => void;
  onDeleteDraftBatch: (batchId: string) => void;
  onOpenInDatabase: (batchId: string) => void;
}

function statusClass(status: BatchStatus): string {
  if (status === 'aktif') return 'text-emerald-800 bg-emerald-50 border-emerald-200';
  if (status === 'draft') return 'text-sky-800 bg-sky-50 border-sky-200';
  if (status === 'ditutup') return 'text-amber-800 bg-amber-50 border-amber-200';
  return 'text-stone-600 bg-stone-100 border-stone-200';
}

export function BatchDatabaseView({
  batches,
  participations,
  createdByName,
  onCreateBatch,
  onCreateYearBatches,
  onActivateBatch,
  onUpdateBatch,
  onToggleRegistrationClosed,
  onArchiveBatch,
  onDeleteDraftBatch,
  onOpenInDatabase,
}: BatchDatabaseViewProps) {
  const [filterTahun, setFilterTahun] = useState<string>('semua');
  const [filterStatus, setFilterStatus] = useState<string>('semua');

  const [createOpen, setCreateOpen] = useState(false);
  const [pairOpen, setPairOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<SelectionBatch | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<SelectionBatch | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SelectionBatch | null>(null);
  const [confirmActivate, setConfirmActivate] = useState<SelectionBatch | null>(null);

  // Single create form state
  const currentYear = new Date().getFullYear();
  const [newTahun, setNewTahun] = useState<number>(currentYear + 1);
  const [newBatchNumber, setNewBatchNumber] = useState<1 | 2>(1);
  const [newNamaBatch, setNewNamaBatch] = useState('');
  const [newMulai, setNewMulai] = useState(`${currentYear + 1}-01-15`);
  const [newTutup, setNewTutup] = useState(`${currentYear + 1}-02-15`);
  const [newPelantikan, setNewPelantikan] = useState(`${currentYear + 1}-04-18`);
  const [newSkPrefix, setNewSkPrefix] = useState(`SK/KWC-BJN/IV/${currentYear + 1}`);
  const [newCatatan, setNewCatatan] = useState('');
  const [activateOnCreate, setActivateOnCreate] = useState(false);
  const [formError, setFormError] = useState('');

  // Yearly pair create state
  const [pairYear, setPairYear] = useState<number>(currentYear + 1);
  const [pairError, setPairError] = useState('');

  // Edit draft state
  const [editDraft, setEditDraft] = useState({
    namaBatch: '',
    tanggalMulaiDaftar: '',
    tanggalTutupDaftar: '',
    tanggalPelantikan: '',
    skNomorPrefix: '',
    catatan: '',
  });

  const activeBatch = useMemo(() => batches.find((b) => b.status === 'aktif') || null, [batches]);

  // Count stats per batch strictly linked via batchId (fallback tahunSeleksi + batch 1 for legacy un-tagged rows)
  const batchStatsMap = useMemo(() => {
    const map = new Map<
      string,
      { uniqueMasters: Set<string>; total: number; graduated: number }
    >();
    for (const b of batches) {
      map.set(b.id, { uniqueMasters: new Set<string>(), total: 0, graduated: 0 });
    }
    for (const p of participations) {
      const targetId = p.batchId || buildBatchId(p.tahunSeleksi, p.batchNumber || 1);
      const entry = map.get(targetId);
      if (!entry) continue;
      entry.uniqueMasters.add(p.masterId);
      entry.total += 1;
      if (
        p.status === 'lulus_garuda' ||
        p.status === 'tervalidasi_pelantikan' ||
        p.status === 'dilantik'
      ) {
        entry.graduated += 1;
      }
    }
    return map;
  }, [batches, participations]);

  const allYears = useMemo(() => {
    const set = new Set<number>(batches.map((b) => b.tahun));
    return Array.from(set).sort((a, b) => b - a);
  }, [batches]);

  const filteredBatches = useMemo(() => {
    return batches.filter((b) => {
      if (filterTahun !== 'semua' && b.tahun !== Number(filterTahun)) return false;
      if (filterStatus !== 'semua' && b.status !== filterStatus) return false;
      return true;
    });
  }, [batches, filterTahun, filterStatus]);

  const groupedByYear = useMemo(() => {
    const map = new Map<number, SelectionBatch[]>();
    for (const b of filteredBatches) {
      const arr = map.get(b.tahun) || [];
      arr.push(b);
      map.set(b.tahun, arr);
    }
    for (const [, arr] of map.entries()) {
      arr.sort((a, b) => a.batchNumber - b.batchNumber);
    }
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0]);
  }, [filteredBatches]);

  const archivedCount = batches.filter((b) => b.status === 'arsip').length;
  const draftCount = batches.filter((b) => b.status === 'draft').length;

  function openSingleCreate() {
    const suggestedYear = allYears.length > 0 ? Math.max(...allYears) + 1 : currentYear;
    const hasB1 = batches.some((b) => b.tahun === suggestedYear && b.batchNumber === 1);
    const num: 1 | 2 = hasB1 ? 2 : 1;
    setNewTahun(suggestedYear);
    setNewBatchNumber(num);
    setNewNamaBatch(`Batch ${num} — ${suggestedYear}`);
    setNewMulai(num === 1 ? `${suggestedYear}-01-15` : `${suggestedYear}-07-15`);
    setNewTutup(num === 1 ? `${suggestedYear}-02-15` : `${suggestedYear}-08-15`);
    setNewPelantikan(num === 1 ? `${suggestedYear}-04-18` : `${suggestedYear}-10-17`);
    setNewSkPrefix(`SK/KWC-BJN/${num === 1 ? 'IV' : 'X'}/${suggestedYear}`);
    setNewCatatan('');
    setActivateOnCreate(!activeBatch);
    setFormError('');
    setCreateOpen(true);
  }

  function applyDefaultsForYearAndNum(yr: number, num: 1 | 2) {
    setNewTahun(yr);
    setNewBatchNumber(num);
    setNewNamaBatch(`Batch ${num} — ${yr}`);
    setNewMulai(num === 1 ? `${yr}-01-15` : `${yr}-07-15`);
    setNewTutup(num === 1 ? `${yr}-02-15` : `${yr}-08-15`);
    setNewPelantikan(num === 1 ? `${yr}-04-18` : `${yr}-10-17`);
    setNewSkPrefix(`SK/KWC-BJN/${num === 1 ? 'IV' : 'X'}/${yr}`);
  }

  function handleSubmitCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!Number.isInteger(newTahun) || newTahun < 2015 || newTahun > 2100) {
      setFormError('Tahun seleksi harus di antara 2015 dan 2100.');
      return;
    }
    const id = buildBatchId(newTahun, newBatchNumber);
    if (batches.some((b) => b.id === id || (b.tahun === newTahun && b.batchNumber === newBatchNumber))) {
      setFormError(
        `Database Batch ${newBatchNumber} untuk tahun ${newTahun} (${buildBatchCode(newTahun, newBatchNumber)}) sudah ada.`
      );
      return;
    }
    if (!newMulai || !newTutup || !newPelantikan) {
      setFormError('Mohon lengkapi tanggal mulai, tutup pendaftaran, dan pelantikan.');
      return;
    }
    const nowIso = new Date().toISOString();
    const created: SelectionBatch = {
      id,
      batchCode: buildBatchCode(newTahun, newBatchNumber),
      tahun: newTahun,
      batchNumber: newBatchNumber,
      namaBatch: newNamaBatch.trim() || `Batch ${newBatchNumber} — ${newTahun}`,
      tanggalMulaiDaftar: newMulai,
      tanggalTutupDaftar: newTutup,
      tanggalPelantikan: newPelantikan,
      skNomorPrefix: newSkPrefix.trim() || `SK/KWC-BJN/${newTahun}`,
      catatan: newCatatan.trim() || undefined,
      status: activateOnCreate ? 'aktif' : 'draft',
      registrationClosed: false,
      dataFinalized: false,
      createdByName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onCreateBatch(created, activateOnCreate);
    setCreateOpen(false);
  }

  function openPairCreate() {
    const suggested = allYears.length > 0 ? Math.max(...allYears) + 1 : currentYear;
    setPairYear(suggested);
    setPairError('');
    setPairOpen(true);
  }

  function handleSubmitPair(e: React.FormEvent) {
    e.preventDefault();
    if (!Number.isInteger(pairYear) || pairYear < 2015 || pairYear > 2100) {
      setPairError('Tahun harus di antara 2015 dan 2100.');
      return;
    }
    const b1Exists = batches.some((b) => b.tahun === pairYear && b.batchNumber === 1);
    const b2Exists = batches.some((b) => b.tahun === pairYear && b.batchNumber === 2);
    if (b1Exists && b2Exists) {
      setPairError(`Batch 1 dan Batch 2 untuk tahun ${pairYear} sudah lengkap.`);
      return;
    }
    onCreateYearBatches(pairYear);
    setPairOpen(false);
  }

  function openEditModal(b: SelectionBatch) {
    setEditingBatch(b);
    setEditDraft({
      namaBatch: b.namaBatch,
      tanggalMulaiDaftar: b.tanggalMulaiDaftar,
      tanggalTutupDaftar: b.tanggalTutupDaftar,
      tanggalPelantikan: b.tanggalPelantikan,
      skNomorPrefix: b.skNomorPrefix || '',
      catatan: b.catatan || '',
    });
  }

  function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBatch) return;
    onUpdateBatch(editingBatch.id, {
      namaBatch: editDraft.namaBatch.trim() || editingBatch.namaBatch,
      tanggalMulaiDaftar: editDraft.tanggalMulaiDaftar,
      tanggalTutupDaftar: editDraft.tanggalTutupDaftar,
      tanggalPelantikan: editDraft.tanggalPelantikan,
      skNomorPrefix: editDraft.skNomorPrefix.trim() || undefined,
      catatan: editDraft.catatan.trim() || undefined,
    });
    setEditingBatch(null);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 pb-5">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-800">
            Khusus Super Admin · Lintas Tahun (2 Batch / Tahun)
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 font-display">
            Database Batch Seleksi
          </h1>
          <p className="text-xs text-stone-600 max-w-2xl leading-relaxed">
            Kelola ruang database terpisah untuk <strong>Batch 1</strong> dan{' '}
            <strong>Batch 2</strong> setiap tahunnya serta tahun-tahun berikutnya. Setiap batch
            menyimpan nomor registrasi, jadwal, dan status sendiri tanpa pernah menghapus atau
            menimpa arsip batch sebelumnya.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openPairCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-900 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            Buat 2 Batch Tahunan
          </button>
          <button
            type="button"
            onClick={openSingleCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat Batch Baru
          </button>
        </div>
      </div>

      {/* Active Batch Highlight */}
      {activeBatch ? (
        <div className="bg-[#231A16] text-stone-100 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-amber-300 font-semibold uppercase tracking-wider">
              <Layers className="w-3.5 h-3.5" />
              <span>Batch Aktif Saat Ini</span>
              <span className="font-mono text-stone-300">· {activeBatch.batchCode}</span>
            </div>
            <div className="text-xl sm:text-2xl font-bold text-white font-display">
              {activeBatch.namaBatch}
            </div>
            <div className="text-xs text-stone-300 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
              <span>
                Pendaftaran: {formatTanggalIdPanjang(activeBatch.tanggalMulaiDaftar)} s.d.{' '}
                {formatTanggalIdPanjang(activeBatch.tanggalTutupDaftar)}
              </span>
              <span>
                Pelantikan: <strong className="text-white">{formatTanggalIdPanjang(activeBatch.tanggalPelantikan)}</strong>
              </span>
              {activeBatch.skNomorPrefix && (
                <span className="font-mono text-stone-300">SK: {activeBatch.skNomorPrefix}</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="border border-white/15 px-4 py-2.5 text-center">
              <div className="text-[10px] uppercase tracking-wider text-stone-400">Partisipasi</div>
              <div className="text-lg font-bold font-mono tabular-nums text-white">
                {batchStatsMap.get(activeBatch.id)?.total ?? 0}
              </div>
            </div>
            <div className="border border-white/15 px-4 py-2.5 text-center">
              <div className="text-[10px] uppercase tracking-wider text-stone-400">Status Daftar</div>
              <div className="text-xs font-bold text-amber-200 mt-1">
                {activeBatch.registrationClosed ? 'Ditutup' : 'Terbuka'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleRegistrationClosed(activeBatch.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white border border-white/15 cursor-pointer whitespace-nowrap"
            >
              {activeBatch.registrationClosed ? (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  Buka Pendaftaran
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  Tutup Pendaftaran
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-amber-50 border border-amber-300 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-950 space-y-1">
            <div className="font-bold">Belum ada Batch Seleksi yang aktif</div>
            <p className="text-amber-900">
              Buat batch baru atau aktifkan salah satu draf batch agar Gudep dan Admin Kwarcab dapat
              mulai mendaftarkan peserta.
            </p>
          </div>
          <button
            type="button"
            onClick={openSingleCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#231A16] text-white cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat & Aktifkan Batch
          </button>
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-stone-200 bg-white divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
        <div className="p-4">
          <div className="text-[11px] font-medium text-stone-500">Total Database Batch</div>
          <div className="mt-1 text-2xl font-bold font-display tabular-nums text-stone-900">
            {batches.length}
          </div>
          <div className="text-[11px] text-stone-500">Mencakup {allYears.length} tahun</div>
        </div>
        <div className="p-4">
          <div className="text-[11px] font-medium text-stone-500">Batch Aktif</div>
          <div className="mt-1 text-2xl font-bold font-display tabular-nums text-emerald-800">
            {activeBatch ? activeBatch.batchCode : '—'}
          </div>
          <div className="text-[11px] text-stone-500">
            {activeBatch ? activeBatch.namaBatch : 'Tidak ada yang aktif'}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] font-medium text-stone-500">Draf Mendatang</div>
          <div className="mt-1 text-2xl font-bold font-display tabular-nums text-sky-800">
            {draftCount}
          </div>
          <div className="text-[11px] text-stone-500">Siap diaktifkan saat periode tiba</div>
        </div>
        <div className="p-4">
          <div className="text-[11px] font-medium text-stone-500">Arsip Permanen</div>
          <div className="mt-1 text-2xl font-bold font-display tabular-nums text-stone-800">
            {archivedCount}
          </div>
          <div className="text-[11px] text-stone-500">Terkunci & tidak dapat tertimpa</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            value={filterTahun}
            onChange={(e) => setFilterTahun(e.target.value)}
            className="px-3 py-1.5 border border-stone-300 bg-white"
            aria-label="Filter tahun batch"
          >
            <option value="semua">Semua Tahun</option>
            {allYears.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-1.5 border border-stone-300 bg-white"
            aria-label="Filter status batch"
          >
            <option value="semua">Semua Status</option>
            <option value="aktif">Aktif</option>
            <option value="draft">Draf</option>
            <option value="ditutup">Ditutup</option>
            <option value="arsip">Arsip</option>
          </select>
        </div>
        <div className="text-xs text-stone-500 tabular-nums">
          Menampilkan <strong className="text-stone-900">{filteredBatches.length}</strong> batch
        </div>
      </div>

      {/* Grouped Batches by Year */}
      {groupedByYear.length === 0 ? (
        <div className="bg-white border border-stone-200 p-10 text-center space-y-2">
          <Layers className="w-8 h-8 text-stone-400 mx-auto" />
          <div className="text-sm font-bold text-stone-900">Belum ada database batch</div>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Klik <strong>Buat 2 Batch Tahunan</strong> untuk langsung menyiapkan Batch 1 dan Batch
            2 sekaligus, atau <strong>Buat Batch Baru</strong> untuk satu periode tertentu.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByYear.map(([year, list]) => (
            <div key={year} className="bg-white border border-stone-200">
              <div className="px-5 py-3 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-stone-900 font-display tabular-nums">
                  Tahun Seleksi {year}
                </h2>
                <span className="text-[11px] text-stone-500 tabular-nums">
                  {list.length} dari 2 slot batch tahunan
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[860px]">
                  <thead>
                    <tr className="border-b border-stone-200 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      <th className="py-2.5 px-4">Kode</th>
                      <th className="py-2.5 px-4">Nama Batch & Catatan</th>
                      <th className="py-2.5 px-4">Jadwal Pendaftaran</th>
                      <th className="py-2.5 px-4">Pelantikan</th>
                      <th className="py-2.5 px-4 text-right">Individu</th>
                      <th className="py-2.5 px-4 text-right">Partisipasi</th>
                      <th className="py-2.5 px-4 text-right">Lulus/Dilantik</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Aksi Super Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {list.map((b) => {
                      const stats = batchStatsMap.get(b.id) || {
                        uniqueMasters: new Set<string>(),
                        total: 0,
                        graduated: 0,
                      };
                      const canDelete = b.status !== 'aktif' && stats.total === 0;
                      const isArchived = b.status === 'arsip';

                      return (
                        <tr key={b.id} className="hover:bg-stone-50/70">
                          <td className="py-3.5 px-4 font-mono font-bold text-stone-900 whitespace-nowrap">
                            {b.batchCode}
                          </td>
                          <td className="py-3.5 px-4 max-w-[230px]">
                            <div className="font-semibold text-stone-900">{b.namaBatch}</div>
                            {b.catatan && (
                              <div className="text-[11px] text-stone-500 truncate mt-0.5">
                                {b.catatan}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-stone-700 font-mono text-[11px] whitespace-nowrap tabular-nums">
                            {b.tanggalMulaiDaftar} s.d. {b.tanggalTutupDaftar}
                          </td>
                          <td className="py-3.5 px-4 text-stone-800 font-mono text-[11px] whitespace-nowrap tabular-nums">
                            {b.tanggalPelantikan}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-stone-900">
                            {stats.uniqueMasters.size}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-stone-700">
                            {stats.total}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-800">
                            {stats.graduated}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 border text-[11px] font-semibold ${statusClass(b.status)}`}
                            >
                              {getBatchStatusLabel(b.status)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {b.status !== 'aktif' && !isArchived && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmActivate(b)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#231A16] text-white text-[11px] font-medium hover:bg-[#3B2E28] cursor-pointer"
                                  title="Aktifkan batch ini"
                                >
                                  <Play className="w-3 h-3" />
                                  Aktifkan
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenInDatabase(b.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 bg-white text-stone-700 text-[11px] hover:bg-stone-100 cursor-pointer"
                                title="Lihat partisipasi batch di Database Induk"
                              >
                                <Database className="w-3 h-3" />
                              </button>
                              {!isArchived && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(b)}
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 bg-white text-stone-700 text-[11px] hover:bg-stone-100 cursor-pointer"
                                  title="Edit jadwal & catatan batch"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                              )}
                              {!isArchived && b.status !== 'draft' && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmArchive(b)}
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 bg-white text-stone-700 text-[11px] hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
                                  title="Arsipkan batch secara permanen"
                                >
                                  <Archive className="w-3 h-3" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete(b)}
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-red-200 bg-white text-red-700 text-[11px] hover:bg-red-50 cursor-pointer"
                                  title="Hapus draf batch kosong"
                                >
                                  <Trash2 className="w-3 h-3" />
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
            </div>
          ))}
        </div>
      )}

      {/* Rules Reminder */}
      <div className="bg-stone-50 border border-stone-200 p-4 text-xs text-stone-600 flex items-start gap-2.5">
        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Keamanan Data Historis:</strong> Batch yang sudah memiliki data peserta tidak
          dapat dihapus. Mengaktifkan batch baru akan otomatis memindahkan status batch aktif
          sebelumnya menjadi <em>Ditutup</em> agar seluruh riwayat tetap utuh di Database Induk
          lintas tahun.
        </p>
      </div>

      {/* Modal: Buat Batch Baru (Tunggal) */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-stone-200 w-full max-w-lg">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-stone-900">Buat Database Batch Baru</h2>
                <p className="text-xs text-stone-500 mt-0.5 font-mono">
                  Kode otomatis: {buildBatchCode(newTahun, newBatchNumber)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 text-stone-400 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitCreate} className="p-6 space-y-4 text-xs">
              {formError && (
                <div className="px-3.5 py-2.5 bg-red-50 border border-red-200 text-red-900">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Tahun Seleksi *</span>
                  <input
                    type="number"
                    min={2015}
                    max={2100}
                    value={newTahun}
                    onChange={(e) => {
                      const yr = Number(e.target.value) || currentYear;
                      applyDefaultsForYearAndNum(yr, newBatchNumber);
                      setFormError('');
                    }}
                    className="w-full px-3 py-2 border border-stone-300 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Slot Batch Tahunan *</span>
                  <select
                    value={newBatchNumber}
                    onChange={(e) => {
                      const num = Number(e.target.value) === 2 ? 2 : 1;
                      applyDefaultsForYearAndNum(newTahun, num);
                      setFormError('');
                    }}
                    className="w-full px-3 py-2 border border-stone-300 bg-white"
                  >
                    <option value={1}>Batch 1 (Semester I)</option>
                    <option value={2}>Batch 2 (Semester II)</option>
                  </select>
                </label>
                <label className="col-span-2 space-y-1">
                  <span className="font-semibold text-stone-700">Nama Batch *</span>
                  <input
                    type="text"
                    value={newNamaBatch}
                    onChange={(e) => setNewNamaBatch(e.target.value)}
                    placeholder={`Batch ${newBatchNumber} — ${newTahun}`}
                    className="w-full px-3 py-2 border border-stone-300"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Mulai Pendaftaran *</span>
                  <input
                    type="date"
                    value={newMulai}
                    onChange={(e) => setNewMulai(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Tutup Pendaftaran *</span>
                  <input
                    type="date"
                    value={newTutup}
                    onChange={(e) => setNewTutup(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Tanggal Pelantikan *</span>
                  <input
                    type="date"
                    value={newPelantikan}
                    onChange={(e) => setNewPelantikan(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Awalan Nomor SK</span>
                  <input
                    type="text"
                    value={newSkPrefix}
                    onChange={(e) => setNewSkPrefix(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 font-mono"
                  />
                </label>
                <label className="col-span-2 space-y-1">
                  <span className="font-semibold text-stone-700">Catatan (Opsional)</span>
                  <textarea
                    rows={2}
                    value={newCatatan}
                    onChange={(e) => setNewCatatan(e.target.value)}
                    placeholder="Keterangan pelaksanaan batch..."
                    className="w-full px-3 py-2 border border-stone-300"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-stone-700 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activateOnCreate}
                  onChange={(e) => setActivateOnCreate(e.target.checked)}
                />
                <span>Langsung jadikan batch aktif (batch aktif sebelumnya menjadi Ditutup)</span>
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 border border-stone-300 text-stone-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#231A16] text-white font-medium hover:bg-[#3B2E28] cursor-pointer"
                >
                  Simpan Database Batch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Buat 2 Batch Tahunan Sekaligus */}
      {pairOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 w-full max-w-md">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-stone-900">Buat 2 Batch Tahunan</h2>
              <button
                type="button"
                onClick={() => setPairOpen(false)}
                className="p-1 text-stone-400 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitPair} className="p-6 space-y-4 text-xs">
              {pairError && (
                <div className="px-3.5 py-2.5 bg-red-50 border border-red-200 text-red-900">
                  {pairError}
                </div>
              )}
              <p className="text-stone-600 leading-relaxed">
                Sistem akan membuat sekaligus <strong>Batch 1</strong> (semester I: Jan–Apr) dan{' '}
                <strong>Batch 2</strong> (semester II: Jul–Okt) berstatus <em>Draf</em> untuk tahun
                yang dipilih. Slot yang sudah ada tidak akan ditimpa.
              </p>
              <label className="block space-y-1">
                <span className="font-semibold text-stone-700">Tahun Pelaksanaan *</span>
                <input
                  type="number"
                  min={2015}
                  max={2100}
                  value={pairYear}
                  onChange={(e) => {
                    setPairYear(Number(e.target.value) || currentYear + 1);
                    setPairError('');
                  }}
                  className="w-full px-3 py-2 border border-stone-300 font-mono text-sm"
                />
              </label>
              <div className="p-3 bg-stone-50 border border-stone-200 font-mono text-[11px] space-y-1 text-stone-700">
                <div>• {buildBatchCode(pairYear, 1)} — Batch 1 — {pairYear} (Pelantikan {pairYear}-04-18)</div>
                <div>• {buildBatchCode(pairYear, 2)} — Batch 2 — {pairYear} (Pelantikan {pairYear}-10-17)</div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPairOpen(false)}
                  className="px-4 py-2 border border-stone-300 text-stone-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#231A16] text-white font-medium hover:bg-[#3B2E28] cursor-pointer"
                >
                  Buat Batch 1 & 2
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Batch */}
      {editingBatch && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 w-full max-w-lg">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-stone-900">Edit Batch {editingBatch.batchCode}</h2>
                <p className="text-[11px] text-stone-500">
                  Kode batch, tahun, dan nomor batch bersifat permanen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingBatch(null)}
                className="p-1 text-stone-400 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="col-span-2 space-y-1">
                  <span className="font-semibold text-stone-700">Nama Batch</span>
                  <input
                    type="text"
                    value={editDraft.namaBatch}
                    onChange={(e) => setEditDraft({ ...editDraft, namaBatch: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Mulai Pendaftaran</span>
                  <input
                    type="date"
                    value={editDraft.tanggalMulaiDaftar}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, tanggalMulaiDaftar: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-stone-300 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Tutup Pendaftaran</span>
                  <input
                    type="date"
                    value={editDraft.tanggalTutupDaftar}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, tanggalTutupDaftar: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-stone-300 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Tanggal Pelantikan</span>
                  <input
                    type="date"
                    value={editDraft.tanggalPelantikan}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, tanggalPelantikan: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-stone-300 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Awalan Nomor SK</span>
                  <input
                    type="text"
                    value={editDraft.skNomorPrefix}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, skNomorPrefix: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-stone-300 font-mono"
                  />
                </label>
                <label className="col-span-2 space-y-1">
                  <span className="font-semibold text-stone-700">Catatan</span>
                  <textarea
                    rows={2}
                    value={editDraft.catatan}
                    onChange={(e) => setEditDraft({ ...editDraft, catatan: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setEditingBatch(null)}
                  className="px-4 py-2 border border-stone-300 text-stone-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#231A16] text-white font-medium hover:bg-[#3B2E28] cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Activate Modal */}
      {confirmActivate && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-bold text-stone-900">
              Aktifkan {confirmActivate.namaBatch}?
            </h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Pendaftaran peserta baru akan diarahkan ke batch{' '}
              <strong className="font-mono">{confirmActivate.batchCode}</strong> dengan batas usia
              mengacu pada tanggal pelantikan{' '}
              <strong>{formatTanggalIdPanjang(confirmActivate.tanggalPelantikan)}</strong>.
              {activeBatch && (
                <>
                  {' '}
                  Batch aktif saat ini (<strong>{activeBatch.namaBatch}</strong>) akan otomatis
                  diubah statusnya menjadi <em>Ditutup</em> tanpa menghapus data.
                </>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmActivate(null)}
                className="px-4 py-2 text-xs border border-stone-300 text-stone-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onActivateBatch(confirmActivate.id);
                  setConfirmActivate(null);
                }}
                className="px-4 py-2 text-xs font-medium bg-[#231A16] text-white cursor-pointer"
              >
                Ya, Aktifkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Archive Modal */}
      {confirmArchive && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-bold text-stone-900">
              Arsipkan {confirmArchive.namaBatch}?
            </h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Batch yang diarsipkan akan terkunci permanen sebagai riwayat di Database Induk dan
              tidak dapat diubah atau tertimpa oleh batch mendatang.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmArchive(null)}
                className="px-4 py-2 text-xs border border-stone-300 text-stone-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onArchiveBatch(confirmArchive.id);
                  setConfirmArchive(null);
                }}
                className="px-4 py-2 text-xs font-medium bg-amber-800 text-white cursor-pointer"
              >
                Ya, Arsipkan Permanen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Empty Draft Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-bold text-stone-900">
              Hapus Draf {confirmDelete.namaBatch}?
            </h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Batch ini belum memiliki data partisipasi peserta. Setelah dihapus, slot{' '}
              <strong className="font-mono">{confirmDelete.batchCode}</strong> dapat dibuat ulang
              kapan saja.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-xs border border-stone-300 text-stone-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteDraftBatch(confirmDelete.id);
                  setConfirmDelete(null);
                }}
                className="px-4 py-2 text-xs font-medium bg-red-700 text-white cursor-pointer"
              >
                Hapus Draf
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
