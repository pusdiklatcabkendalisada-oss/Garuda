import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  GitMerge,
  History,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  exportFullParticipationsExcel,
  exportMastersExcel,
  findMatchingMasterForRegistration,
  getParticipantStatusLabel,
  getVerificationStatusLabel,
  GOLONGAN_LIST,
} from '../data/masterDatabaseSeed';
import { KWARRAN_BOJONEGORO } from '../data/sopData';
import {
  buildYearGolonganRegNo,
  getNextRegSeqForGolongan,
} from '../data/batchSeed';
import {
  auth,
  loadMasterDatabaseCountFromFirestore,
  signInFirebaseWithGoogle,
  signOutFirebase,
  syncMasterDatabaseToFirestore,
} from '../lib/firebase';
import type {
  AuditLogEntry,
  DuplicateReport,
  GarudaMaster,
  GarudaParticipation,
  Gender,
  Golongan,
  ParticipantStatus,
  SelectionBatch,
  UserAccount,
} from '../types';

type SubTab = 'profil' | 'statistik' | 'duplikat' | 'audit';

interface MasterDatabaseViewProps {
  currentUser: UserAccount;
  masters: GarudaMaster[];
  participations: GarudaParticipation[];
  duplicateReports: DuplicateReport[];
  auditLogs: AuditLogEntry[];
  batches?: SelectionBatch[];
  initialBatchFilter?: string;
  onVerifyMaster: (masterId: string) => void;
  onUpdateMaster: (masterId: string, updates: Partial<Pick<GarudaMaster, 'namaLengkap' | 'tempatLahir' | 'tanggalLahir' | 'ntaKta' | 'kwarranAsal' | 'gudepAsalNomor' | 'namaPangkalanAsal'>>) => void;
  onEnrollParticipation: (payload: {
    mode: 'existing' | 'new';
    existingMasterId?: string;
    newMaster?: {
      namaLengkap: string;
      gender: Gender;
      tempatLahir: string;
      tanggalLahir: string;
      ntaKta: string;
      kwarranAsal: string;
      gudepAsalNomor: string;
      namaPangkalanAsal: string;
    };
    tahunSeleksi: number;
    noRegistrasi: string;
    golongan: Golongan;
    kwarran: string;
    gudepNomor: string;
    namaPangkalan: string;
    namaPembina: string;
    noHpPembina?: string;
    tanggalDaftar: string;
    status: ParticipantStatus;
    interviewAverage?: number;
    gelarKaryaJudul?: string;
    nomorSk?: string;
    nomorSertifikat?: string;
    tanggalPelantikan?: string;
    isArchivedPeriod: boolean;
  }) => void;
  onMergeDuplicate: (reportId: string, note: string) => void;
  onResolveDuplicate: (reportId: string, resolution: 'individu_berbeda' | 'diabaikan', note: string) => void;
  onRescanDuplicates: () => number;
  onLogExport: (exportLabel: string, rowCount: number) => void;
}

const ALL_STATUSES: ParticipantStatus[] = [
  'terdaftar',
  'revisi_klarifikasi',
  'lolos_administrasi',
  'tidak_lolos_admin',
  'lulus_garuda',
  'belum_lulus_wawancara',
  'tervalidasi_pelantikan',
  'dilantik',
];

function statusTone(status: ParticipantStatus): string {
  if (status === 'dilantik' || status === 'tervalidasi_pelantikan') return 'text-emerald-800';
  if (status === 'lulus_garuda' || status === 'lolos_administrasi') return 'text-sky-800';
  if (status === 'revisi_klarifikasi') return 'text-amber-800';
  if (status === 'tidak_lolos_admin' || status === 'belum_lulus_wawancara') return 'text-red-800';
  return 'text-stone-700';
}

export function MasterDatabaseView({
  currentUser,
  masters,
  participations,
  duplicateReports,
  auditLogs,
  batches = [],
  initialBatchFilter = 'semua',
  onVerifyMaster,
  onUpdateMaster,
  onEnrollParticipation,
  onMergeDuplicate,
  onResolveDuplicate,
  onRescanDuplicates,
  onLogExport,
}: MasterDatabaseViewProps) {
  const isAdmin = currentUser.role === 'super_admin' || currentUser.role === 'admin_kwarcab';
  const [subTab, setSubTab] = useState<SubTab>('profil');

  // Search & filters
  const [search, setSearch] = useState('');
  const [filterGolongan, setFilterGolongan] = useState<string>('semua');
  const [filterKwarran, setFilterKwarran] = useState<string>('semua');
  const [filterTahun, setFilterTahun] = useState<string>('semua');
  const [filterBatch, setFilterBatch] = useState<string>(initialBatchFilter || 'semua');
  const [filterVerifikasi, setFilterVerifikasi] = useState<string>('semua');
  const [showMerged, setShowMerged] = useState(false);

  useEffect(() => {
    setFilterBatch(initialBatchFilter || 'semua');
  }, [initialBatchFilter]);

  // Selected master detail drawer
  const [selectedMasterId, setSelectedMasterId] = useState<string | null>(null);
  const [editingMaster, setEditingMaster] = useState(false);
  const [editDraft, setEditDraft] = useState({
    namaLengkap: '',
    tempatLahir: '',
    tanggalLahir: '',
    ntaKta: '',
    kwarranAsal: '',
    gudepAsalNomor: '',
    namaPangkalanAsal: '',
  });

  // Enroll new period modal
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrollPreselectedMasterId, setEnrollPreselectedMasterId] = useState<string | undefined>(undefined);

  // Duplicate resolution notes
  const [dupNotes, setDupNotes] = useState<Record<string, string>>({});

  // Firebase Auth & Sync state
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [remoteCounts, setRemoteCounts] = useState<{
    masters: number;
    participations: number;
    auditLogs: number;
  } | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFbUser(u);
    });
    return () => unsub();
  }, []);

  const mastersById = useMemo(() => {
    const map = new Map<string, GarudaMaster>();
    for (const m of masters) map.set(m.id, m);
    return map;
  }, [masters]);

  const participationsByMaster = useMemo(() => {
    const map = new Map<string, GarudaParticipation[]>();
    for (const p of participations) {
      const list = map.get(p.masterId) || [];
      list.push(p);
      map.set(p.masterId, list);
    }
    for (const [, list] of map.entries()) {
      list.sort(
        (a, b) =>
          b.tahunSeleksi - a.tahunSeleksi ||
          b.tanggalDaftar.localeCompare(a.tanggalDaftar)
      );
    }
    return map;
  }, [participations]);

  const allYears = useMemo(() => {
    const set = new Set<number>();
    for (const p of participations) set.add(p.tahunSeleksi);
    return Array.from(set).sort((a, b) => b - a);
  }, [participations]);

  const activeMasters = useMemo(
    () => masters.filter((m) => m.verificationStatus !== 'duplikat_digabung'),
    [masters]
  );

  const pendingDuplicateReports = useMemo(
    () => duplicateReports.filter((r) => r.status === 'menunggu_verifikasi'),
    [duplicateReports]
  );

  const resolvedDuplicateReports = useMemo(
    () => duplicateReports.filter((r) => r.status !== 'menunggu_verifikasi'),
    [duplicateReports]
  );

  const multiPeriodCount = useMemo(() => {
    let count = 0;
    for (const m of activeMasters) {
      const hist = participationsByMaster.get(m.id) || [];
      if (hist.length >= 2) count += 1;
    }
    return count;
  }, [activeMasters, participationsByMaster]);

  const filteredMasters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return masters.filter((m) => {
      if (!showMerged && m.verificationStatus === 'duplikat_digabung') return false;
      if (filterVerifikasi !== 'semua' && m.verificationStatus !== filterVerifikasi) return false;

      const hist = participationsByMaster.get(m.id) || [];

      if (filterGolongan !== 'semua') {
        if (!hist.some((h) => h.golongan === filterGolongan)) return false;
      }
      if (filterKwarran !== 'semua') {
        const kwMatch =
          m.kwarranAsal === filterKwarran || hist.some((h) => h.kwarran === filterKwarran);
        if (!kwMatch) return false;
      }
      if (filterTahun !== 'semua') {
        const y = Number(filterTahun);
        if (!hist.some((h) => h.tahunSeleksi === y)) return false;
      }
      if (isAdmin && filterBatch !== 'semua') {
        if (!hist.some((h) => (h.batchId || `batch-${h.tahunSeleksi}-${h.batchNumber || 1}`) === filterBatch)) {
          return false;
        }
      }

      if (q) {
        const masterMatch =
          m.namaLengkap.toLowerCase().includes(q) ||
          m.idInduk.toLowerCase().includes(q) ||
          m.ntaKta.toLowerCase().includes(q) ||
          m.kwarranAsal.toLowerCase().includes(q) ||
          m.gudepAsalNomor.toLowerCase().includes(q) ||
          m.namaPangkalanAsal.toLowerCase().includes(q);
        const histMatch = hist.some(
          (h) =>
            h.noRegistrasi.toLowerCase().includes(q) ||
            h.golongan.toLowerCase().includes(q) ||
            h.namaPangkalan.toLowerCase().includes(q) ||
            h.gudepNomor.toLowerCase().includes(q) ||
            h.kwarran.toLowerCase().includes(q) ||
            (h.batchCode || '').toLowerCase().includes(q) ||
            String(h.tahunSeleksi).includes(q)
        );
        if (!masterMatch && !histMatch) return false;
      }

      return true;
    });
  }, [
    masters,
    participationsByMaster,
    search,
    filterGolongan,
    filterKwarran,
    filterTahun,
    filterBatch,
    filterVerifikasi,
    showMerged,
    isAdmin,
  ]);

  // Period statistics (separate unique individuals vs participations)
  const periodStats = useMemo(() => {
    const byYear = new Map<
      number,
      {
        year: number;
        uniqueMasterIds: Set<string>;
        totalParticipations: number;
        lolosAdmin: number;
        lulus: number;
        dilantik: number;
        byGolongan: Record<Golongan, number>;
      }
    >();

    for (const p of participations) {
      let row = byYear.get(p.tahunSeleksi);
      if (!row) {
        row = {
          year: p.tahunSeleksi,
          uniqueMasterIds: new Set<string>(),
          totalParticipations: 0,
          lolosAdmin: 0,
          lulus: 0,
          dilantik: 0,
          byGolongan: { Siaga: 0, Penggalang: 0, Penegak: 0, Pandega: 0 },
        };
        byYear.set(p.tahunSeleksi, row);
      }
      row.uniqueMasterIds.add(p.masterId);
      row.totalParticipations += 1;
      row.byGolongan[p.golongan] += 1;
      if (
        p.status === 'lolos_administrasi' ||
        p.status === 'lulus_garuda' ||
        p.status === 'tervalidasi_pelantikan' ||
        p.status === 'dilantik'
      ) {
        row.lolosAdmin += 1;
      }
      if (
        p.status === 'lulus_garuda' ||
        p.status === 'tervalidasi_pelantikan' ||
        p.status === 'dilantik'
      ) {
        row.lulus += 1;
      }
      if (p.status === 'dilantik') {
        row.dilantik += 1;
      }
    }

    return Array.from(byYear.values()).sort((a, b) => b.year - a.year);
  }, [participations]);

  const kwarranStats = useMemo(() => {
    const map = new Map<
      string,
      { kwarran: string; uniqueMasterIds: Set<string>; totalParticipations: number; dilantik: number }
    >();
    for (const p of participations) {
      let row = map.get(p.kwarran);
      if (!row) {
        row = {
          kwarran: p.kwarran,
          uniqueMasterIds: new Set<string>(),
          totalParticipations: 0,
          dilantik: 0,
        };
        map.set(p.kwarran, row);
      }
      row.uniqueMasterIds.add(p.masterId);
      row.totalParticipations += 1;
      if (p.status === 'dilantik') row.dilantik += 1;
    }
    return Array.from(map.values()).sort((a, b) => b.totalParticipations - a.totalParticipations);
  }, [participations]);

  const selectedMaster = selectedMasterId ? mastersById.get(selectedMasterId) || null : null;
  const selectedMasterHistory = selectedMaster
    ? participationsByMaster.get(selectedMaster.id) || []
    : [];
  const mergedOriginRecords = selectedMaster
    ? masters.filter((m) => m.mergedIntoMasterId === selectedMaster.id)
    : [];

  function openMasterDetail(m: GarudaMaster) {
    setSelectedMasterId(m.id);
    setEditingMaster(false);
    setEditDraft({
      namaLengkap: m.namaLengkap,
      tempatLahir: m.tempatLahir,
      tanggalLahir: m.tanggalLahir,
      ntaKta: m.ntaKta,
      kwarranAsal: m.kwarranAsal,
      gudepAsalNomor: m.gudepAsalNomor,
      namaPangkalanAsal: m.namaPangkalanAsal,
    });
  }

  function handleSaveMasterEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMaster) return;
    onUpdateMaster(selectedMaster.id, {
      namaLengkap: editDraft.namaLengkap.trim() || selectedMaster.namaLengkap,
      tempatLahir: editDraft.tempatLahir.trim() || selectedMaster.tempatLahir,
      tanggalLahir: editDraft.tanggalLahir || selectedMaster.tanggalLahir,
      ntaKta: editDraft.ntaKta.trim() || selectedMaster.ntaKta,
      kwarranAsal: editDraft.kwarranAsal || selectedMaster.kwarranAsal,
      gudepAsalNomor: editDraft.gudepAsalNomor.trim() || selectedMaster.gudepAsalNomor,
      namaPangkalanAsal: editDraft.namaPangkalanAsal.trim() || selectedMaster.namaPangkalanAsal,
    });
    setEditingMaster(false);
  }

  function handleExportMasters() {
    exportMastersExcel(filteredMasters, participations);
    onLogExport('Ekspor Excel Profil Induk (garudaMaster)', filteredMasters.length);
  }

  function handleExportParticipations() {
    const allowedIds = new Set(filteredMasters.map((m) => m.id));
    const rows = participations.filter((p) => {
      if (!allowedIds.has(p.masterId)) return false;
      if (filterTahun !== 'semua' && p.tahunSeleksi !== Number(filterTahun)) return false;
      if (filterGolongan !== 'semua' && p.golongan !== filterGolongan) return false;
      if (filterKwarran !== 'semua' && p.kwarran !== filterKwarran) return false;
      return true;
    });
    exportFullParticipationsExcel(rows, mastersById);
    onLogExport('Ekspor Excel Riwayat Partisipasi (garudaParticipation)', rows.length);
  }

  async function handleGoogleSignIn() {
    setSyncBusy(true);
    setSyncError(null);
    setSyncMessage(null);
    try {
      const user = await signInFirebaseWithGoogle();
      setFbUser(user);
      setSyncMessage(`Terhubung ke Firebase Auth sebagai ${user.email || user.displayName}.`);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.'
      );
    } finally {
      setSyncBusy(false);
    }
  }

  async function handleSyncFirestore() {
    setSyncBusy(true);
    setSyncError(null);
    setSyncMessage(null);
    try {
      const res = await syncMasterDatabaseToFirestore({
        masters,
        participations,
        duplicates: duplicateReports,
        auditLogs,
        batches,
      });
      setSyncMessage(
        `Sinkronisasi berhasil: ${res.syncedMasters} profil induk, ${res.syncedParticipations} partisipasi, ${res.syncedReports} laporan duplikat, dan 1 log audit tersimpan di Cloud Firestore.`
      );
      const counts = await loadMasterDatabaseCountFromFirestore().catch(() => null);
      if (counts) setRemoteCounts(counts);
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Sinkronisasi gagal. Pastikan akun Google Anda memiliki izin admin.'
      );
    } finally {
      setSyncBusy(false);
    }
  }

  async function handleCheckRemoteCount() {
    setSyncBusy(true);
    setSyncError(null);
    try {
      const counts = await loadMasterDatabaseCountFromFirestore();
      setRemoteCounts(counts);
      setSyncMessage('Jumlah dokumen di Cloud Firestore berhasil dimuat.');
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Gagal membaca jumlah dokumen Firestore.'
      );
    } finally {
      setSyncBusy(false);
    }
  }

  async function handleFirebaseSignOut() {
    setSyncBusy(true);
    setSyncError(null);
    try {
      await signOutFirebase();
      setRemoteCounts(null);
      setSyncMessage('Koneksi Firebase Auth diputus.');
    } finally {
      setSyncBusy(false);
    }
  }

  const tabs: Array<{ id: SubTab; label: string; icon: typeof Database; count?: number; adminOnly?: boolean }> = [
    { id: 'profil', label: 'Profil Induk & Riwayat', icon: Database },
    { id: 'statistik', label: 'Statistik Lintas Periode', icon: BarChart3 },
    {
      id: 'duplikat',
      label: 'Deteksi Data Ganda',
      icon: GitMerge,
      count: pendingDuplicateReports.length,
      adminOnly: true,
    },
    { id: 'audit', label: 'Audit Log & Firestore', icon: ShieldCheck, adminOnly: true },
  ];

  const visibleTabs = tabs.filter((t) => !t.adminOnly || isAdmin);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 pb-5">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-800">
            {isAdmin ? 'Arsip Permanen Lintas Tahun' : 'Data Khusus Batch Aktif'}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 font-display">
            Database Induk Pramuka Garuda
          </h1>
          <p className="text-xs text-stone-600 max-w-2xl leading-relaxed">
            {isAdmin ? (
              <>
                Kwartir Cabang Gerakan Pramuka Bojonegoro. Memisahkan identitas individu permanen (
                <span className="font-mono text-stone-800">garudaMaster</span>) dari riwayat setiap
                periode seleksi (<span className="font-mono text-stone-800">garudaParticipation</span>
                ) agar data tahun sebelumnya tetap utuh dan tidak pernah tertimpa.
              </>
            ) : (
              <>
                Kwartir Cabang Gerakan Pramuka Bojonegoro. Akun Anda hanya menampilkan data peserta
                pada batch yang sedang aktif
                {batches[0] ? (
                  <>
                    {' '}
                    (<strong>{batches[0].namaBatch}</strong> ·{' '}
                    <span className="font-mono">{batches[0].batchCode}</span>)
                  </>
                ) : (
                  ' (saat ini belum ada batch aktif)'
                )}
                .
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportMasters}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Excel Profil Induk
          </button>
          <button
            type="button"
            onClick={handleExportParticipations}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Excel Riwayat Periode
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEnrollPreselectedMasterId(undefined);
                setEnrollOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Partisipasi Periode
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip — Explicitly separate unique individuals vs total participations */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-stone-200 bg-white divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-stone-500">Individu Unik (Master)</div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-stone-900 tabular-nums font-display">
            {activeMasters.length}
          </div>
          <div className="mt-1 text-[11px] text-stone-500">
            ID Induk permanen unik
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-stone-500">Total Partisipasi</div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-stone-900 tabular-nums font-display">
            {participations.length}
          </div>
          <div className="mt-1 text-[11px] text-stone-500 tabular-nums">
            Tersebar di {allYears.length} tahun seleksi
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-stone-500">Peserta Lintas Periode</div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-stone-900 tabular-nums font-display">
            {multiPeriodCount}
          </div>
          <div className="mt-1 text-[11px] text-stone-500">
            Memiliki &ge; 2 riwayat seleksi
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-stone-500">
            {isAdmin ? 'Antrean Verifikasi Duplikat' : 'Periode Tercatat'}
          </div>
          <div
            className={`mt-1.5 text-2xl sm:text-3xl font-bold tabular-nums font-display ${
              isAdmin && pendingDuplicateReports.length > 0 ? 'text-amber-700' : 'text-stone-900'
            }`}
          >
            {isAdmin ? pendingDuplicateReports.length : allYears.length}
          </div>
          <div className="mt-1 text-[11px] text-stone-500">
            {isAdmin
              ? 'Perlu verifikasi manual Admin'
              : allYears.length > 0
                ? `${Math.min(...allYears)} – ${Math.max(...allYears)}`
                : 'Belum ada data'}
          </div>
        </div>
      </div>

      {/* Sub-tab Navigation */}
      <div className="flex flex-wrap gap-1 border-b border-stone-200">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'border-[#231A16] text-stone-950 bg-white'
                  : 'border-transparent text-stone-500 hover:text-stone-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {typeof t.count === 'number' && t.count > 0 && (
                <span className="font-mono tabular-nums text-amber-800">({t.count})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Profil Induk & Riwayat */}
      {subTab === 'profil' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="bg-white border border-stone-200 p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, ID Induk, No. Registrasi, KTA, Gudep, atau Kwarran..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-stone-300 bg-white focus:outline-none focus:border-stone-800"
                />
              </div>

              <select
                value={filterTahun}
                onChange={(e) => setFilterTahun(e.target.value)}
                className="md:col-span-2 px-3 py-2 text-xs border border-stone-300 bg-white"
                aria-label="Filter tahun seleksi"
              >
                <option value="semua">Semua Tahun</option>
                {allYears.map((y) => (
                  <option key={y} value={y}>
                    Periode {y}
                  </option>
                ))}
              </select>

              <select
                value={filterGolongan}
                onChange={(e) => setFilterGolongan(e.target.value)}
                className="md:col-span-2 px-3 py-2 text-xs border border-stone-300 bg-white"
                aria-label="Filter golongan"
              >
                <option value="semua">Semua Golongan</option>
                {GOLONGAN_LIST.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              <select
                value={filterKwarran}
                onChange={(e) => setFilterKwarran(e.target.value)}
                className="md:col-span-3 px-3 py-2 text-xs border border-stone-300 bg-white"
                aria-label="Filter Kwarran"
              >
                <option value="semua">Semua Kwarran</option>
                {KWARRAN_BOJONEGORO.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
              <div className="flex flex-wrap items-center gap-3">
                {isAdmin && batches.length > 0 && (
                  <select
                    value={filterBatch}
                    onChange={(e) => setFilterBatch(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-stone-300 bg-white"
                    aria-label="Filter batch seleksi"
                  >
                    <option value="semua">Semua Batch</option>
                    {[...batches]
                      .sort((a, b) => b.tahun - a.tahun || b.batchNumber - a.batchNumber)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.batchCode} — {b.namaBatch}
                        </option>
                      ))}
                  </select>
                )}
                <select
                  value={filterVerifikasi}
                  onChange={(e) => setFilterVerifikasi(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-stone-300 bg-white"
                  aria-label="Filter status verifikasi"
                >
                  <option value="semua">Semua Status Verifikasi</option>
                  <option value="terverifikasi">Terverifikasi</option>
                  <option value="perlu_verifikasi">Perlu Verifikasi</option>
                  {isAdmin && <option value="duplikat_digabung">Digabung (Duplikat)</option>}
                </select>
                {isAdmin && (
                  <label className="inline-flex items-center gap-1.5 text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showMerged}
                      onChange={(e) => setShowMerged(e.target.checked)}
                    />
                    Tampilkan profil duplikat yang sudah digabung
                  </label>
                )}
              </div>

              <div className="text-stone-500 tabular-nums">
                Menampilkan <strong className="text-stone-900">{filteredMasters.length}</strong> profil induk
              </div>
            </div>
          </div>

          {/* Master Profiles Table */}
          <div className="bg-white border border-stone-200 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[820px]">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                  <th className="py-3 px-4">ID Induk Permanen</th>
                  <th className="py-3 px-4">Nama Lengkap & NTA</th>
                  <th className="py-3 px-4">Kwarran / Pangkalan Asal</th>
                  <th className="py-3 px-4">Verifikasi</th>
                  <th className="py-3 px-4 text-right">Partisipasi</th>
                  <th className="py-3 px-4">Riwayat Periode</th>
                  <th className="py-3 px-4">Status Terakhir</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {filteredMasters.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 px-4 text-center text-stone-500">
                      Tidak ada profil induk yang sesuai dengan filter atau cakupan akses Anda.
                    </td>
                  </tr>
                ) : (
                  filteredMasters.map((m) => {
                    const hist = participationsByMaster.get(m.id) || [];
                    const latest = hist[0];
                    const yearsSummary = [...hist]
                      .sort((a, b) => a.tahunSeleksi - b.tahunSeleksi)
                      .map((h) => `${h.tahunSeleksi} ${h.golongan}`)
                      .join(' · ');

                    return (
                      <tr
                        key={m.id}
                        onClick={() => openMasterDetail(m)}
                        className={`hover:bg-stone-50 cursor-pointer transition-colors ${
                          m.verificationStatus === 'duplikat_digabung' ? 'opacity-65 bg-stone-50/60' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-[11px] font-semibold text-stone-900 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <Lock className="w-3 h-3 text-stone-400" />
                            {m.idInduk}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-stone-900">{m.namaLengkap}</div>
                          <div className="text-[11px] font-mono text-stone-500 mt-0.5">
                            {m.ntaKta} · {m.gender}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-stone-800">{m.namaPangkalanAsal}</div>
                          <div className="text-[11px] text-stone-500">
                            Kwarran {m.kwarranAsal} · {m.gudepAsalNomor}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-medium">
                          <span
                            className={
                              m.verificationStatus === 'terverifikasi'
                                ? 'text-emerald-800'
                                : m.verificationStatus === 'perlu_verifikasi'
                                  ? 'text-amber-800'
                                  : 'text-stone-500 line-through'
                            }
                          >
                            {getVerificationStatusLabel(m.verificationStatus)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-stone-900">
                          {hist.length}x
                        </td>
                        <td className="py-3 px-4 text-[11px] text-stone-600 max-w-[230px]">
                          {yearsSummary || 'Belum ada partisipasi'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {latest ? (
                            <div>
                              <div className={`font-semibold ${statusTone(latest.status)}`}>
                                {getParticipantStatusLabel(latest.status)}
                              </div>
                              <div className="text-[11px] font-mono text-stone-500">
                                {latest.noRegistrasi}
                              </div>
                            </div>
                          ) : (
                            <span className="text-stone-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openMasterDetail(m);
                            }}
                            className="text-xs font-semibold text-[#231A16] underline hover:text-amber-800 cursor-pointer"
                          >
                            Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Statistik Lintas Periode */}
      {subTab === 'statistik' && (
        <div className="space-y-6">
          <div className="bg-amber-50/70 border border-amber-200 p-4 text-xs text-amber-950 leading-relaxed">
            <strong>Prinsip Perhitungan Terpisah:</strong> Angka <em>Individu Unik</em> menghitung
            jumlah profil induk permanen (<span className="font-mono">garudaMaster</span>) yang
            terlibat, sedangkan <em>Total Partisipasi</em> menghitung seluruh dokumen keikutsertaan (
            <span className="font-mono">garudaParticipation</span>). Peserta yang lulus Siaga di
            2022 lalu mengikuti Penggalang di 2026 dihitung sebagai <strong>1 individu unik</strong>{' '}
            dan <strong>2 partisipasi</strong>.
          </div>

          {/* Per-Year Statistics Table */}
          <div className="bg-white border border-stone-200 overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-900">
                Statistik per Tahun / Periode Seleksi
              </h2>
              <span className="text-[11px] text-stone-500">
                Data setiap periode berdiri sendiri & tidak saling menimpa
              </span>
            </div>
            <table className="w-full text-left border-collapse text-xs min-w-[760px]">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                  <th className="py-3 px-4">Tahun</th>
                  <th className="py-3 px-4 text-right">Individu Unik</th>
                  <th className="py-3 px-4 text-right">Partisipasi</th>
                  <th className="py-3 px-4 text-right">Siaga</th>
                  <th className="py-3 px-4 text-right">Penggalang</th>
                  <th className="py-3 px-4 text-right">Penegak</th>
                  <th className="py-3 px-4 text-right">Pandega</th>
                  <th className="py-3 px-4 text-right">Lolos Admin</th>
                  <th className="py-3 px-4 text-right">Lulus</th>
                  <th className="py-3 px-4 text-right">Dilantik</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 tabular-nums font-mono">
                {periodStats.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-stone-500 font-sans">
                      Belum ada catatan partisipasi.
                    </td>
                  </tr>
                ) : (
                  periodStats.map((row) => (
                    <tr key={row.year} className="hover:bg-stone-50">
                      <td className="py-3 px-4 font-sans font-bold text-stone-900">
                        Periode {row.year}
                        {row.year < 2026 && (
                          <span className="ml-2 text-[10px] font-normal text-stone-500">
                            (Arsip)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-stone-900">
                        {row.uniqueMasterIds.size}
                      </td>
                      <td className="py-3 px-4 text-right text-stone-700">
                        {row.totalParticipations}
                      </td>
                      <td className="py-3 px-4 text-right text-stone-600">{row.byGolongan.Siaga}</td>
                      <td className="py-3 px-4 text-right text-stone-600">
                        {row.byGolongan.Penggalang}
                      </td>
                      <td className="py-3 px-4 text-right text-stone-600">{row.byGolongan.Penegak}</td>
                      <td className="py-3 px-4 text-right text-stone-600">{row.byGolongan.Pandega}</td>
                      <td className="py-3 px-4 text-right text-sky-800">{row.lolosAdmin}</td>
                      <td className="py-3 px-4 text-right text-emerald-700">{row.lulus}</td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-900">
                        {row.dilantik}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Per-Kwarran Summary */}
          <div className="bg-white border border-stone-200 overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-stone-200">
              <h2 className="text-sm font-bold text-stone-900">
                Rekap Individu Unik vs Total Partisipasi per Kwarran
              </h2>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                  <th className="py-3 px-4">Kwartir Ranting</th>
                  <th className="py-3 px-4 text-right">Individu Unik</th>
                  <th className="py-3 px-4 text-right">Total Partisipasi</th>
                  <th className="py-3 px-4 text-right">Dilantik</th>
                  <th className="py-3 px-4 w-48">Proporsi Partisipasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {kwarranStats.map((k) => {
                  const pct =
                    participations.length > 0
                      ? Math.round((k.totalParticipations / participations.length) * 100)
                      : 0;
                  return (
                    <tr key={k.kwarran} className="hover:bg-stone-50">
                      <td className="py-3 px-4 font-semibold text-stone-900">{k.kwarran}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {k.uniqueMasterIds.size}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {k.totalParticipations}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-800">
                        {k.dilantik}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-stone-200">
                            <div
                              className="h-full bg-[#231A16]"
                              style={{ width: `${Math.max(pct, 3)}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-mono tabular-nums text-stone-600 w-9 text-right">
                            {pct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Deteksi Data Ganda (Admin Kwarcab / Super Admin) */}
      {subTab === 'duplikat' && isAdmin && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-stone-200 p-4">
            <div className="text-xs text-stone-600 max-w-2xl">
              Sistem mendeteksi potensi data ganda berdasarkan kesamaan nomor KTA Ayo Pramuka,
              tanggal lahir, kemiripan nama, serta asal Kwarran/Gudep.{' '}
              <strong>Keputusan penggabungan wajib diverifikasi manual oleh Admin Kwarcab.</strong>
            </div>
            <button
              type="button"
              onClick={() => onRescanDuplicates()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Pindai Ulang Duplikat
            </button>
          </div>

          {pendingDuplicateReports.length === 0 ? (
            <div className="bg-white border border-stone-200 p-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
              <div className="text-sm font-bold text-stone-900">
                Tidak ada antrean dugaan duplikat
              </div>
              <p className="text-xs text-stone-500">
                Seluruh pasangan profil yang terdeteksi telah diverifikasi secara manual.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingDuplicateReports.map((report) => {
                const primary = mastersById.get(report.primaryMasterId);
                const candidate = mastersById.get(report.candidateMasterId);
                if (!primary || !candidate) return null;
                const primaryHist = participationsByMaster.get(primary.id) || [];
                const candidateHist = participationsByMaster.get(candidate.id) || [];

                return (
                  <div key={report.id} className="bg-white border border-amber-300">
                    <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                        <AlertTriangle className="w-4 h-4 text-amber-700" />
                        Indikasi Data Ganda · Skor Kemiripan{' '}
                        <span className="font-mono tabular-nums">{report.matchScore}%</span>
                      </div>
                      <span className="text-[11px] font-mono text-amber-900">
                        ID Laporan: {report.id}
                      </span>
                    </div>

                    <div className="p-5 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        {/* Primary */}
                        <div className="border border-stone-200 p-4 space-y-1.5 bg-stone-50/50">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                            Profil Induk Utama (Dipertahankan)
                          </div>
                          <div className="font-mono font-bold text-stone-900">{primary.idInduk}</div>
                          <div className="text-sm font-bold text-stone-950">{primary.namaLengkap}</div>
                          <div className="text-stone-600 font-mono">
                            KTA: {primary.ntaKta} · Lahir: {primary.tanggalLahir}
                          </div>
                          <div className="text-stone-600">
                            {primary.namaPangkalanAsal} ({primary.gudepAsalNomor}) · Kwarran{' '}
                            {primary.kwarranAsal}
                          </div>
                          <div className="text-[11px] font-medium text-stone-700 pt-1">
                            Riwayat tersambung: {primaryHist.length} partisipasi (
                            {primaryHist.map((h) => `${h.tahunSeleksi} ${h.golongan}`).join(', ') || '-'})
                          </div>
                        </div>

                        {/* Candidate */}
                        <div className="border border-amber-200 p-4 space-y-1.5 bg-amber-50/30">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                            Kandidat Duplikat
                          </div>
                          <div className="font-mono font-bold text-stone-900">
                            {candidate.idInduk}
                          </div>
                          <div className="text-sm font-bold text-stone-950">
                            {candidate.namaLengkap}
                          </div>
                          <div className="text-stone-600 font-mono">
                            KTA: {candidate.ntaKta} · Lahir: {candidate.tanggalLahir}
                          </div>
                          <div className="text-stone-600">
                            {candidate.namaPangkalanAsal} ({candidate.gudepAsalNomor}) · Kwarran{' '}
                            {candidate.kwarranAsal}
                          </div>
                          <div className="text-[11px] font-medium text-stone-700 pt-1">
                            Riwayat yang akan dipindahkan: {candidateHist.length} partisipasi (
                            {candidateHist.map((h) => `${h.tahunSeleksi} ${h.golongan}`).join(', ') || '-'})
                          </div>
                        </div>
                      </div>

                      <div className="text-xs text-stone-700">
                        <div className="font-semibold mb-1">Alasan deteksi:</div>
                        <ul className="list-disc pl-5 space-y-0.5 text-stone-600">
                          {report.matchReasons.map((reason, idx) => (
                            <li key={idx}>{reason}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-3 border-t border-stone-200 flex flex-col lg:flex-row lg:items-center gap-3">
                        <input
                          type="text"
                          value={dupNotes[report.id] || ''}
                          onChange={(e) =>
                            setDupNotes((prev) => ({ ...prev, [report.id]: e.target.value }))
                          }
                          placeholder="Catatan verifikasi manual (opsional, mis. sudah dikonfirmasi pembina gudep)"
                          className="flex-1 px-3 py-2 text-xs border border-stone-300 bg-white"
                        />
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onMergeDuplicate(report.id, dupNotes[report.id] || '')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer whitespace-nowrap"
                          >
                            <GitMerge className="w-3.5 h-3.5" />
                            Gabung & Simpan Riwayat
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onResolveDuplicate(
                                report.id,
                                'individu_berbeda',
                                dupNotes[report.id] || ''
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Individu Berbeda
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onResolveDuplicate(report.id, 'diabaikan', dupNotes[report.id] || '')
                            }
                            className="px-3 py-2 text-xs font-medium text-stone-500 hover:text-stone-900 cursor-pointer whitespace-nowrap"
                          >
                            Abaikan
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Resolved Duplicate History */}
          {resolvedDuplicateReports.length > 0 && (
            <div className="bg-white border border-stone-200 overflow-x-auto">
              <div className="px-5 py-3 border-b border-stone-200 text-xs font-bold text-stone-900">
                Riwayat Keputusan Verifikasi Duplikat
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-semibold text-stone-600 uppercase">
                    <th className="py-2.5 px-4">Profil Utama</th>
                    <th className="py-2.5 px-4">Kandidat</th>
                    <th className="py-2.5 px-4">Keputusan</th>
                    <th className="py-2.5 px-4">Diverifikasi Oleh</th>
                    <th className="py-2.5 px-4">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {resolvedDuplicateReports.map((r) => {
                    const p = mastersById.get(r.primaryMasterId);
                    const c = mastersById.get(r.candidateMasterId);
                    return (
                      <tr key={r.id}>
                        <td className="py-2.5 px-4 font-medium">
                          {p?.namaLengkap || r.primaryMasterId}
                          <div className="text-[11px] font-mono text-stone-500">{p?.idInduk}</div>
                        </td>
                        <td className="py-2.5 px-4">
                          {c?.namaLengkap || r.candidateMasterId}
                          <div className="text-[11px] font-mono text-stone-500">{c?.idInduk}</div>
                        </td>
                        <td className="py-2.5 px-4 font-semibold">
                          {r.status === 'digabung'
                            ? 'Digabung ke Profil Utama'
                            : r.status === 'individu_berbeda'
                              ? 'Individu Berbeda'
                              : 'Diabaikan'}
                        </td>
                        <td className="py-2.5 px-4 text-stone-600">
                          {r.resolvedByName || '-'}
                        </td>
                        <td className="py-2.5 px-4 text-stone-600">
                          {r.resolutionNote || '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Audit Log & Cloud Firestore Sync */}
      {subTab === 'audit' && isAdmin && (
        <div className="space-y-6">
          {/* Cloud Firestore Sync Card */}
          <div className="bg-white border border-stone-200 p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
                  <Cloud className="w-4 h-4 text-stone-700" />
                  Sinkronisasi Cloud Firestore
                </div>
                <p className="text-xs text-stone-600 max-w-2xl leading-relaxed">
                  Database Induk ini tersambung ke Google Cloud Firestore secara{' '}
                  <strong>realtime</strong> dengan aturan keamanan terproteksi (
                  <span className="font-mono">firestore.rules</span>). Perubahan data antar akun
                  di tab peramban tersinkron otomatis, dan masuk dengan akun Google admin
                  mengaktifkan sinkronisasi langsung lintas perangkat untuk{' '}
                  <span className="font-mono">selectionBatches</span>,{' '}
                  <span className="font-mono">garudaMaster</span>,{' '}
                  <span className="font-mono">garudaParticipation</span>,{' '}
                  <span className="font-mono">duplicateReports</span>, dan{' '}
                  <span className="font-mono">auditLogs</span>.
                </p>
              </div>
              <div className="text-xs text-stone-600 md:text-right shrink-0">
                {fbUser ? (
                  <div className="space-y-0.5">
                    <div className="font-semibold text-emerald-800">Sinkronisasi Realtime Aktif</div>
                    <div className="font-mono text-[11px]">{fbUser.email}</div>
                  </div>
                ) : (
                  <div className="font-medium text-stone-500">Realtime Antar Tab (Lokal)</div>
                )}
              </div>
            </div>

            {syncMessage && (
              <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                {syncMessage}
              </div>
            )}
            {syncError && (
              <div className="px-4 py-2.5 bg-red-50 border border-red-200 text-xs text-red-900">
                {syncError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {!fbUser ? (
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={handleGoogleSignIn}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:opacity-50 cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  {syncBusy ? 'Menghubungkan...' : 'Masuk dengan Google (Firestore)'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={syncBusy}
                    onClick={handleSyncFirestore}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                    {syncBusy ? 'Menyinkronkan...' : 'Sinkronkan ke Cloud Firestore'}
                  </button>
                  <button
                    type="button"
                    disabled={syncBusy}
                    onClick={handleCheckRemoteCount}
                    className="px-3.5 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
                  >
                    Cek Jumlah Dokumen
                  </button>
                  <button
                    type="button"
                    disabled={syncBusy}
                    onClick={handleFirebaseSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Putus Google Auth
                  </button>
                </>
              )}
            </div>

            {remoteCounts && (
              <div className="pt-3 border-t border-stone-200 grid grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-stone-500">garudaMaster (Cloud):</span>{' '}
                  <strong className="font-mono tabular-nums">{remoteCounts.masters}</strong>
                </div>
                <div>
                  <span className="text-stone-500">garudaParticipation (Cloud):</span>{' '}
                  <strong className="font-mono tabular-nums">{remoteCounts.participations}</strong>
                </div>
                <div>
                  <span className="text-stone-500">auditLogs (Cloud):</span>{' '}
                  <strong className="font-mono tabular-nums">{remoteCounts.auditLogs}</strong>
                </div>
              </div>
            )}
          </div>

          {/* Immutable Audit Log Table */}
          <div className="bg-white border border-stone-200 overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                <History className="w-4 h-4 text-stone-600" />
                Log Audit Permanen (Append-Only)
              </h2>
              <span className="text-[11px] font-mono text-stone-500 tabular-nums">
                {auditLogs.length} catatan
              </span>
            </div>
            <table className="w-full text-left border-collapse text-xs min-w-[760px]">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-semibold text-stone-600 uppercase">
                  <th className="py-2.5 px-4">Waktu</th>
                  <th className="py-2.5 px-4">Aksi</th>
                  <th className="py-2.5 px-4">Entitas</th>
                  <th className="py-2.5 px-4">Pelaku</th>
                  <th className="py-2.5 px-4">Ringkasan Perubahan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-stone-50">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-stone-500 whitespace-nowrap">
                      {log.timestamp.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] font-semibold text-stone-900 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-stone-600 whitespace-nowrap">
                      {log.entityType}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-medium text-stone-900">{log.actorName}</div>
                      <div className="text-[10px] text-stone-500">{log.actorRole}</div>
                    </td>
                    <td className="py-2.5 px-4 text-stone-700 leading-relaxed">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail Profil Induk Drawer */}
      {selectedMaster && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="bg-white w-full max-w-2xl h-full overflow-y-auto border-l border-stone-200 flex flex-col">
            <div className="px-6 py-4 border-b border-stone-200 sticky top-0 bg-white z-10 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-mono font-semibold text-amber-800">
                  <Lock className="w-3 h-3" />
                  <span>{selectedMaster.idInduk}</span>
                  <span className="text-stone-400">·</span>
                  <span>{getVerificationStatusLabel(selectedMaster.verificationStatus)}</span>
                </div>
                <h2 className="text-lg font-bold text-stone-950 mt-0.5">
                  {selectedMaster.namaLengkap}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMasterId(null)}
                className="p-1.5 text-stone-500 hover:text-stone-950 cursor-pointer"
                aria-label="Tutup detail profil"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 flex-1">
              {selectedMaster.verificationStatus === 'duplikat_digabung' && (
                <div className="p-4 bg-stone-100 border border-stone-300 text-xs text-stone-800">
                  Profil ini telah ditandai sebagai <strong>Duplikat Digabung</strong>. Seluruh
                  riwayat partisipasinya telah dipindahkan ke profil induk utama:{' '}
                  <span className="font-mono font-semibold">
                    {selectedMaster.mergedIntoMasterId
                      ? mastersById.get(selectedMaster.mergedIntoMasterId)?.idInduk ||
                        selectedMaster.mergedIntoMasterId
                      : '-'}
                  </span>
                  .
                </div>
              )}

              {/* Biodata Induk */}
              <div className="border border-stone-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    Profil Induk Permanen (garudaMaster)
                  </h3>
                  {isAdmin && selectedMaster.verificationStatus !== 'duplikat_digabung' && (
                    <div className="flex items-center gap-2">
                      {selectedMaster.verificationStatus !== 'terverifikasi' && (
                        <button
                          type="button"
                          onClick={() => onVerifyMaster(selectedMaster.id)}
                          className="text-xs font-semibold text-emerald-800 underline cursor-pointer"
                        >
                          Verifikasi Profil
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingMaster((v) => !v)}
                        className="text-xs font-semibold text-stone-700 underline cursor-pointer"
                      >
                        {editingMaster ? 'Batal Edit' : 'Edit Biodata'}
                      </button>
                    </div>
                  )}
                </div>

                {!editingMaster ? (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="text-stone-500">ID Induk Permanen (Tidak Berubah)</dt>
                      <dd className="font-mono font-bold text-stone-900 mt-0.5">
                        {selectedMaster.idInduk}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">NTA / KTA Ayo Pramuka</dt>
                      <dd className="font-mono text-stone-900 mt-0.5">{selectedMaster.ntaKta}</dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Tempat, Tanggal Lahir</dt>
                      <dd className="text-stone-900 mt-0.5">
                        {selectedMaster.tempatLahir}, {selectedMaster.tanggalLahir}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Satuan</dt>
                      <dd className="text-stone-900 mt-0.5">{selectedMaster.gender}</dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Kwarran Asal</dt>
                      <dd className="text-stone-900 mt-0.5">{selectedMaster.kwarranAsal}</dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Pangkalan / Gudep Asal</dt>
                      <dd className="text-stone-900 mt-0.5">
                        {selectedMaster.namaPangkalanAsal} ({selectedMaster.gudepAsalNomor})
                      </dd>
                    </div>
                    {selectedMaster.verifiedByName && (
                      <div className="sm:col-span-2 pt-2 border-t border-stone-100 text-[11px] text-stone-500">
                        Diverifikasi oleh <strong>{selectedMaster.verifiedByName}</strong> pada{' '}
                        {selectedMaster.verifiedAt}
                      </div>
                    )}
                  </dl>
                ) : (
                  <form onSubmit={handleSaveMasterEdit} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="sm:col-span-2 space-y-1">
                      <span className="text-stone-600 font-medium">Nama Lengkap</span>
                      <input
                        type="text"
                        value={editDraft.namaLengkap}
                        onChange={(e) => setEditDraft({ ...editDraft, namaLengkap: e.target.value })}
                        className="w-full px-3 py-1.5 border border-stone-300"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-stone-600 font-medium">NTA / KTA</span>
                      <input
                        type="text"
                        value={editDraft.ntaKta}
                        onChange={(e) => setEditDraft({ ...editDraft, ntaKta: e.target.value })}
                        className="w-full px-3 py-1.5 border border-stone-300 font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-stone-600 font-medium">Tanggal Lahir</span>
                      <input
                        type="date"
                        value={editDraft.tanggalLahir}
                        onChange={(e) => setEditDraft({ ...editDraft, tanggalLahir: e.target.value })}
                        className="w-full px-3 py-1.5 border border-stone-300 font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-stone-600 font-medium">Kwarran Asal</span>
                      <select
                        value={editDraft.kwarranAsal}
                        onChange={(e) => setEditDraft({ ...editDraft, kwarranAsal: e.target.value })}
                        className="w-full px-3 py-1.5 border border-stone-300 bg-white"
                      >
                        {KWARRAN_BOJONEGORO.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-stone-600 font-medium">No. Gudep Asal</span>
                      <input
                        type="text"
                        value={editDraft.gudepAsalNomor}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, gudepAsalNomor: e.target.value })
                        }
                        className="w-full px-3 py-1.5 border border-stone-300 font-mono"
                      />
                    </label>
                    <label className="sm:col-span-2 space-y-1">
                      <span className="text-stone-600 font-medium">Pangkalan Asal</span>
                      <input
                        type="text"
                        value={editDraft.namaPangkalanAsal}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, namaPangkalanAsal: e.target.value })
                        }
                        className="w-full px-3 py-1.5 border border-stone-300"
                      />
                    </label>
                    <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingMaster(false)}
                        className="px-3 py-1.5 border border-stone-300 text-stone-700 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 bg-[#231A16] text-white font-medium cursor-pointer"
                      >
                        Simpan Perubahan
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Merged Duplicate Note */}
              {mergedOriginRecords.length > 0 && (
                <div className="border border-stone-200 bg-stone-50 p-3 text-xs text-stone-700">
                  <strong>Riwayat Penggabungan:</strong> Profil ini menyerap data duplikat dari{' '}
                  {mergedOriginRecords
                    .map((r) => `${r.namaLengkap} (${r.idInduk})`)
                    .join(', ')}
                  .
                </div>
              )}

              {/* Chronological Participation History */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                      Riwayat Partisipasi Kronologis ({selectedMasterHistory.length} Periode)
                    </h3>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Setiap periode memiliki nomor registrasi, nilai, keputusan, dan status
                      pelantikan terpisah.
                    </p>
                  </div>
                  {isAdmin && selectedMaster.verificationStatus !== 'duplikat_digabung' && (
                    <button
                      type="button"
                      onClick={() => {
                        setEnrollPreselectedMasterId(selectedMaster.id);
                        setEnrollOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Daftarkan ke Periode Baru
                    </button>
                  )}
                </div>

                {selectedMasterHistory.length === 0 ? (
                  <div className="border border-stone-200 p-6 text-center text-xs text-stone-500">
                    Belum ada riwayat keikutsertaan tercatat untuk profil ini.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedMasterHistory.map((h) => (
                      <div key={h.id} className="border border-stone-200 bg-white">
                        <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-stone-950">{h.periodeLabel}</span>
                            {h.batchCode && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 bg-white border border-stone-300 text-stone-700">
                                {h.batchCode}
                              </span>
                            )}
                            <span className="text-stone-300">·</span>
                            <span className="font-semibold text-stone-800">{h.golongan}</span>
                            {h.isArchivedPeriod && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
                                <Archive className="w-3 h-3" />
                                Arsip
                              </span>
                            )}
                          </div>
                          <span className={`text-xs font-bold ${statusTone(h.status)}`}>
                            {getParticipantStatusLabel(h.status)}
                          </span>
                        </div>

                        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div>
                            <div className="text-stone-500">No. Registrasi Periode</div>
                            <div className="font-mono font-semibold text-stone-900">
                              {h.noRegistrasi}
                            </div>
                          </div>
                          <div>
                            <div className="text-stone-500">Tanggal Daftar</div>
                            <div className="font-mono text-stone-800">{h.tanggalDaftar}</div>
                          </div>
                          <div className="sm:col-span-2">
                            <div className="text-stone-500">Pangkalan / Gudep / Kwarran</div>
                            <div className="text-stone-900">
                              {h.namaPangkalan} ({h.gudepNomor}) · Kwarran {h.kwarran}
                            </div>
                          </div>
                          {typeof h.interviewAverage === 'number' && (
                            <div>
                              <div className="text-stone-500">Rata-rata Wawancara</div>
                              <div className="font-mono tabular-nums font-bold text-stone-900">
                                {h.interviewAverage}
                              </div>
                            </div>
                          )}
                          {h.nomorSk && (
                            <div>
                              <div className="text-stone-500">Nomor SK</div>
                              <div className="font-mono text-stone-800">{h.nomorSk}</div>
                            </div>
                          )}
                          {h.nomorSertifikat && (
                            <div>
                              <div className="text-stone-500">Nomor E-Sertifikat</div>
                              <div className="font-mono text-stone-800">{h.nomorSertifikat}</div>
                            </div>
                          )}
                          {h.tanggalPelantikan && (
                            <div>
                              <div className="text-stone-500">Tanggal Pelantikan</div>
                              <div className="font-mono text-stone-800">
                                {h.tanggalPelantikan}
                                {h.nomorIdPelantikan ? ` (${h.nomorIdPelantikan})` : ''}
                              </div>
                            </div>
                          )}
                          {h.gelarKaryaJudul && (
                            <div className="sm:col-span-2">
                              <div className="text-stone-500">Judul Gelar / Hasta Karya</div>
                              <div className="text-stone-800">{h.gelarKaryaJudul}</div>
                            </div>
                          )}
                          {h.adminSummaryNote && (
                            <div className="sm:col-span-2 text-[11px] text-stone-600 pt-1 border-t border-stone-100">
                              <strong>Catatan Admin:</strong> {h.adminSummaryNote}
                            </div>
                          )}
                          {h.interviewSummaryNote && (
                            <div className="sm:col-span-2 text-[11px] text-stone-600">
                              <strong>Catatan Wawancara:</strong> {h.interviewSummaryNote}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Partisipasi Periode Baru */}
      {enrollOpen && isAdmin && (
        <EnrollParticipationModal
          masters={activeMasters}
          participations={participations}
          preselectedMasterId={enrollPreselectedMasterId}
          onClose={() => setEnrollOpen(false)}
          onSubmit={(payload) => {
            onEnrollParticipation(payload);
            setEnrollOpen(false);
          }}
        />
      )}
    </div>
  );
}

interface EnrollModalProps {
  masters: GarudaMaster[];
  participations: GarudaParticipation[];
  preselectedMasterId?: string;
  onClose: () => void;
  onSubmit: MasterDatabaseViewProps['onEnrollParticipation'];
}

function EnrollParticipationModal({
  masters,
  participations,
  preselectedMasterId,
  onClose,
  onSubmit,
}: EnrollModalProps) {
  const [mode, setMode] = useState<'existing' | 'new'>(preselectedMasterId ? 'existing' : 'existing');
  const [selectedMasterId, setSelectedMasterId] = useState<string>(
    preselectedMasterId || masters[0]?.id || ''
  );

  // New master fields
  const [namaLengkap, setNamaLengkap] = useState('');
  const [gender, setGender] = useState<Gender>('Putra');
  const [tempatLahir, setTempatLahir] = useState('Bojonegoro');
  const [tanggalLahir, setTanggalLahir] = useState('2012-01-10');
  const [ntaKta, setNtaKta] = useState('');

  // Participation fields
  const [tahunSeleksi, setTahunSeleksi] = useState<number>(2027);
  const [golongan, setGolongan] = useState<Golongan>('Penegak');
  const [kwarran, setKwarran] = useState('Bojonegoro');
  const [gudepNomor, setGudepNomor] = useState('');
  const [namaPangkalan, setNamaPangkalan] = useState('');
  const [namaPembina, setNamaPembina] = useState('');
  const [tanggalDaftar, setTanggalDaftar] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<ParticipantStatus>('terdaftar');
  const [interviewAverage, setInterviewAverage] = useState('');
  const [nomorSk, setNomorSk] = useState('');
  const [nomorSertifikat, setNomorSertifikat] = useState('');
  const [tanggalPelantikan, setTanggalPelantikan] = useState('');
  const [error, setError] = useState('');

  const selectedMaster = masters.find((m) => m.id === selectedMasterId);

  const nextNoReg = useMemo(() => {
    const seq = getNextRegSeqForGolongan(
      participations,
      golongan,
      tahunSeleksi
    );
    return buildYearGolonganRegNo(tahunSeleksi, golongan, seq);
  }, [participations, golongan, tahunSeleksi]);

  const duplicateHint = useMemo(() => {
    if (mode !== 'new' || (!namaLengkap.trim() && !ntaKta.trim())) return null;
    return findMatchingMasterForRegistration(
      {
        namaLengkap,
        tanggalLahir,
        gender,
        ntaKta,
        kwarranAsal: kwarran,
        gudepAsalNomor: gudepNomor,
      },
      masters
    );
  }, [mode, namaLengkap, tanggalLahir, gender, ntaKta, kwarran, gudepNomor, masters]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'existing' && !selectedMaster) {
      setError('Pilih profil induk permanen terlebih dahulu.');
      return;
    }
    if (mode === 'new' && (!namaLengkap.trim() || !ntaKta.trim())) {
      setError('Nama lengkap dan nomor KTA wajib diisi untuk membuat profil induk baru.');
      return;
    }
    const finalKwarran = kwarran || selectedMaster?.kwarranAsal || 'Bojonegoro';
    const finalGudep = gudepNomor.trim() || selectedMaster?.gudepAsalNomor || '-';
    const finalPangkalan = namaPangkalan.trim() || selectedMaster?.namaPangkalanAsal || '-';

    onSubmit({
      mode,
      existingMasterId: mode === 'existing' ? selectedMaster?.id : undefined,
      newMaster:
        mode === 'new'
          ? {
              namaLengkap: namaLengkap.trim(),
              gender,
              tempatLahir: tempatLahir.trim() || 'Bojonegoro',
              tanggalLahir,
              ntaKta: ntaKta.trim(),
              kwarranAsal: finalKwarran,
              gudepAsalNomor: finalGudep,
              namaPangkalanAsal: finalPangkalan,
            }
          : undefined,
      tahunSeleksi,
      noRegistrasi: nextNoReg,
      golongan,
      kwarran: finalKwarran,
      gudepNomor: finalGudep,
      namaPangkalan: finalPangkalan,
      namaPembina: namaPembina.trim() || '-',
      tanggalDaftar,
      status,
      interviewAverage: interviewAverage ? Number(interviewAverage) : undefined,
      nomorSk: nomorSk.trim() || undefined,
      nomorSertifikat: nomorSertifikat.trim() || undefined,
      tanggalPelantikan: tanggalPelantikan || undefined,
      isArchivedPeriod: tahunSeleksi < 2026,
    });
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-stone-200 w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-stone-900">
              Tambah Partisipasi Periode Seleksi
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Data periode sebelumnya tetap utuh. No. Registrasi otomatis:{' '}
              <span className="font-mono font-semibold text-stone-800">{nextNoReg}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-500 hover:text-stone-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          {error && (
            <div className="px-4 py-2.5 bg-red-50 border border-red-200 text-red-900">{error}</div>
          )}

          {/* Mode Selector */}
          <div className="grid grid-cols-2 border border-stone-300">
            <button
              type="button"
              onClick={() => setMode('existing')}
              className={`py-2.5 font-semibold cursor-pointer ${
                mode === 'existing' ? 'bg-[#231A16] text-white' : 'bg-white text-stone-700'
              }`}
            >
              Gunakan Profil Induk Ada
            </button>
            <button
              type="button"
              onClick={() => setMode('new')}
              className={`py-2.5 font-semibold cursor-pointer ${
                mode === 'new' ? 'bg-[#231A16] text-white' : 'bg-white text-stone-700'
              }`}
            >
              Buat Profil Induk Baru
            </button>
          </div>

          {mode === 'existing' ? (
            <label className="block space-y-1">
              <span className="font-semibold text-stone-700">
                Pilih Profil Induk Permanen (Mencegah Duplikasi) *
              </span>
              <select
                value={selectedMasterId}
                onChange={(e) => {
                  setSelectedMasterId(e.target.value);
                  const found = masters.find((m) => m.id === e.target.value);
                  if (found) {
                    setKwarran(found.kwarranAsal);
                    setGudepNomor(found.gudepAsalNomor);
                    setNamaPangkalan(found.namaPangkalanAsal);
                  }
                }}
                className="w-full px-3 py-2 border border-stone-300 bg-white"
              >
                {masters.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.idInduk} — {m.namaLengkap} ({m.kwarranAsal})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="space-y-3 border border-stone-200 p-4 bg-stone-50/50">
              {duplicateHint && (
                <div className="p-3 bg-amber-50 border border-amber-300 text-amber-950 space-y-1.5">
                  <div className="font-bold">
                    Terdeteksi profil serupa: {duplicateHint.master.namaLengkap} (
                    <span className="font-mono">{duplicateHint.master.idInduk}</span>) ·{' '}
                    {duplicateHint.score}%
                  </div>
                  <div className="text-[11px]">{duplicateHint.reasons.join(' · ')}</div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('existing');
                      setSelectedMasterId(duplicateHint.master.id);
                    }}
                    className="text-[11px] font-bold underline cursor-pointer"
                  >
                    Tautkan ke profil induk ini agar tidak duplikat
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="sm:col-span-2 space-y-1">
                  <span className="font-semibold text-stone-700">Nama Lengkap *</span>
                  <input
                    type="text"
                    value={namaLengkap}
                    onChange={(e) => setNamaLengkap(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 bg-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">NTA / KTA Ayo Pramuka *</span>
                  <input
                    type="text"
                    value={ntaKta}
                    onChange={(e) => setNtaKta(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 bg-white font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Satuan</span>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender)}
                    className="w-full px-3 py-2 border border-stone-300 bg-white"
                  >
                    <option value="Putra">Putra</option>
                    <option value="Putri">Putri</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Tempat Lahir</span>
                  <input
                    type="text"
                    value={tempatLahir}
                    onChange={(e) => setTempatLahir(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 bg-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700">Tanggal Lahir</span>
                  <input
                    type="date"
                    value={tanggalLahir}
                    onChange={(e) => setTanggalLahir(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 bg-white font-mono"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Participation Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-stone-200">
            <label className="space-y-1">
              <span className="font-semibold text-stone-700">Tahun Seleksi *</span>
              <input
                type="number"
                min={2015}
                max={2040}
                value={tahunSeleksi}
                onChange={(e) => setTahunSeleksi(Number(e.target.value) || 2026)}
                className="w-full px-3 py-2 border border-stone-300 bg-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-stone-700">Golongan pada Periode Ini *</span>
              <select
                value={golongan}
                onChange={(e) => setGolongan(e.target.value as Golongan)}
                className="w-full px-3 py-2 border border-stone-300 bg-white"
              >
                {GOLONGAN_LIST.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-stone-700">Kwarran</span>
              <select
                value={kwarran}
                onChange={(e) => setKwarran(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 bg-white"
              >
                {KWARRAN_BOJONEGORO.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-stone-700">Nomor Gudep</span>
              <input
                type="text"
                value={gudepNomor}
                onChange={(e) => setGudepNomor(e.target.value)}
                placeholder={selectedMaster?.gudepAsalNomor || 'Contoh: 01.045 / 01.046'}
                className="w-full px-3 py-2 border border-stone-300 bg-white font-mono"
              />
            </label>
            <label className="sm:col-span-2 space-y-1">
              <span className="font-semibold text-stone-700">Pangkalan / Sekolah</span>
              <input
                type="text"
                value={namaPangkalan}
                onChange={(e) => setNamaPangkalan(e.target.value)}
                placeholder={selectedMaster?.namaPangkalanAsal || 'Nama sekolah / kampus'}
                className="w-full px-3 py-2 border border-stone-300 bg-white"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-stone-700">Status Periode Ini</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ParticipantStatus)}
                className="w-full px-3 py-2 border border-stone-300 bg-white"
              >
                {ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {getParticipantStatusLabel(st)}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-stone-700">Tanggal Daftar</span>
              <input
                type="date"
                value={tanggalDaftar}
                onChange={(e) => setTanggalDaftar(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 bg-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-stone-700">Nilai Wawancara (Opsional)</span>
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={interviewAverage}
                onChange={(e) => setInterviewAverage(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 bg-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-stone-700">Tanggal Pelantikan (Opsional)</span>
              <input
                type="date"
                value={tanggalPelantikan}
                onChange={(e) => setTanggalPelantikan(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 bg-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-stone-700">Nomor SK (Opsional)</span>
              <input
                type="text"
                value={nomorSk}
                onChange={(e) => setNomorSk(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 bg-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-stone-700">Nomor E-Sertifikat (Opsional)</span>
              <input
                type="text"
                value={nomorSertifikat}
                onChange={(e) => setNomorSertifikat(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 bg-white font-mono"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-stone-300 text-stone-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-[#231A16] text-white font-medium hover:bg-[#3B2E28] cursor-pointer"
            >
              Simpan Partisipasi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
