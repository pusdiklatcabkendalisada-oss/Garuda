import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  Clock,
  Database,
  GitBranch,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Printer,
  QrCode,
  RotateCcw,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AccountsView } from './components/AccountsView';
import { AppSettingsView } from './components/AppSettingsView';
import { AssessmentDrawer } from './components/AssessmentDrawer';
import { BaValidasiModal } from './components/BaValidasiModal';
import { BatchDatabaseView } from './components/BatchDatabaseView';
import { DashboardView } from './components/DashboardView';
import { DocumentsView, type DocType } from './components/DocumentsView';
import {
  EditParticipantModal,
  type GudepBiodataPatch,
} from './components/EditParticipantModal';
import { KwarranRecapView } from './components/KwarranRecapView';
import { LoginView } from './components/LoginView';
import { MasterDatabaseView } from './components/MasterDatabaseView';
import { ParticipantReceiptModal } from './components/ParticipantReceiptModal';
import { ParticipantsView } from './components/ParticipantsView';
import { RegisterModal } from './components/RegisterModal';
import { ScenarioView } from './components/ScenarioView';
import { SopView } from './components/SopView';
import { TimelineView } from './components/TimelineView';
import { VerifyCertificateModal } from './components/VerifyCertificateModal';
import {
  INITIAL_SELECTION_BATCHES,
  makeDefaultYearBatches,
} from './data/batchSeed';
import {
  createMasterFromParticipant,
  detectPotentialDuplicates,
  filterMasterDatabaseForUser,
  generateNextIdInduk,
  INITIAL_AUDIT_LOGS,
  INITIAL_DUPLICATE_REPORTS,
  INITIAL_GARUDA_MASTERS,
  INITIAL_GARUDA_PARTICIPATIONS,
  normalizePersonName,
  participantToParticipation,
} from './data/masterDatabaseSeed';
import {
  canRoleScoreInterviewGolongan,
  DEFAULT_APP_SETTINGS,
  distributeAdminAssessorsRandomly,
  filterParticipantsForUser,
  ROLE_MAP,
  type AdminDistributionSummary,
} from './data/roleConfig';
import { INITIAL_ACCOUNTS } from './data/seedAccounts';
import { INITIAL_PARTICIPANTS } from './data/seedData';
import { INITIAL_SCHEDULE_STAGES, STATUS_META } from './data/sopData';
import type { ParsedInterviewRow } from './lib/interviewExcel';
import {
  auth,
  claimStaffInviteForCurrentUser,
  clearAllDataInFirestore,
  createGudepBaValidasiInFirestore,
  createStaffInviteInFirestore,
  deleteBatchFromFirestore,
  deleteDuplicateReportFromFirestore,
  deleteGudepBaValidasiInFirestore,
  deleteMasterFromFirestore,
  deleteParticipantFromFirestore,
  deleteParticipationFromFirestore,
  deleteStaffInviteFromFirestore,
  fetchStaffInviteForCurrentUser,
  fetchUserProfileFromFirestore,
  getFirebaseUserRoleInfo,
  getParticipantWriteDiagnostic,
  isBootstrappedAdminEmail,
  pushAppConfigToFirestore,
  pushAuditLogToFirestore,
  pushBatchToFirestore,
  pushDuplicateReportToFirestore,
  pushMasterToFirestore,
  pushParticipantAssessmentToFirestore,
  pushParticipantGudepBiodataPatch,
  pushParticipantRegAndSeatPatch,
  pushParticipantToFirestore,
  pushParticipationRegAndSeatPatch,
  pushParticipationStatusToFirestore,
  pushParticipationToFirestore,
  registerParticipantOrderedInFirestore,
  resendFirebaseVerificationEmail,
  signOutFirebase,
  subscribePublicAppSettings,
  subscribeToRealtimeFirestore,
  updateUserProfileInFirestore,
  upsertCertificateVerificationInFirestore,
  bulkSyncCertificateVerificationsInFirestore,
} from './lib/firebase';
import { isCertificateEligibleStatus } from './lib/certificateVerify';
import {
  promoteDraftCacheToParticipant,
  slotIdToFileDocId,
  uploadParticipantEvidenceFilesToFirestore,
} from './lib/evidenceStorage';
import {
  broadcastSliceUpdate,
  subscribeRealtimeSync,
  type SyncSliceKey,
} from './lib/realtimeSync';
import type {
  AccountStatus,
  AppSettings,
  AuditEntityType,
  AuditLogEntry,
  CustomInterviewTemplate,
  CustomInterviewTemplatesMap,
  DuplicateReport,
  GarudaMaster,
  GarudaParticipation,
  Gender,
  Golongan,
  GudepBaValidasiRecord,
  NavTab,
  Participant,
  ParticipantStatus,
  RegistrationLockState,
  ScheduleStage,
  SelectionBatch,
  StaffInvite,
  UploadedEvidenceFile,
  UserAccount,
  UserRole,
} from './types';

const STORAGE_KEY_PARTICIPANTS = 'sigaruda_bjn_participants_v4';
const STORAGE_KEY_STAGES = 'sigaruda_bjn_stages_v2';
const STORAGE_KEY_ACCOUNTS = 'sigaruda_bjn_accounts_v5';
const STORAGE_KEY_LOCK = 'sigaruda_bjn_reg_lock_v1';
const STORAGE_KEY_MASTERS = 'sigaruda_bjn_masters_v1';
const STORAGE_KEY_PARTICIPATIONS = 'sigaruda_bjn_participations_v1';
const STORAGE_KEY_DUPLICATES = 'sigaruda_bjn_duplicates_v1';
const STORAGE_KEY_AUDIT = 'sigaruda_bjn_audit_v1';
const STORAGE_KEY_BATCHES = 'sigaruda_bjn_batches_v1';
const STORAGE_KEY_INTERVIEW_TEMPLATES = 'sigaruda_bjn_interview_templates_v1';
const STORAGE_KEY_APP_SETTINGS = 'sigaruda_bjn_app_settings_v1';
const STORAGE_KEY_GUDEP_VALIDATIONS = 'sigaruda_bjn_gudep_validations_v1';
const STORAGE_KEY_CLEAR_REV = 'sigaruda_bjn_clear_rev_v1';
const STORAGE_KEY_LAST_ACTIVITY = 'sigaruda_bjn_last_activity_v1';
const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 menit tidak ada aktivitas
const IDLE_WARNING_MS = 60 * 1000; // Peringatan 60 detik sebelum sesi ditutup
const DEFAULT_LOCK: RegistrationLockState = {
  registrationClosed: false,
  dataFinalized: false,
};

type NavGroupId = 'seleksi' | 'data' | 'panduan' | 'sistem';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'beranda', label: 'Beranda', icon: LayoutDashboard },
  { id: 'skenario', label: 'Skenario', icon: GitBranch },
  { id: 'akun', label: 'Kelola Akun', icon: ShieldCheck },
  { id: 'batch', label: 'Batch Seleksi', icon: Layers },
  { id: 'jadwal', label: 'Tahapan', icon: CalendarDays },
  { id: 'sop', label: 'SOP', icon: BookOpen },
  { id: 'peserta', label: 'Data Peserta', icon: Users },
  { id: 'database', label: 'Database Induk', icon: Database },
  { id: 'rekap', label: 'Rekap & Nilai', icon: MapPin },
  { id: 'dokumen', label: 'Pusat Cetak', icon: Printer },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
];

const NAV_GROUPS: Array<{ id: NavGroupId; label: string; itemIds: NavTab[] }> = [
  { id: 'seleksi', label: 'Seleksi & Peserta', itemIds: ['peserta', 'rekap', 'dokumen'] },
  { id: 'data', label: 'Data & Arsip', itemIds: ['batch', 'database'] },
  { id: 'panduan', label: 'Panduan', itemIds: ['jadwal', 'sop', 'skenario'] },
  { id: 'sistem', label: 'Sistem', itemIds: ['akun', 'pengaturan'] },
];

export default function App() {
  const [accounts, setAccounts] = useState<UserAccount[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ACCOUNTS);
      if (!saved) return INITIAL_ACCOUNTS;
      const parsed = JSON.parse(saved) as UserAccount[];
      return parsed.filter((a) => String(a.role) !== 'pembina_gudep');
    } catch {
      return INITIAL_ACCOUNTS;
    }
  });

  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const currentUser = currentUserId
    ? accounts.find((a) => a.id === currentUserId) || null
    : null;
  const role: UserRole = currentUser ? currentUser.role : 'super_admin';

  const [activeTab, setActiveTab] = useState<NavTab>('beranda');
  const [activeKwarran, setActiveKwarran] = useState<string>('Sukosewu');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openNavGroups, setOpenNavGroups] = useState<Record<NavGroupId, boolean>>({
    seleksi: true,
    data: true,
    panduan: false,
    sistem: true,
  });
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [verifyInitialCode, setVerifyInitialCode] = useState('');

  useEffect(() => {
    const parentGroup = NAV_GROUPS.find((g) => g.itemIds.includes(activeTab));
    if (!parentGroup) return;
    setOpenNavGroups((prev) =>
      prev[parentGroup.id] ? prev : { ...prev, [parentGroup.id]: true }
    );
  }, [activeTab]);

  // Auto-open certificate verification modal if opened from a scanned QR URL (?verify=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('verify');
    if (code && code.trim()) {
      setVerifyInitialCode(code.trim());
      setVerifyModalOpen(true);
    }
  }, []);

  const [participants, setParticipants] = useState<Participant[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PARTICIPANTS);
      if (!saved) return INITIAL_PARTICIPANTS;
      const parsed = JSON.parse(saved) as Participant[];
      return parsed.map((p) => ({
        ...p,
        batchId: p.batchId || 'batch-2026-1',
        batchCode: p.batchCode || '2026-B1',
        batchNumber: p.batchNumber || 1,
      }));
    } catch {
      return INITIAL_PARTICIPANTS;
    }
  });

  const [stages, setStages] = useState<ScheduleStage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_STAGES);
      return saved ? (JSON.parse(saved) as ScheduleStage[]) : INITIAL_SCHEDULE_STAGES;
    } catch {
      return INITIAL_SCHEDULE_STAGES;
    }
  });

  const [registrationLock, setRegistrationLock] = useState<RegistrationLockState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LOCK);
      return saved ? (JSON.parse(saved) as RegistrationLockState) : DEFAULT_LOCK;
    } catch {
      return DEFAULT_LOCK;
    }
  });

  const [garudaMasters, setGarudaMasters] = useState<GarudaMaster[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_MASTERS);
      return saved ? (JSON.parse(saved) as GarudaMaster[]) : INITIAL_GARUDA_MASTERS;
    } catch {
      return INITIAL_GARUDA_MASTERS;
    }
  });

  const [garudaParticipations, setGarudaParticipations] = useState<GarudaParticipation[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PARTICIPATIONS);
      return saved
        ? (JSON.parse(saved) as GarudaParticipation[])
        : INITIAL_GARUDA_PARTICIPATIONS;
    } catch {
      return INITIAL_GARUDA_PARTICIPATIONS;
    }
  });

  const [duplicateReports, setDuplicateReports] = useState<DuplicateReport[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DUPLICATES);
      return saved ? (JSON.parse(saved) as DuplicateReport[]) : INITIAL_DUPLICATE_REPORTS;
    } catch {
      return INITIAL_DUPLICATE_REPORTS;
    }
  });

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_AUDIT);
      return saved ? (JSON.parse(saved) as AuditLogEntry[]) : INITIAL_AUDIT_LOGS;
    } catch {
      return INITIAL_AUDIT_LOGS;
    }
  });

  const [batches, setBatches] = useState<SelectionBatch[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_BATCHES);
      return saved ? (JSON.parse(saved) as SelectionBatch[]) : INITIAL_SELECTION_BATCHES;
    } catch {
      return INITIAL_SELECTION_BATCHES;
    }
  });

  const [interviewTemplates, setInterviewTemplates] = useState<CustomInterviewTemplatesMap>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_INTERVIEW_TEMPLATES);
      return saved ? (JSON.parse(saved) as CustomInterviewTemplatesMap) : {};
    } catch {
      return {};
    }
  });

  const [appSettings, setAppSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_APP_SETTINGS);
      if (!saved) return DEFAULT_APP_SETTINGS;
      const parsed = JSON.parse(saved) as Partial<AppSettings>;
      return { ...DEFAULT_APP_SETTINGS, ...parsed };
    } catch {
      return DEFAULT_APP_SETTINGS;
    }
  });

  const [gudepValidations, setGudepValidations] = useState<GudepBaValidasiRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_GUDEP_VALIDATIONS);
      return saved ? (JSON.parse(saved) as GudepBaValidasiRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [editingGudepParticipant, setEditingGudepParticipant] = useState<Participant | null>(null);
  const [baValidasiModalState, setBaValidasiModalState] = useState<{
    open: boolean;
    record: GudepBaValidasiRecord | null;
  }>({ open: false, record: null });
  const [receiptModalState, setReceiptModalState] = useState<{
    participant: Participant;
    justRegistered: boolean;
  } | null>(null);

  const [loginPageMode, setLoginPageMode] = useState<'login' | 'register_gudep'>('login');
  const [registerOpen, setRegisterOpen] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [drawerInitialTab, setDrawerInitialTab] = useState<
    'admin' | 'wawancara' | 'pelantikan' | undefined
  >(undefined);
  const [printTarget, setPrintTarget] = useState<{ id: string; docType: DocType } | null>(null);
  const [clearSampleModalOpen, setClearSampleModalOpen] = useState(false);
  const [databaseBatchFilter, setDatabaseBatchFilter] = useState<string>('semua');
  const [toast, setToast] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [idleCountdownSec, setIdleCountdownSec] = useState<number | null>(null);
  const [fbEmailUnverified, setFbEmailUnverified] = useState(false);
  const [fbAuthUid, setFbAuthUid] = useState<string | null>(null);
  const [fbAuthEmailVerified, setFbAuthEmailVerified] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);

  const activeBatch = batches.find((b) => b.status === 'aktif') || null;
  const pelantikanDate =
    activeBatch?.tanggalPelantikan ||
    stages.find((s) => s.number === 14)?.startDate ||
    '2026-04-18';

  // === Real-Time Sync Loop-Prevention Refs ===
  const lastJsonRef = useRef<Partial<Record<SyncSliceKey, string>>>({});
  const skipFirestorePushRef = useRef<Set<SyncSliceKey>>(new Set());
  const skipBroadcastRef = useRef<Set<SyncSliceKey>>(new Set());
  const prevDocsForFirestoreRef = useRef<{
    participants: Map<string, string>;
    batches: Map<string, string>;
    garudaMasters: Map<string, string>;
    garudaParticipations: Map<string, string>;
    duplicateReports: Map<string, string>;
    auditLogs: Set<string>;
  }>({
    participants: new Map(),
    batches: new Map(),
    garudaMasters: new Map(),
    garudaParticipations: new Map(),
    duplicateReports: new Map(),
    auditLogs: new Set(),
  });
  const pendingCreateIdsRef = useRef<{
    participants: Set<string>;
    masters: Set<string>;
    participations: Set<string>;
  }>({
    participants: new Set(),
    masters: new Set(),
    participations: new Set(),
  });
  const inFlightUpdateIdsRef = useRef<{
    participants: Set<string>;
    participations: Set<string>;
  }>({
    participants: new Set(),
    participations: new Set(),
  });
  const lastRemoteDocsRef = useRef<{
    participants: Map<string, string>;
    garudaParticipations: Map<string, string>;
  }>({
    participants: new Map(),
    garudaParticipations: new Map(),
  });
  const lastRemoteConfigJsonRef = useRef<{
    stages: string;
    registrationLock: string;
    interviewTemplates: string;
  }>({
    stages: '',
    registrationLock: '',
    interviewTemplates: '',
  });
  const garudaParticipationsRef = useRef<GarudaParticipation[]>(garudaParticipations);
  garudaParticipationsRef.current = garudaParticipations;
  const participantsRef = useRef<Participant[]>(participants);
  participantsRef.current = participants;
  const hasRemoteNonEmptyRef = useRef<{
    participants: boolean;
    batches: boolean;
    garudaMasters: boolean;
    garudaParticipations: boolean;
    duplicateReports: boolean;
  }>({
    participants: false,
    batches: false,
    garudaMasters: false,
    garudaParticipations: false,
    duplicateReports: false,
  });
  const lastAppliedClearRevRef = useRef<number>((() => {
    try {
      return Number(localStorage.getItem(STORAGE_KEY_CLEAR_REV) || 0) || 0;
    } catch {
      return 0;
    }
  })());
  const isMountedRef = useRef(false);
  const lastRemoteToastAtRef = useRef(0);
  const activeBatchIdRef = useRef<string | null>(activeBatch?.id ?? null);
  activeBatchIdRef.current = activeBatch?.id ?? null;

  function notifyRemoteUpdate(message: string) {
    const now = Date.now();
    if (now - lastRemoteToastAtRef.current < 2200) return;
    lastRemoteToastAtRef.current = now;
    setToast(message);
  }

  function applyRemoteClearLocally(nextRev: number, clearedByName?: string) {
    lastAppliedClearRevRef.current = nextRev;
    try {
      localStorage.setItem(STORAGE_KEY_CLEAR_REV, String(nextRev));
    } catch {
      // ignore storage errors
    }
    hasRemoteNonEmptyRef.current = {
      participants: true,
      batches: true,
      garudaMasters: true,
      garudaParticipations: true,
      duplicateReports: true,
    };
    prevDocsForFirestoreRef.current = {
      participants: new Map(),
      batches: new Map(),
      garudaMasters: new Map(),
      garudaParticipations: new Map(),
      duplicateReports: new Map(),
      auditLogs: new Set(),
    };
    skipFirestorePushRef.current.add('participants');
    skipFirestorePushRef.current.add('batches');
    skipFirestorePushRef.current.add('garudaMasters');
    skipFirestorePushRef.current.add('garudaParticipations');
    skipFirestorePushRef.current.add('duplicateReports');
    setParticipants([]);
    setBatches([]);
    setGarudaMasters([]);
    setGarudaParticipations([]);
    setDuplicateReports([]);
    setRegistrationLock(DEFAULT_LOCK);
    setSelectedParticipant(null);
    notifyRemoteUpdate(
      `Data telah dikosongkan secara realtime${clearedByName ? ` oleh ${clearedByName}` : ''}.`
    );
  }

  // Subscribe to cross-tab / cross-account BroadcastChannel & storage events
  useEffect(() => {
    const unsubscribe = subscribeRealtimeSync((envelope) => {
      const { slice, payload } = envelope;
      const serialized = JSON.stringify(payload);
      if (lastJsonRef.current[slice] === serialized) return;
      lastJsonRef.current[slice] = serialized;
      skipBroadcastRef.current.add(slice);
      skipFirestorePushRef.current.add(slice);

      switch (slice) {
        case 'accounts': {
          const next = (payload as UserAccount[]).filter(
            (a) => String(a.role) !== 'pembina_gudep'
          );
          setAccounts(next);
          notifyRemoteUpdate('Data akun diperbarui secara realtime.');
          break;
        }
        case 'participants': {
          const next = payload as Participant[];
          setParticipants(next);
          setSelectedParticipant((prev) =>
            prev ? next.find((p) => p.id === prev.id) || null : null
          );
          notifyRemoteUpdate('Data peserta diperbarui secara realtime.');
          break;
        }
        case 'batches': {
          const next = payload as SelectionBatch[];
          const nextActiveId = next.find((b) => b.status === 'aktif')?.id ?? null;
          if (nextActiveId !== activeBatchIdRef.current) {
            setSelectedParticipant(null);
            notifyRemoteUpdate('Batch aktif diperbarui secara realtime.');
          } else {
            notifyRemoteUpdate('Data database batch diperbarui secara realtime.');
          }
          setBatches(next);
          break;
        }
        case 'stages':
          setStages(payload as ScheduleStage[]);
          notifyRemoteUpdate('Jadwal tahapan diperbarui secara realtime.');
          break;
        case 'registrationLock':
          setRegistrationLock(payload as RegistrationLockState);
          notifyRemoteUpdate('Status pendaftaran diperbarui secara realtime.');
          break;
        case 'garudaMasters':
          setGarudaMasters(payload as GarudaMaster[]);
          notifyRemoteUpdate('Database Induk diperbarui secara realtime.');
          break;
        case 'garudaParticipations':
          setGarudaParticipations(payload as GarudaParticipation[]);
          notifyRemoteUpdate('Riwayat partisipasi diperbarui secara realtime.');
          break;
        case 'duplicateReports':
          setDuplicateReports(payload as DuplicateReport[]);
          break;
        case 'auditLogs':
          setAuditLogs(payload as AuditLogEntry[]);
          break;
        case 'interviewTemplates':
          setInterviewTemplates(payload as CustomInterviewTemplatesMap);
          notifyRemoteUpdate('Template form wawancara Excel diperbarui secara realtime.');
          break;
        case 'appSettings':
          setAppSettings({ ...DEFAULT_APP_SETTINGS, ...(payload as Partial<AppSettings>) });
          notifyRemoteUpdate('Pengaturan identitas & logo aplikasi diperbarui.');
          break;
        case 'gudepValidations':
          setGudepValidations(payload as GudepBaValidasiRecord[]);
          notifyRemoteUpdate('Status BA Validasi Gudep diperbarui secara realtime.');
          break;
      }
    });
    return () => unsubscribe();
  }, []);

  // 0) Realtime public branding listener (works on Login screen & all accounts/devices)
  useEffect(() => {
    const unsubPublicSettings = subscribePublicAppSettings((remote, hasPendingWrites, fromCache) => {
      if (hasPendingWrites || fromCache) return;
      setAppSettings((prev) => {
        const merged: AppSettings = { ...DEFAULT_APP_SETTINGS, ...remote };
        if (JSON.stringify(prev) === JSON.stringify(merged)) return prev;
        if (auth.currentUser) {
          notifyRemoteUpdate('Pengaturan aplikasi disinkronkan dari Cloud Firestore.');
        }
        return merged;
      });
    });
    return () => unsubPublicSettings();
  }, []);

  // 1) Track Firebase Auth state & restore profile / claim staff Gmail invites
  useEffect(() => {
    let cancelled = false;
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) {
        setFbAuthUid(null);
        setFbAuthEmailVerified(false);
        setFbEmailUnverified(false);
        return;
      }
      setFbAuthUid(fbUser.uid);
      setFbAuthEmailVerified(Boolean(fbUser.emailVerified));
      setFbEmailUnverified(!fbUser.emailVerified && isBootstrappedAdminEmail(fbUser.email));

      // Auto-restore persisted Firebase Auth session (Google Sign-In)
      void (async () => {
        try {
          let profile = await fetchUserProfileFromFirestore(fbUser.uid);
          if (!profile && isBootstrappedAdminEmail(fbUser.email)) {
            profile = {
              id: fbUser.uid,
              nama: fbUser.displayName || 'Super Admin Kwarcab',
              username: (fbUser.email || 'admin').split('@')[0],
              email: fbUser.email || '',
              password: '',
              role: 'super_admin',
              status: 'disetujui',
              createdBy: 'super_admin',
              createdAt: new Date().toISOString().slice(0, 10),
            };
          } else if (!profile && fbUser.email && fbUser.emailVerified) {
            try {
              const invite = await fetchStaffInviteForCurrentUser(fbUser.email);
              if (invite) {
                profile = await claimStaffInviteForCurrentUser(invite, fbUser);
              }
            } catch (inviteErr) {
              console.warn('Staff invite auto-claim skipped:', inviteErr);
            }
          }
          if (profile && !cancelled) {
            const resolved = profile;
            setAccounts((prev) => {
              const exists = prev.some((a) => a.id === resolved.id);
              if (exists) {
                return prev.map((a) =>
                  a.id === resolved.id ? { ...a, ...resolved, email: resolved.email || a.email } : a
                );
              }
              return [resolved, ...prev];
            });
            setCurrentUserId((prev) => prev || resolved.id);
          }
        } catch (err) {
          console.warn('Firestore session restore skipped:', err);
        }
      })();
    });

    return () => {
      cancelled = true;
      unsubAuth();
    };
  }, []);

  // 2) Subscribe (and re-subscribe on role/status change) to Cloud Firestore real-time listeners
  const activeAuthRoleKey =
    currentUser && fbAuthUid && currentUser.id === fbAuthUid
      ? `${currentUser.role}:${currentUser.status}`
      : 'pending';

  useEffect(() => {
    if (!fbAuthUid || !auth.currentUser || auth.currentUser.uid !== fbAuthUid) {
      return;
    }

    const unsubFirestore = subscribeToRealtimeFirestore({
      onSyncStateSnapshot: (remoteState, hasPendingWrites, fromCache) => {
        if (hasPendingWrites || fromCache) return;
        if (remoteState.clearRevision > lastAppliedClearRevRef.current) {
          applyRemoteClearLocally(remoteState.clearRevision, remoteState.lastClearedByName);
        }
      },
      onParticipantsSnapshot: (remote, hasPendingWrites, fromCache) => {
        if (hasPendingWrites || fromCache) return;
        const allowEmpty =
          hasRemoteNonEmptyRef.current.participants || lastAppliedClearRevRef.current > 0;
        if (remote.length === 0 && !allowEmpty) return;
        if (remote.length > 0) hasRemoteNonEmptyRef.current.participants = true;

        lastRemoteDocsRef.current.participants = new Map(
          remote.map((p) => [p.id, JSON.stringify(p)])
        );
        const pendingIds = pendingCreateIdsRef.current.participants;
        const updatingIds = inFlightUpdateIdsRef.current.participants;
        setParticipants((prev) => {
          const prevById = new Map(prev.map((p) => [p.id, p]));
          const remoteIds = new Set(remote.map((p) => p.id));
          const inFlightCreates = prev.filter((p) => pendingIds.has(p.id) && !remoteIds.has(p.id));
          const mergedRemote = remote.map((r) =>
            updatingIds.has(r.id) ? prevById.get(r.id) || r : r
          );
          const merged = inFlightCreates.length > 0 ? [...inFlightCreates, ...mergedRemote] : mergedRemote;

          const prevJson = JSON.stringify(prev);
          const nextJson = JSON.stringify(merged);
          if (nextJson === prevJson) return prev;

          setSelectedParticipant((prevSel) =>
            prevSel ? merged.find((p) => p.id === prevSel.id) || null : null
          );
          notifyRemoteUpdate(
            merged.length < prev.length
              ? 'Penghapusan data peserta disinkronkan secara realtime.'
              : 'Data peserta disinkronkan dari Cloud Firestore.'
          );
          return merged;
        });
      },
        onUsersSnapshot: (remote, hasPendingWrites, fromCache) => {
          if (hasPendingWrites || fromCache || remote.length === 0) return;
          setAccounts((prev) => {
            const prevById = new Map(prev.map((a) => [a.id, a]));
            const merged = remote.map((r) => {
              const existing = prevById.get(r.id);
              return existing
                ? {
                    ...existing,
                    ...r,
                    email: r.email || existing.email,
                    noHp: r.noHp || existing.noHp,
                  }
                : r;
            });
            // If non-staff only receives own doc, keep existing list entries intact
            let nextList = merged;
            if (remote.length === 1 && prev.length > 1) {
              const single = merged[0];
              nextList = prev.some((a) => a.id === single.id)
                ? prev.map((a) => (a.id === single.id ? single : a))
                : [single, ...prev];
            }
            if (JSON.stringify(nextList) === JSON.stringify(prev)) return prev;
            return nextList;
          });
        },
        onStaffInvitesSnapshot: (remote, hasPendingWrites, fromCache) => {
          if (hasPendingWrites || fromCache) return;
          setStaffInvites(remote);
        },
        onStagesSnapshot: (remote, hasPendingWrites, fromCache) => {
          if (hasPendingWrites || fromCache) return;
          const nextJson = JSON.stringify(remote);
          lastRemoteConfigJsonRef.current.stages = nextJson;
          setStages((prev) => {
            if (JSON.stringify(prev) === nextJson) return prev;
            notifyRemoteUpdate('Jadwal tahapan disinkronkan dari Cloud Firestore.');
            return remote;
          });
        },
        onRegistrationLockSnapshot: (remote, hasPendingWrites, fromCache) => {
          if (hasPendingWrites || fromCache) return;
          const nextJson = JSON.stringify(remote);
          lastRemoteConfigJsonRef.current.registrationLock = nextJson;
          setRegistrationLock((prev) => {
            if (JSON.stringify(prev) === nextJson) return prev;
            notifyRemoteUpdate('Status pendaftaran & masa validasi disinkronkan dari Cloud Firestore.');
            return remote;
          });
        },
        onInterviewTemplatesSnapshot: (remote, hasPendingWrites, fromCache) => {
          if (hasPendingWrites || fromCache) return;
          const nextJson = JSON.stringify(remote);
          lastRemoteConfigJsonRef.current.interviewTemplates = nextJson;
          setInterviewTemplates((prev) => {
            if (JSON.stringify(prev) === nextJson) return prev;
            notifyRemoteUpdate('Template form wawancara Excel disinkronkan dari Cloud Firestore.');
            return remote;
          });
        },
        onGudepValidationsSnapshot: (remote, hasPendingWrites, fromCache) => {
          if (hasPendingWrites || fromCache) return;
          setGudepValidations((prev) => {
            if (JSON.stringify(prev) === JSON.stringify(remote)) return prev;
            return remote;
          });
        },
        onBatchesSnapshot: (remote, hasPendingWrites, fromCache) => {
          if (hasPendingWrites || fromCache) return;
          const allowEmpty =
            hasRemoteNonEmptyRef.current.batches || lastAppliedClearRevRef.current > 0;
          if (remote.length === 0 && !allowEmpty) return;
          if (remote.length > 0) hasRemoteNonEmptyRef.current.batches = true;

          const nextSorted = [...remote].sort(
            (a, b) => b.tahun - a.tahun || a.batchNumber - b.batchNumber
          );
          const nextJson = JSON.stringify(nextSorted);
          prevDocsForFirestoreRef.current.batches = new Map(
            nextSorted.map((b) => [b.id, JSON.stringify(b)])
          );
          const nextActiveId = nextSorted.find((b) => b.status === 'aktif')?.id ?? null;
          if (nextActiveId !== activeBatchIdRef.current) {
            setSelectedParticipant(null);
          }
          setBatches((prev) => {
            if (JSON.stringify(prev) === nextJson) return prev;
            notifyRemoteUpdate(
              nextSorted.length < prev.length
                ? 'Penghapusan database batch disinkronkan secara realtime.'
                : 'Data database batch disinkronkan dari Cloud Firestore.'
            );
            return nextSorted;
          });
        },
        onMastersSnapshot: (remote, hasPendingWrites, fromCache) => {
          if (hasPendingWrites || fromCache) return;
          const allowEmpty =
            hasRemoteNonEmptyRef.current.garudaMasters || lastAppliedClearRevRef.current > 0;
          if (remote.length === 0 && !allowEmpty) return;
          if (remote.length > 0) hasRemoteNonEmptyRef.current.garudaMasters = true;

          const pendingMasterIds = pendingCreateIdsRef.current.masters;
          const remoteMasterMap = new Map(remote.map((m) => [m.id, JSON.stringify(m)]));
          prevDocsForFirestoreRef.current.garudaMasters = remoteMasterMap;
          setGarudaMasters((prev) => {
            const remoteIds = new Set(remote.map((m) => m.id));
            const inFlight = prev.filter((m) => pendingMasterIds.has(m.id) && !remoteIds.has(m.id));
            const merged = inFlight.length > 0 ? [...inFlight, ...remote] : remote;
            const prevJson = JSON.stringify(prev);
            const nextJson = JSON.stringify(merged);
            if (nextJson === prevJson) return prev;
            notifyRemoteUpdate(
              merged.length < prev.length
                ? 'Penghapusan data Database Induk disinkronkan secara realtime.'
                : 'Database Induk disinkronkan dari Cloud Firestore.'
            );
            return merged;
          });
        },
        onParticipationsSnapshot: (remote, hasPendingWrites, fromCache) => {
          if (hasPendingWrites || fromCache) return;
          const allowEmpty =
            hasRemoteNonEmptyRef.current.garudaParticipations ||
            lastAppliedClearRevRef.current > 0;
          if (remote.length === 0 && !allowEmpty) return;
          if (remote.length > 0) hasRemoteNonEmptyRef.current.garudaParticipations = true;

          lastRemoteDocsRef.current.garudaParticipations = new Map(
            remote.map((p) => [p.id, JSON.stringify(p)])
          );
          const pendingGpIds = pendingCreateIdsRef.current.participations;
          const updatingGpIds = inFlightUpdateIdsRef.current.participations;
          const pendingPIds = pendingCreateIdsRef.current.participants;
          const updatingPIds = inFlightUpdateIdsRef.current.participants;
          setGarudaParticipations((prev) => {
            const prevById = new Map(prev.map((gp) => [gp.id, gp]));
            const remoteIds = new Set(remote.map((gp) => gp.id));
            const inFlightCreates = prev.filter(
              (gp) => pendingGpIds.has(gp.id) && !remoteIds.has(gp.id)
            );
            const mergedRemote = remote.map((r) =>
              updatingGpIds.has(r.id) ? prevById.get(r.id) || r : r
            );
            const merged =
              inFlightCreates.length > 0 ? [...inFlightCreates, ...mergedRemote] : mergedRemote;

            const prevJson = JSON.stringify(prev);
            const nextJson = JSON.stringify(merged);
            if (nextJson === prevJson) return prev;

            const remoteRegSet = new Set(merged.map((p) => p.noRegistrasi));
            const removedRegs = new Set(
              prev
                .filter((gp) => !pendingGpIds.has(gp.id) && !remoteRegSet.has(gp.noRegistrasi))
                .map((gp) => gp.noRegistrasi)
            );
            if (removedRegs.size > 0) {
              setParticipants((prevP) => {
                const filtered = prevP.filter(
                  (item) =>
                    pendingPIds.has(item.id) ||
                    updatingPIds.has(item.id) ||
                    !removedRegs.has(item.noRegistrasi)
                );
                return filtered.length === prevP.length ? prevP : filtered;
              });
              setSelectedParticipant((prevSel) =>
                prevSel &&
                !pendingPIds.has(prevSel.id) &&
                !updatingPIds.has(prevSel.id) &&
                removedRegs.has(prevSel.noRegistrasi)
                  ? null
                  : prevSel
              );
            }
            notifyRemoteUpdate(
              merged.length < prev.length
                ? 'Penghapusan riwayat partisipasi disinkronkan secara realtime.'
                : 'Riwayat partisipasi disinkronkan dari Cloud Firestore.'
            );
            return merged;
          });
        },
        onDuplicateReportsSnapshot: (remote, hasPendingWrites, fromCache) => {
          if (hasPendingWrites || fromCache) return;
          const allowEmpty =
            hasRemoteNonEmptyRef.current.duplicateReports || lastAppliedClearRevRef.current > 0;
          if (remote.length === 0 && !allowEmpty) return;
          if (remote.length > 0) hasRemoteNonEmptyRef.current.duplicateReports = true;

          prevDocsForFirestoreRef.current.duplicateReports = new Map(
            remote.map((r) => [r.id, JSON.stringify(r)])
          );
          const nextDupJson = JSON.stringify(remote);
          setDuplicateReports((prev) => {
            if (JSON.stringify(prev) === nextDupJson) return prev;
            return remote;
          });
        },
        onAuditLogsSnapshot: (remote, hasPendingWrites, fromCache) => {
          if (hasPendingWrites || fromCache) return;
          if (remote.length === 0) return;
          for (const item of remote) {
            prevDocsForFirestoreRef.current.auditLogs.add(item.id);
          }
          setAuditLogs((prev) => {
            const prevJson = JSON.stringify(prev);
            const map = new Map<string, AuditLogEntry>();
            for (const item of prev) map.set(item.id, item);
            for (const item of remote) {
              map.set(item.id, item);
            }
            const merged = Array.from(map.values())
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
              .slice(0, 300);
            if (JSON.stringify(merged) === prevJson) return prev;
            return merged;
          });
        },
        onError: (err) => {
          console.error('Firestore realtime listener error:', err);
          if (err.message.toLowerCase().includes('permission')) {
            setToast('Sinkronisasi realtime terkendala izin akun. Coba keluar lalu masuk kembali.');
          }
        },
      });

    return () => {
      unsubFirestore();
    };
  }, [fbAuthUid, fbAuthEmailVerified, activeAuthRoleKey]);

  function persistAndBroadcast<T>(storageKey: string, slice: SyncSliceKey, value: T) {
    const serialized = JSON.stringify(value);
    try {
      localStorage.setItem(storageKey, serialized);
    } catch {
      // ignore storage errors
    }
    if (!isMountedRef.current) {
      lastJsonRef.current[slice] = serialized;
      return;
    }
    const skipBc = skipBroadcastRef.current.delete(slice);
    if (!skipBc && lastJsonRef.current[slice] !== serialized) {
      broadcastSliceUpdate(slice, value);
    }
    lastJsonRef.current[slice] = serialized;
  }

  // Mark mounted & snapshot baseline refs after initial render
  useEffect(() => {
    lastJsonRef.current = {
      accounts: JSON.stringify(accounts),
      participants: JSON.stringify(participants),
      batches: JSON.stringify(batches),
      stages: JSON.stringify(stages),
      registrationLock: JSON.stringify(registrationLock),
      garudaMasters: JSON.stringify(garudaMasters),
      garudaParticipations: JSON.stringify(garudaParticipations),
      duplicateReports: JSON.stringify(duplicateReports),
      auditLogs: JSON.stringify(auditLogs),
      interviewTemplates: JSON.stringify(interviewTemplates),
      appSettings: JSON.stringify(appSettings),
    };
    prevDocsForFirestoreRef.current = {
      participants: new Map(participants.map((p) => [p.id, JSON.stringify(p)])),
      batches: new Map(batches.map((b) => [b.id, JSON.stringify(b)])),
      garudaMasters: new Map(garudaMasters.map((m) => [m.id, JSON.stringify(m)])),
      garudaParticipations: new Map(garudaParticipations.map((p) => [p.id, JSON.stringify(p)])),
      duplicateReports: new Map(duplicateReports.map((r) => [r.id, JSON.stringify(r)])),
      auditLogs: new Set(auditLogs.map((l) => l.id)),
    };
    isMountedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    persistAndBroadcast(STORAGE_KEY_ACCOUNTS, 'accounts', accounts);
  }, [accounts]);

  useEffect(() => {
    persistAndBroadcast(STORAGE_KEY_INTERVIEW_TEMPLATES, 'interviewTemplates', interviewTemplates);
    if (!isMountedRef.current) return;
    if (skipFirestorePushRef.current.delete('interviewTemplates')) return;
    const nextJson = JSON.stringify(interviewTemplates);
    if (nextJson === lastRemoteConfigJsonRef.current.interviewTemplates) return;
    if (!auth.currentUser) return;
    if (role !== 'super_admin' && role !== 'admin_kwarcab') return;
    lastRemoteConfigJsonRef.current.interviewTemplates = nextJson;
    void pushAppConfigToFirestore(
      'interviewTemplates',
      interviewTemplates as unknown as Record<string, unknown>
    ).catch((err) => {
      setToast(
        `Gagal menyinkronkan template Excel wawancara: ${
          err instanceof Error ? err.message : 'izin ditolak'
        }`
      );
    });
  }, [interviewTemplates]);

  useEffect(() => {
    persistAndBroadcast(STORAGE_KEY_GUDEP_VALIDATIONS, 'gudepValidations', gudepValidations);
  }, [gudepValidations]);

  useEffect(() => {
    persistAndBroadcast(STORAGE_KEY_APP_SETTINGS, 'appSettings', appSettings);
    document.title = `${appSettings.appName} — ${appSettings.organizationName}`;
  }, [appSettings]);

  useEffect(() => {
    persistAndBroadcast(STORAGE_KEY_PARTICIPANTS, 'participants', participants);
    if (!isMountedRef.current) return;
    const nextMap = new Map<string, string>(participants.map((p) => [p.id, JSON.stringify(p)]));
    if (skipFirestorePushRef.current.delete('participants')) {
      prevDocsForFirestoreRef.current.participants = nextMap;
      return;
    }
    if (!auth.currentUser) {
      prevDocsForFirestoreRef.current.participants = nextMap;
      return;
    }
    const prevMap = prevDocsForFirestoreRef.current.participants;
    const remoteMap = lastRemoteDocsRef.current.participants;
    const pendingIds = pendingCreateIdsRef.current.participants;
    const updatingIds = inFlightUpdateIdsRef.current.participants;
    for (const p of participants) {
      if (pendingIds.has(p.id) || updatingIds.has(p.id)) continue;
      const serialized = nextMap.get(p.id);
      if (prevMap.get(p.id) !== serialized && remoteMap.get(p.id) !== serialized) {
        const isNew = !prevMap.has(p.id) && !remoteMap.has(p.id);
        void pushParticipantToFirestore(p, isNew).catch((err) => {
          setToast(
            `Gagal menyinkronkan peserta ${p.namaLengkap}: ${
              err instanceof Error ? err.message : 'izin ditolak'
            }`
          );
        });
      }
    }
    for (const oldId of prevMap.keys()) {
      if (!nextMap.has(oldId)) {
        if (remoteMap.size === 0 || remoteMap.has(oldId)) {
          void deleteParticipantFromFirestore(oldId);
        }
      }
    }
    prevDocsForFirestoreRef.current.participants = nextMap;
  }, [participants]);

  useEffect(() => {
    persistAndBroadcast(STORAGE_KEY_STAGES, 'stages', stages);
    if (!isMountedRef.current) return;
    if (skipFirestorePushRef.current.delete('stages')) return;
    const nextJson = JSON.stringify(stages);
    if (nextJson === lastRemoteConfigJsonRef.current.stages) return;
    if (!auth.currentUser) return;
    if (role !== 'super_admin' && role !== 'admin_kwarcab') return;
    lastRemoteConfigJsonRef.current.stages = nextJson;
    void pushAppConfigToFirestore('stages', { items: stages }).catch((err) => {
      lastRemoteConfigJsonRef.current.stages = '';
      setToast(
        `Gagal menyinkronkan jadwal tahapan: ${err instanceof Error ? err.message : 'izin ditolak'}`
      );
    });
  }, [stages]);

  useEffect(() => {
    persistAndBroadcast(STORAGE_KEY_LOCK, 'registrationLock', registrationLock);
    if (!isMountedRef.current) return;
    if (skipFirestorePushRef.current.delete('registrationLock')) return;
    const nextJson = JSON.stringify(registrationLock);
    if (nextJson === lastRemoteConfigJsonRef.current.registrationLock) return;
    if (!auth.currentUser) return;
    if (role !== 'super_admin' && role !== 'admin_kwarcab') return;
    lastRemoteConfigJsonRef.current.registrationLock = nextJson;
    void pushAppConfigToFirestore(
      'registrationLock',
      registrationLock as unknown as Record<string, unknown>
    ).catch((err) => {
      lastRemoteConfigJsonRef.current.registrationLock = '';
      setToast(
        `Gagal menyinkronkan status pendaftaran: ${
          err instanceof Error ? err.message : 'izin ditolak'
        }`
      );
    });
  }, [registrationLock]);

  useEffect(() => {
    persistAndBroadcast(STORAGE_KEY_MASTERS, 'garudaMasters', garudaMasters);
    if (!isMountedRef.current) return;
    const nextMap = new Map<string, string>(garudaMasters.map((m) => [m.id, JSON.stringify(m)]));
    if (skipFirestorePushRef.current.delete('garudaMasters')) {
      prevDocsForFirestoreRef.current.garudaMasters = nextMap;
      return;
    }
    if (!auth.currentUser) return;
    const prevMap = prevDocsForFirestoreRef.current.garudaMasters;
    const pendingIds = pendingCreateIdsRef.current.masters;
    for (const m of garudaMasters) {
      if (pendingIds.has(m.id)) continue;
      if (prevMap.get(m.id) !== nextMap.get(m.id)) {
        const isNew = !prevMap.has(m.id);
        void pushMasterToFirestore(m, isNew).catch((err) => {
          console.error('Master sync error:', err);
        });
      }
    }
    for (const oldId of prevMap.keys()) {
      if (!nextMap.has(oldId)) void deleteMasterFromFirestore(oldId);
    }
    prevDocsForFirestoreRef.current.garudaMasters = nextMap;
  }, [garudaMasters]);

  useEffect(() => {
    persistAndBroadcast(STORAGE_KEY_PARTICIPATIONS, 'garudaParticipations', garudaParticipations);
    if (!isMountedRef.current) return;
    const nextMap = new Map<string, string>(
      garudaParticipations.map((p) => [p.id, JSON.stringify(p)])
    );
    if (skipFirestorePushRef.current.delete('garudaParticipations')) {
      prevDocsForFirestoreRef.current.garudaParticipations = nextMap;
      return;
    }
    if (!auth.currentUser) {
      prevDocsForFirestoreRef.current.garudaParticipations = nextMap;
      return;
    }
    const prevMap = prevDocsForFirestoreRef.current.garudaParticipations;
    const remoteMap = lastRemoteDocsRef.current.garudaParticipations;
    const pendingIds = pendingCreateIdsRef.current.participations;
    const updatingIds = inFlightUpdateIdsRef.current.participations;
    for (const p of garudaParticipations) {
      if (pendingIds.has(p.id) || updatingIds.has(p.id)) continue;
      const serialized = nextMap.get(p.id);
      if (prevMap.get(p.id) !== serialized && remoteMap.get(p.id) !== serialized) {
        const isNew = !prevMap.has(p.id) && !remoteMap.has(p.id);
        void pushParticipationToFirestore(p, isNew).catch((err) => {
          console.error('Participation sync error:', err);
        });
      }
    }
    for (const oldId of prevMap.keys()) {
      if (!nextMap.has(oldId)) {
        if (remoteMap.size === 0 || remoteMap.has(oldId)) {
          void deleteParticipationFromFirestore(oldId);
        }
      }
    }
    prevDocsForFirestoreRef.current.garudaParticipations = nextMap;
  }, [garudaParticipations]);

  useEffect(() => {
    persistAndBroadcast(STORAGE_KEY_DUPLICATES, 'duplicateReports', duplicateReports);
    if (!isMountedRef.current) return;
    const nextMap = new Map<string, string>(duplicateReports.map((r) => [r.id, JSON.stringify(r)]));
    if (skipFirestorePushRef.current.delete('duplicateReports')) {
      prevDocsForFirestoreRef.current.duplicateReports = nextMap;
      return;
    }
    if (!auth.currentUser) return;
    const prevMap = prevDocsForFirestoreRef.current.duplicateReports;
    for (const r of duplicateReports) {
      if (prevMap.get(r.id) !== nextMap.get(r.id)) {
        const isNew = !prevMap.has(r.id);
        void pushDuplicateReportToFirestore(r, isNew).catch((err) => {
          console.error('Duplicate report sync error:', err);
        });
      }
    }
    for (const oldId of prevMap.keys()) {
      if (!nextMap.has(oldId)) void deleteDuplicateReportFromFirestore(oldId);
    }
    prevDocsForFirestoreRef.current.duplicateReports = nextMap;
  }, [duplicateReports]);

  useEffect(() => {
    persistAndBroadcast(STORAGE_KEY_AUDIT, 'auditLogs', auditLogs);
    if (!isMountedRef.current) return;
    const nextSet = new Set<string>(auditLogs.map((l) => l.id));
    if (skipFirestorePushRef.current.delete('auditLogs')) {
      prevDocsForFirestoreRef.current.auditLogs = nextSet;
      return;
    }
    if (!auth.currentUser) return;
    const prevSet = prevDocsForFirestoreRef.current.auditLogs;
    for (const l of auditLogs) {
      if (!prevSet.has(l.id)) void pushAuditLogToFirestore(l);
    }
    prevDocsForFirestoreRef.current.auditLogs = nextSet;
  }, [auditLogs]);

  useEffect(() => {
    persistAndBroadcast(STORAGE_KEY_BATCHES, 'batches', batches);
    if (!isMountedRef.current) return;
    const nextMap = new Map<string, string>(batches.map((b) => [b.id, JSON.stringify(b)]));
    if (skipFirestorePushRef.current.delete('batches')) {
      prevDocsForFirestoreRef.current.batches = nextMap;
      return;
    }
    if (!auth.currentUser) return;
    const prevMap = prevDocsForFirestoreRef.current.batches;
    for (const b of batches) {
      if (prevMap.get(b.id) !== nextMap.get(b.id)) {
        const isNew = !prevMap.has(b.id);
        void pushBatchToFirestore(b, isNew).catch((err) => {
          setToast(
            `Gagal menyinkronkan batch ${b.namaBatch}: ${
              err instanceof Error ? err.message : 'izin ditolak'
            }`
          );
        });
      }
    }
    for (const oldId of prevMap.keys()) {
      if (!nextMap.has(oldId)) void deleteBatchFromFirestore(oldId);
    }
    prevDocsForFirestoreRef.current.batches = nextMap;
  }, [batches]);

  useEffect(() => {
    if (!toast) return;
    const isErrorOrWarning =
      /gagal|peringatan|ditolak|belum terhubung/i.test(toast);
    const t = window.setTimeout(() => setToast(null), isErrorOrWarning ? 7500 : 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const roleDef = ROLE_MAP[role];
  const visibleNav = NAV_ITEMS.filter((item) => roleDef.allowedTabs.includes(item.id));
  const pendingGudepCount = accounts.filter(
    (a) => a.role === 'gudep' && a.status === 'menunggu'
  ).length;
  const pendingDuplicateCount = duplicateReports.filter(
    (r) => r.status === 'menunggu_verifikasi'
  ).length;
  const isUnapprovedGudep =
    currentUser !== null && currentUser.role === 'gudep' && currentUser.status !== 'disetujui';
  const activeBatchId = activeBatch?.id ?? null;
  const activeBatchParticipants = activeBatchId
    ? participants.filter((p) => p.batchId === activeBatchId)
    : [];
  const isAdminRole = role === 'super_admin' || role === 'admin_kwarcab';
  const visibleBatches = isAdminRole ? batches : activeBatch ? [activeBatch] : [];
  const scopedParticipants = currentUser
    ? filterParticipantsForUser(participants, currentUser, activeBatchId)
    : [];
  const scopedMasterDb =
    currentUser && isAdminRole
      ? filterMasterDatabaseForUser(garudaMasters, garudaParticipations, currentUser, activeBatchId)
      : { masters: [], participations: [] };
  const effectiveKwarran = currentUser?.kwarran || activeKwarran;
  const batchSuffix = activeBatch ? ` · ${activeBatch.namaBatch}` : ' · Belum ada batch aktif';
  const scopeText = !currentUser
    ? ''
    : currentUser.role === 'gudep'
      ? `Gudep ${currentUser.namaPangkalan || ''}${currentUser.gudepNomor ? ` (${currentUser.gudepNomor})` : ''} · Kwarran ${effectiveKwarran}${batchSuffix}`
      : currentUser.role === 'kwarran'
        ? `Kwarran ${effectiveKwarran}${batchSuffix}`
        : currentUser.role === 'pelatih_pusdik'
          ? `Penugasan Penilai Admin (${scopedParticipants.length} peserta)${batchSuffix}`
          : 'Seluruh Kwartir Ranting Bojonegoro';
  const dashboardParticipants = activeBatchId
    ? scopedParticipants.filter((p) => p.batchId === activeBatchId)
    : [];
  const dashboardScopeText =
    currentUser && isAdminRole ? `${scopeText}${batchSuffix}` : scopeText;

  function performLogout(reason: 'manual' | 'idle') {
    setCurrentUserId(null);
    setStaffInvites([]);
    setSelectedParticipant(null);
    setDrawerInitialTab(undefined);
    setRegisterOpen(false);
    setMobileMenuOpen(false);
    setClearSampleModalOpen(false);
    setPrintTarget(null);
    setDatabaseBatchFilter('semua');
    setLoginPageMode('login');
    setFbEmailUnverified(false);
    setIdleCountdownSec(null);
    try {
      localStorage.removeItem(STORAGE_KEY_LAST_ACTIVITY);
    } catch {
      // ignore storage errors
    }
    void signOutFirebase();
    if (reason === 'idle') {
      const msg =
        'Sesi ditutup otomatis karena tidak ada aktivitas selama 15 menit. Silakan masuk kembali.';
      setSessionNotice(msg);
      setToast('Sesi ditutup otomatis karena tidak ada aktivitas.');
    } else {
      setSessionNotice(null);
      setToast('Anda telah keluar dari akun.');
    }
  }

  function handleLogout() {
    performLogout('manual');
  }

  const performLogoutRef = useRef(performLogout);
  performLogoutRef.current = performLogout;
  const lastActivityAtRef = useRef<number>(Date.now());
  const idleWarningActiveRef = useRef<boolean>(false);
  idleWarningActiveRef.current = idleCountdownSec !== null;

  function resetIdleActivity() {
    const now = Date.now();
    lastActivityAtRef.current = now;
    setIdleCountdownSec(null);
    try {
      localStorage.setItem(STORAGE_KEY_LAST_ACTIVITY, String(now));
    } catch {
      // ignore storage errors
    }
  }

  useEffect(() => {
    if (!currentUser) {
      setIdleCountdownSec(null);
      return;
    }

    const startNow = Date.now();
    lastActivityAtRef.current = startNow;
    try {
      localStorage.setItem(STORAGE_KEY_LAST_ACTIVITY, String(startNow));
    } catch {
      // ignore storage errors
    }

    let lastWriteAt = startNow;
    const markActivity = () => {
      // Do not dismiss the warning modal via accidental mouse bump; require explicit button click
      if (idleWarningActiveRef.current) return;
      const now = Date.now();
      let stored = 0;
      try {
        stored = Number(localStorage.getItem(STORAGE_KEY_LAST_ACTIVITY) || 0) || 0;
      } catch {
        stored = 0;
      }
      if (now - Math.max(lastActivityAtRef.current, stored) >= IDLE_TIMEOUT_MS) {
        performLogoutRef.current('idle');
        return;
      }
      lastActivityAtRef.current = now;
      if (now - lastWriteAt > 3000) {
        lastWriteAt = now;
        try {
          localStorage.setItem(STORAGE_KEY_LAST_ACTIVITY, String(now));
        } catch {
          // ignore storage errors
        }
      }
    };

    const readLatestActivity = () => {
      let stored = 0;
      try {
        stored = Number(localStorage.getItem(STORAGE_KEY_LAST_ACTIVITY) || 0) || 0;
      } catch {
        stored = 0;
      }
      return Math.max(lastActivityAtRef.current, stored);
    };

    const checkIdle = () => {
      const idleMs = Date.now() - readLatestActivity();
      if (idleMs >= IDLE_TIMEOUT_MS) {
        performLogoutRef.current('idle');
        return;
      }
      if (idleMs >= IDLE_TIMEOUT_MS - IDLE_WARNING_MS) {
        const remainingSec = Math.max(1, Math.ceil((IDLE_TIMEOUT_MS - idleMs) / 1000));
        setIdleCountdownSec(remainingSec);
      } else {
        setIdleCountdownSec((prev) => (prev !== null ? null : prev));
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY_LAST_ACTIVITY) return;
      if (!e.newValue) return;
      const otherTs = Number(e.newValue) || 0;
      if (otherTs > lastActivityAtRef.current) {
        lastActivityAtRef.current = otherTs;
        setIdleCountdownSec(null);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkIdle();
      }
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'mousemove',
      'keydown',
      'scroll',
      'touchstart',
      'click',
    ];
    for (const evt of events) {
      window.addEventListener(evt, markActivity, { passive: true });
    }
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const intervalId = window.setInterval(checkIdle, 1000);
    return () => {
      window.clearInterval(intervalId);
      for (const evt of events) {
        window.removeEventListener(evt, markActivity);
      }
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [currentUser?.id]);

  function handleLoginSuccess(account: UserAccount) {
    setAccounts((prev) => {
      const exists = prev.some((a) => a.id === account.id);
      if (exists) {
        return prev.map((a) =>
          a.id === account.id ? { ...a, ...account, email: account.email || a.email } : a
        );
      }
      return [account, ...prev];
    });
    setSessionNotice(null);
    setIdleCountdownSec(null);
    lastActivityAtRef.current = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY_LAST_ACTIVITY, String(lastActivityAtRef.current));
    } catch {
      // ignore storage errors
    }
    setCurrentUserId(account.id);
    setDatabaseBatchFilter('semua');
    if (account.kwarran) {
      setActiveKwarran(account.kwarran);
    }
    if (!ROLE_MAP[account.role].allowedTabs.includes(activeTab)) {
      setActiveTab('beranda');
    }
    setToast(
      account.role === 'gudep' && account.status !== 'disetujui'
        ? `Login berhasil. Akun Gudep Anda berstatus ${
            account.status === 'menunggu' ? 'Menunggu Persetujuan Admin Kwarcab' : 'Ditolak'
          }.`
        : `Selamat datang, ${account.nama}.`
    );
  }

  function handleRegisterGudep(account: UserAccount) {
    setAccounts((prev) => [account, ...prev.filter((a) => a.id !== account.id)]);
    setToast(
      `Akun Gudep ${account.namaPangkalan} berhasil dibuat. Simpan bukti pendaftaran Anda.`
    );
  }

  function handleCreateNonGudepAccount(account: UserAccount) {
    setAccounts((prev) => [account, ...prev]);
    setToast(
      `Data ${ROLE_MAP[account.role].name} atas nama ${account.nama} dicatat lokal. Untuk akses realtime lintas perangkat, minta pengguna masuk dengan Akun Google lalu tetapkan perannya di tabel.`
    );
  }

  async function handleCreateStaffInvite(input: {
    email: string;
    nama: string;
    role: StaffInvite['role'];
    kwarran?: string;
    golonganPenilai?: Golongan;
    noHp?: string;
  }) {
    const created = await createStaffInviteInFirestore({
      ...input,
      invitedByName: currentUser?.nama || 'Admin Kwarcab',
    });
    setStaffInvites((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
    setToast(
      `Email ${created.email} terdaftar sebagai ${ROLE_MAP[created.role].name}. Staf cukup klik Masuk dengan Akun Google.`
    );
  }

  async function handleDeleteStaffInvite(inviteId: string) {
    const target = staffInvites.find((item) => item.id === inviteId);
    await deleteStaffInviteFromFirestore(inviteId);
    setStaffInvites((prev) => prev.filter((item) => item.id !== inviteId));
    setToast(`Pendaftaran email ${target?.email || ''} telah dihapus.`);
  }

  function handleUpdateAccountRole(accountId: string, nextRole: UserRole) {
    const approvedBy = currentUser?.nama || 'Super Admin Kwarcab';
    const approvedAt = new Date().toISOString().slice(0, 10);
    const target = accounts.find((a) => a.id === accountId);
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === accountId
          ? {
              ...a,
              role: nextRole,
              status: 'disetujui',
              approvedBy,
              approvedAt,
              rejectionNote: undefined,
            }
          : a
      )
    );
    if (accountId.startsWith('acc-')) {
      setToast(
        `Peran akun contoh ${target?.nama || 'pengguna'} diperbarui ke ${ROLE_MAP[nextRole].name} (mode lokal; akun ini belum terdaftar di Firebase Auth).`
      );
      return;
    }
    if (!auth.currentUser) {
      setToast(
        `Peringatan: Peran ${target?.nama || 'pengguna'} hanya berubah lokal karena akun Google belum terhubung.`
      );
      return;
    }
    void updateUserProfileInFirestore(accountId, {
      role: nextRole,
      status: 'disetujui',
      approvedBy,
      approvedAt,
    })
      .then(() => {
        setToast(
          `Peran ${target?.nama || 'pengguna'} diperbarui ke ${ROLE_MAP[nextRole].name} dan tersinkron realtime.`
        );
      })
      .catch((err) => {
        const errCode =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (errCode === 'not-found') {
          setToast(
            `Peran ${target?.nama || 'pengguna'} diperbarui lokal (akun ini belum pernah masuk via Google/Firebase).`
          );
          return;
        }
        if (target) {
          setAccounts((prev) => prev.map((a) => (a.id === accountId ? target : a)));
        }
        setToast(
          `Gagal menyinkronkan peran ${target?.nama || 'pengguna'}: ${
            err instanceof Error ? err.message : 'izin ditolak'
          }`
        );
      });
  }

  function handleUpdateAccountStatus(
    accountId: string,
    status: AccountStatus,
    rejectionNote?: string
  ) {
    const approvedBy = currentUser?.nama || 'Admin Kwarcab';
    const approvedAt = new Date().toISOString().slice(0, 10);
    const target = accounts.find((a) => a.id === accountId);
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === accountId
          ? {
              ...a,
              status,
              approvedBy,
              approvedAt,
              rejectionNote: status === 'ditolak' ? rejectionNote : undefined,
            }
          : a
      )
    );
    if (accountId.startsWith('acc-')) {
      setToast(
        status === 'disetujui'
          ? `Akun contoh ${target?.namaPangkalan || target?.nama || ''} disetujui (mode lokal; belum terdaftar di Firebase Auth).`
          : `Akun contoh ${target?.namaPangkalan || target?.nama || ''} ditolak / dinonaktifkan (mode lokal).`
      );
      return;
    }
    if (!auth.currentUser) {
      setToast(
        `Peringatan: Status akun ${target?.namaPangkalan || target?.nama || ''} hanya berubah lokal karena akun Google belum terhubung.`
      );
      return;
    }
    void updateUserProfileInFirestore(accountId, {
      status,
      approvedBy,
      approvedAt,
      ...(status === 'ditolak' && rejectionNote ? { rejectionNote } : {}),
    })
      .then(() => {
        setToast(
          status === 'disetujui'
            ? `Akun Gudep ${target?.namaPangkalan || ''} disetujui & tersinkron realtime.`
            : `Akun Gudep ${target?.namaPangkalan || ''} ditolak / dinonaktifkan & tersinkron realtime.`
        );
      })
      .catch((err) => {
        const errCode =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (errCode === 'not-found') {
          setToast(
            `Status akun ${target?.namaPangkalan || target?.nama || ''} diperbarui lokal (akun ini belum pernah masuk via Google/Firebase).`
          );
          return;
        }
        if (target) {
          setAccounts((prev) => prev.map((a) => (a.id === accountId ? target : a)));
        }
        setToast(
          `Gagal menyinkronkan status akun ${target?.namaPangkalan || ''}: ${
            err instanceof Error ? err.message : 'izin ditolak'
          }`
        );
      });
  }

  function handleUpdateTrainerGolongan(accountId: string, golongan: Golongan) {
    const target = accounts.find((a) => a.id === accountId);
    setAccounts((prev) =>
      prev.map((a) => (a.id === accountId ? { ...a, golonganPenilai: golongan } : a))
    );
    // Lepaskan penugasan peserta lama yang golongannya berbeda agar 1 pelatih tetap 1 golongan
    setParticipants((prev) =>
      prev.map((p) =>
        p.assignedAdminAssessorId === accountId && p.golongan !== golongan
          ? { ...p, assignedAdminAssessorId: undefined }
          : p
      )
    );
    setSelectedParticipant((prev) =>
      prev && prev.assignedAdminAssessorId === accountId && prev.golongan !== golongan
        ? { ...prev, assignedAdminAssessorId: undefined }
        : prev
    );
    if (accountId.startsWith('acc-')) {
      setToast(
        `Golongan akun contoh ${target?.nama || 'Pelatih Pusdik'} ditetapkan ke ${golongan} (mode lokal).`
      );
      return;
    }
    if (!auth.currentUser) {
      setToast(
        `Peringatan: Golongan ${target?.nama || 'Pelatih Pusdik'} hanya berubah lokal karena akun Google belum terhubung.`
      );
      return;
    }
    void updateUserProfileInFirestore(accountId, { golonganPenilai: golongan })
      .then(() => {
        setToast(
          `Golongan penilaian ${target?.nama || 'Pelatih Pusdik'} ditetapkan ke ${golongan} & tersinkron realtime. Penugasan lintas golongan dilepas.`
        );
      })
      .catch((err) => {
        const errCode =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (errCode === 'not-found') {
          setToast(
            `Golongan ${target?.nama || 'Pelatih Pusdik'} diperbarui lokal (akun ini belum pernah masuk via Google/Firebase).`
          );
          return;
        }
        if (target) {
          setAccounts((prev) => prev.map((a) => (a.id === accountId ? target : a)));
        }
        setToast(
          `Gagal menyinkronkan golongan ${target?.nama || 'Pelatih Pusdik'}: ${
            err instanceof Error ? err.message : 'izin ditolak'
          }`
        );
      });
  }

  useEffect(() => {
    if (!currentUser) return;
    if (!ROLE_MAP[currentUser.role].allowedTabs.includes(activeTab)) {
      setActiveTab('beranda');
    }
  }, [currentUser, activeTab]);

  function handleNavigate(tab: NavTab) {
    if (currentUser && !ROLE_MAP[currentUser.role].allowedTabs.includes(tab)) {
      setActiveTab('beranda');
      setMobileMenuOpen(false);
      return;
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleOpenRegister() {
    if (!activeBatch) {
      setToast(
        role === 'super_admin'
          ? 'Belum ada batch seleksi aktif. Buka menu Database Batch untuk membuat atau mengaktifkan batch.'
          : 'Pendaftaran belum dibuka karena belum ada batch seleksi aktif dari Super Admin.'
      );
      return;
    }
    if (registrationLock.registrationClosed) {
      setToast('Pendaftaran peserta telah ditutup oleh Admin Kwarcab.');
      return;
    }
    if (isUnapprovedGudep && currentUser) {
      setToast(
        currentUser.status === 'menunggu'
          ? 'Akun Gudep masih menunggu persetujuan Admin Kwarcab sebelum dapat mendaftarkan peserta.'
          : 'Akun Gudep ditolak. Hubungi Admin Kwarcab untuk informasi lebih lanjut.'
      );
      return;
    }
    setRegisterOpen(true);
  }

  function handleToggleRegistrationClosed() {
    const nextClosed = !registrationLock.registrationClosed;
    setRegistrationLock({
      ...registrationLock,
      registrationClosed: nextClosed,
      dataFinalized: nextClosed ? registrationLock.dataFinalized : false,
      closedAt: nextClosed ? new Date().toISOString().slice(0, 10) : undefined,
      finalizedAt: nextClosed ? registrationLock.finalizedAt : undefined,
      finalizedBy: nextClosed ? registrationLock.finalizedBy : undefined,
    });
    if (activeBatch) {
      setBatches((prev) =>
        prev.map((b) =>
          b.id === activeBatch.id
            ? {
                ...b,
                registrationClosed: nextClosed,
                dataFinalized: nextClosed ? b.dataFinalized : false,
                updatedAt: new Date().toISOString(),
              }
            : b
        )
      );
    }
    setStages((prev) =>
      prev.map((s) =>
        s.number === 3 ? { ...s, status: nextClosed ? 'selesai' : 'berjalan' } : s
      )
    );
    setToast(
      !auth.currentUser
        ? `Peringatan: Perubahan hanya tersimpan lokal karena akun Google belum terhubung. Pendaftaran ${nextClosed ? 'ditutup' : 'dibuka'} secara lokal.`
        : nextClosed
          ? 'Pendaftaran peserta resmi ditutup & disinkronkan realtime. Selanjutnya atur Masa Validasi dan Finalisasi Data.'
          : 'Pendaftaran peserta dibuka kembali & disinkronkan realtime. Status finalisasi data otomatis dibatalkan.'
    );
  }

  function handleToggleValidationClosed() {
    const nextValidationClosed = !Boolean(registrationLock.validationClosed);
    setRegistrationLock((prev) => ({
      ...prev,
      validationClosed: nextValidationClosed,
      validationClosedAt: nextValidationClosed ? new Date().toISOString() : undefined,
      validationClosedBy: nextValidationClosed
        ? currentUser?.nama || 'Admin Kwarcab'
        : undefined,
    }));
    appendAuditLog(
      nextValidationClosed ? 'CLOSE_VALIDATION_WINDOW' : 'REOPEN_VALIDATION_WINDOW',
      'system',
      'registration-lock',
      nextValidationClosed
        ? 'Menutup Masa Validasi pasca-kelulusan sehingga Edit Data Peserta pada akun Gudep terkunci.'
        : 'Membuka kembali Masa Validasi pasca-kelulusan sehingga akun Gudep (yang belum cetak BA) dapat memperbaiki data.',
      activeBatch?.tahun
    );
    setToast(
      !auth.currentUser
        ? `Peringatan: Perubahan hanya tersimpan lokal karena akun Google belum terhubung. Masa Validasi ${nextValidationClosed ? 'ditutup' : 'dibuka'} secara lokal.`
        : nextValidationClosed
          ? 'Masa Validasi pasca-kelulusan resmi ditutup & disinkronkan realtime.'
          : 'Masa Validasi dibuka kembali & disinkronkan realtime untuk akun Gudep yang belum mencetak BA.'
    );
  }

  function handleToggleDataFinalized() {
    if (!registrationLock.registrationClosed) {
      setToast('Tutup pendaftaran peserta terlebih dahulu sebelum memfinalisasi data.');
      return;
    }
    const nextFinal = !registrationLock.dataFinalized;
    if (nextFinal && participants.length === 0) {
      setToast('Belum ada data peserta untuk difinalisasi.');
      return;
    }
    setRegistrationLock((prev) => ({
      ...prev,
      dataFinalized: nextFinal,
      finalizedAt: nextFinal ? new Date().toISOString().slice(0, 10) : undefined,
      finalizedBy: nextFinal ? currentUser?.nama || 'Admin Kwarcab' : undefined,
    }));
    if (activeBatch) {
      setBatches((prev) =>
        prev.map((b) =>
          b.id === activeBatch.id
            ? { ...b, dataFinalized: nextFinal, updatedAt: new Date().toISOString() }
            : b
        )
      );
    }
    setToast(
      !auth.currentUser
        ? `Peringatan: Finalisasi hanya tersimpan lokal karena akun Google belum terhubung.`
        : nextFinal
          ? 'Daftar peserta pendaftaran dinyatakan final & disinkronkan realtime. Tombol Bagi Acak Penilai Admin aktif.'
          : 'Finalisasi daftar pendaftaran dibatalkan & disinkronkan realtime.'
    );
  }

  const ownGudepBaValidasi =
    currentUser && fbAuthUid
      ? gudepValidations.find(
          (v) => v.ownerUid === fbAuthUid || v.id === fbAuthUid || v.accountId === currentUser.id
        ) || null
      : currentUser
        ? gudepValidations.find((v) => v.accountId === currentUser.id) || null
        : null;

  async function handleSaveGudepBiodata(
    participantId: string,
    patch: GudepBiodataPatch
  ): Promise<void> {
    if (!currentUser || currentUser.role !== 'gudep') {
      const msg = 'Menu Edit Data ini khusus untuk akun Gugus Depan.';
      setToast(msg);
      throw new Error(msg);
    }
    if (registrationLock.validationClosed) {
      const msg =
        'Edit data peserta terkunci karena Masa Validasi pasca-kelulusan sudah ditutup Admin Kwarcab.';
      setToast(msg);
      throw new Error(msg);
    }
    if (ownGudepBaValidasi?.locked) {
      const msg = 'Edit data peserta terkunci karena BA Validasi sudah dicetak/disahkan.';
      setToast(msg);
      throw new Error(msg);
    }
    const prevP = participantsRef.current.find((p) => p.id === participantId);
    if (!prevP) {
      throw new Error('Data peserta tidak ditemukan.');
    }

    await pushParticipantGudepBiodataPatch(participantId, patch);

    const updated: Participant = { ...prevP, ...patch };
    inFlightUpdateIdsRef.current.participants.add(participantId);
    prevDocsForFirestoreRef.current.participants.set(participantId, JSON.stringify(updated));
    lastRemoteDocsRef.current.participants.set(participantId, JSON.stringify(updated));
    setParticipants((prev) => prev.map((p) => (p.id === participantId ? updated : p)));
    setSelectedParticipant((prev) => (prev && prev.id === participantId ? updated : prev));
    setTimeout(() => {
      inFlightUpdateIdsRef.current.participants.delete(participantId);
    }, 300);

    appendAuditLog(
      'GUDEP_EDIT_PARTICIPANT',
      'garudaParticipation',
      participantId,
      `Memperbarui biodata peserta ${updated.namaLengkap} (${updated.noRegistrasi}).`,
      activeBatch?.tahun
    );
    setToast(`Perubahan data ${updated.namaLengkap} tersimpan & tersinkron realtime.`);
  }

  async function handleSealGudepBaValidasi(): Promise<GudepBaValidasiRecord> {
    if (!currentUser || currentUser.role !== 'gudep') {
      throw new Error('Hanya akun Gudep yang dapat mengesahkan BA Validasi.');
    }
    if (!auth.currentUser) {
      throw new Error(
        'Akun Google/Firebase belum terhubung. Masuk ulang untuk mengirim & mencetak BA Validasi.'
      );
    }
    const uid = auth.currentUser.uid;
    const kwarranName = currentUser.kwarran || scopedParticipants[0]?.kwarran || 'BOJONEGORO';
    const gudepNo = currentUser.gudepNomor || scopedParticipants[0]?.gudepNomor || '00.000';
    const pangkalanName =
      currentUser.namaPangkalan || scopedParticipants[0]?.namaPangkalan || currentUser.nama;
    const batchLabel = activeBatch?.batchCode || `${new Date().getFullYear()}`;
    const kwarranSlug = kwarranName.toUpperCase().replace(/[^A-Z0-9]+/g, '');
    const gudepSlug = gudepNo.toUpperCase().replace(/[^A-Z0-9.]+/g, '');
    const nomorBa = `BA-VAL/${batchLabel}/${kwarranSlug}-${gudepSlug}`;

    const record: GudepBaValidasiRecord = {
      id: uid,
      ownerUid: uid,
      accountId: currentUser.id,
      ...(activeBatch?.batchCode ? { batchCode: activeBatch.batchCode } : {}),
      kwarran: kwarranName,
      gudepNomor: gudepNo,
      namaPangkalan: pangkalanName,
      nomorBa,
      locked: true,
      printedByName: currentUser.nama,
      printedAt: new Date().toISOString(),
      participantCount: scopedParticipants.length,
      participantIds: scopedParticipants.map((p) => p.id),
      participantsSnapshot: scopedParticipants.map((p) => ({
        noRegistrasi: p.noRegistrasi,
        namaLengkap: p.namaLengkap,
        gender: p.gender,
        golongan: p.golongan,
        ntaKta: p.ntaKta,
        tempatLahir: p.tempatLahir,
        tanggalLahir: p.tanggalLahir,
        namaPembina: p.namaPembina,
        noHpPembina: p.noHpPembina,
      })),
    };

    const saved = await createGudepBaValidasiInFirestore(record);
    setGudepValidations((prev) => {
      const rest = prev.filter((item) => item.id !== saved.id);
      return [saved, ...rest];
    });
    appendAuditLog(
      'SEAL_GUDEP_BA_VALIDASI',
      'system',
      saved.id,
      `Gudep ${saved.namaPangkalan} (${saved.gudepNomor}) mengesahkan & mencetak ${saved.nomorBa} (${saved.participantCount} peserta).`,
      activeBatch?.tahun
    );
    setToast(
      `BA Validasi ${saved.nomorBa} disahkan & dikirim online. Edit Data Peserta kini terkunci.`
    );
    return saved;
  }

  async function handleUnlockGudepValidation(record: GudepBaValidasiRecord): Promise<void> {
    if (!currentUser || (currentUser.role !== 'admin_kwarcab' && currentUser.role !== 'super_admin')) {
      const msg = 'Hanya Admin Kwarcab atau Super Admin yang dapat membuka kunci BA Validasi.';
      setToast(msg);
      throw new Error(msg);
    }
    await deleteGudepBaValidasiInFirestore(record.id);
    setGudepValidations((prev) => prev.filter((item) => item.id !== record.id));
    appendAuditLog(
      'UNLOCK_GUDEP_BA_VALIDASI',
      'system',
      record.id,
      `Membuka kembali kunci Edit Data Peserta untuk ${record.namaPangkalan} (${record.gudepNomor}).`,
      activeBatch?.tahun
    );
    setToast(`Kunci BA Validasi untuk ${record.namaPangkalan} berhasil dibuka kembali.`);
  }

  function appendAuditLog(
    action: string,
    entityType: AuditEntityType,
    entityId: string,
    summary: string,
    periodYear?: number
  ) {
    const entry: AuditLogEntry = {
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action,
      entityType,
      entityId,
      actorId: currentUser?.id || 'system',
      actorName: currentUser?.nama || 'Sistem',
      actorRole: currentUser?.role || 'system',
      summary,
      periodYear,
      timestamp: new Date().toISOString(),
    };
    setAuditLogs((prev) => [entry, ...prev]);
  }

  function handleCreateParticipant(newP: Participant, rawFiles: Record<string, File> = {}) {
    let targetMasterId = newP.masterId;
    let targetIdInduk = newP.idInduk;
    let createdMaster: GarudaMaster | null = null;

    const batchYear = activeBatch?.tahun ?? new Date().getFullYear();

    if (!targetMasterId || !targetIdInduk) {
      targetMasterId = `gm-${Date.now()}`;
      targetIdInduk = generateNextIdInduk(garudaMasters);
      createdMaster = createMasterFromParticipant(
        newP,
        targetMasterId,
        targetIdInduk,
        currentUser?.nama || 'Operator',
        'perlu_verifikasi'
      );
      pendingCreateIdsRef.current.masters.add(createdMaster.id);
      prevDocsForFirestoreRef.current.garudaMasters.set(
        createdMaster.id,
        JSON.stringify(createdMaster)
      );
      const nextMasters = [createdMaster, ...garudaMasters];
      setGarudaMasters(nextMasters);
      const found = detectPotentialDuplicates(nextMasters, duplicateReports);
      if (found.length > 0) {
        setDuplicateReports((dPrev) => [...found, ...dPrev]);
      }
      appendAuditLog(
        'CREATE_MASTER',
        'garudaMaster',
        targetMasterId,
        `Profil induk baru dibuat (${targetIdInduk}) untuk ${newP.namaLengkap} (status perlu verifikasi).`,
        batchYear
      );
    } else {
      appendAuditLog(
        'LINK_EXISTING_MASTER',
        'garudaMaster',
        targetMasterId,
        `Pendaftaran baru ${newP.namaLengkap} (${newP.noRegistrasi}) ditautkan ke profil induk permanen ${targetIdInduk}.`,
        batchYear
      );
    }

    const enrichedParticipant: Participant = {
      ...newP,
      masterId: targetMasterId,
      idInduk: targetIdInduk,
      batchId: activeBatch?.id ?? newP.batchId,
      batchCode: activeBatch?.batchCode ?? newP.batchCode,
      batchNumber: activeBatch?.batchNumber ?? newP.batchNumber,
    };

    const uploadItems: Array<{ meta: UploadedEvidenceFile; file: File }> = [];
    for (const ev of Object.values(enrichedParticipant.adminEvaluations || {})) {
      for (const uf of ev.uploadedFiles || []) {
        const raw = rawFiles[uf.slotId];
        if (raw) {
          uploadItems.push({
            meta: {
              ...uf,
              storageFileId: uf.storageFileId || slotIdToFileDocId(uf.slotId),
            },
            file: raw,
          });
        }
      }
    }
    const rawSlotIds = Object.keys(rawFiles);
    if (rawSlotIds.length > 0) {
      promoteDraftCacheToParticipant(enrichedParticipant.id, rawSlotIds);
    }

    const newParticipation = participantToParticipation(
      enrichedParticipant,
      targetMasterId,
      targetIdInduk,
      batchYear,
      false,
      activeBatch
        ? {
            id: activeBatch.id,
            batchCode: activeBatch.batchCode,
            batchNumber: activeBatch.batchNumber,
            namaBatch: activeBatch.namaBatch,
          }
        : undefined
    );

    pendingCreateIdsRef.current.participants.add(enrichedParticipant.id);
    pendingCreateIdsRef.current.participations.add(newParticipation.id);
    prevDocsForFirestoreRef.current.participants.set(
      enrichedParticipant.id,
      JSON.stringify(enrichedParticipant)
    );
    prevDocsForFirestoreRef.current.garudaParticipations.set(
      newParticipation.id,
      JSON.stringify(newParticipation)
    );

    setParticipants((prev) => [enrichedParticipant, ...prev]);
    setGarudaParticipations((prev) => [newParticipation, ...prev]);
    appendAuditLog(
      'CREATE_PARTICIPATION',
      'garudaParticipation',
      newParticipation.id,
      `Partisipasi ${newParticipation.periodeLabel} dibuat (${newP.noRegistrasi}) untuk ${newP.namaLengkap} · ${newP.golongan}.`,
      batchYear
    );
    setRegisterOpen(false);
    if (currentUser?.role === 'gudep') {
      setReceiptModalState({ participant: enrichedParticipant, justRegistered: true });
    }
    setToast(
      uploadItems.length > 0
        ? `Peserta ${newP.namaLengkap} terdaftar. Mengunggah ${uploadItems.length} berkas ke server...`
        : `Peserta ${newP.namaLengkap} terdaftar (${newP.noRegistrasi} · ${targetIdInduk}). Menyinkronkan ke Cloud Firestore...`
    );

    if (auth.currentUser) {
      void registerParticipantOrderedInFirestore({
        master: createdMaster,
        participant: enrichedParticipant,
        participation: newParticipation,
      })
        .then(async () => {
          if (uploadItems.length === 0) {
            setToast(
              `Peserta ${newP.namaLengkap} (${newP.noRegistrasi}) tersimpan & tersinkron realtime ke Kwarran dan Admin.`
            );
            return;
          }

          const { uploaded, failed } = await uploadParticipantEvidenceFilesToFirestore(
            enrichedParticipant.id,
            uploadItems,
            ({ done, total }) => {
              setToast(`Mengunggah berkas ${done}/${total} untuk ${newP.namaLengkap}...`);
            }
          );

          if (uploaded.length > 0) {
            const uploadedSet = new Set(uploaded);
            const markUploaded = (p: Participant): Participant => {
              const nextEvals = { ...p.adminEvaluations };
              for (const [k, ev] of Object.entries(nextEvals)) {
                if (!ev.uploadedFiles || ev.uploadedFiles.length === 0) continue;
                nextEvals[k] = {
                  ...ev,
                  uploadedFiles: ev.uploadedFiles.map((uf) => {
                    const fileId = uf.storageFileId || slotIdToFileDocId(uf.slotId);
                    return uploadedSet.has(fileId)
                      ? { ...uf, storageFileId: fileId, storedInCloud: true }
                      : uf;
                  }),
                };
              }
              return { ...p, adminEvaluations: nextEvals };
            };
            setParticipants((prev) =>
              prev.map((p) => (p.id === enrichedParticipant.id ? markUploaded(p) : p))
            );
            setSelectedParticipant((prev) =>
              prev && prev.id === enrichedParticipant.id ? markUploaded(prev) : prev
            );
          }

          if (failed.length === 0) {
            setToast(
              `Peserta ${newP.namaLengkap} (${newP.noRegistrasi}) & ${uploaded.length} berkas tersimpan online dan siap dibuka Pelatih/Admin.`
            );
          } else if (uploaded.length > 0) {
            setToast(
              `Peserta tersimpan (${uploaded.length} berkas berhasil, ${failed.length} gagal: ${failed[0].reason}). Berkas gagal dapat diunggah ulang via tombol Ganti.`
            );
          } else {
            setToast(
              `Peserta tersimpan, namun ${failed.length} berkas gagal diunggah (${failed[0].reason}). Unggah ulang lewat tombol Ganti.`
            );
          }
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'izin ditolak atau koneksi terputus';
          setToast(`Gagal menyinkronkan ${newP.namaLengkap} ke server: ${msg}`);
        })
        .finally(() => {
          pendingCreateIdsRef.current.participants.delete(enrichedParticipant.id);
          pendingCreateIdsRef.current.participations.delete(newParticipation.id);
          if (createdMaster) {
            pendingCreateIdsRef.current.masters.delete(createdMaster.id);
          }
        });
    } else {
      pendingCreateIdsRef.current.participants.delete(enrichedParticipant.id);
      pendingCreateIdsRef.current.participations.delete(newParticipation.id);
      if (createdMaster) {
        pendingCreateIdsRef.current.masters.delete(createdMaster.id);
      }
      setToast(
        uploadItems.length > 0
          ? `Peringatan: Akun Google belum terhubung. ${newP.namaLengkap} dan ${uploadItems.length} berkas hanya tersimpan lokal di perangkat ini.`
          : `Peringatan: Akun Google belum terhubung. ${newP.namaLengkap} hanya tersimpan lokal di perangkat ini.`
      );
    }
  }

  async function handleUpdateParticipant(updated: Participant): Promise<void> {
    const nowIso = new Date().toISOString();
    const prevParticipant =
      participantsRef.current.find((p) => p.id === updated.id) || null;
    const prevParticipantJson = prevDocsForFirestoreRef.current.participants.get(updated.id);

    const matchedParticipations = garudaParticipationsRef.current.filter(
      (gp) =>
        gp.isArchivedPeriod === false &&
        (gp.sourceParticipantId === updated.id || gp.noRegistrasi === updated.noRegistrasi)
    );
    const updatedParticipations: GarudaParticipation[] = matchedParticipations.map((gp) => ({
      ...gp,
      golongan: updated.golongan,
      kwarran: updated.kwarran,
      gudepNomor: updated.gudepNomor,
      namaPangkalan: updated.namaPangkalan,
      status: updated.status,
      adminReviewer: updated.adminReviewer,
      adminReviewDate: updated.adminReviewDate,
      adminSummaryNote: updated.adminSummaryNote,
      interviewReviewer: updated.interviewReviewer,
      interviewReviewDate: updated.interviewReviewDate,
      interviewSummaryNote: updated.interviewSummaryNote,
      interviewAverage: updated.interviewAverage,
      gelarKaryaJudul: updated.gelarKaryaJudul,
      nomorSk: updated.nomorSk,
      nomorSertifikat: updated.nomorSertifikat,
      nomorIdPelantikan: updated.nomorIdPelantikan,
      sesiPelantikan: updated.sesiPelantikan,
      tanggalPelantikan: updated.tanggalPelantikan,
      assignedAdminAssessorId: updated.assignedAdminAssessorId,
      updatedAt: nowIso,
    }));
    const updatedGpById = new Map(updatedParticipations.map((gp) => [gp.id, gp]));
    const prevGpJsonMap = new Map<string, string | undefined>();
    for (const gp of updatedParticipations) {
      prevGpJsonMap.set(gp.id, prevDocsForFirestoreRef.current.garudaParticipations.get(gp.id));
    }

    // Track in-flight IDs so older snapshots cannot revert optimistic UI & diff watcher won't double-write
    inFlightUpdateIdsRef.current.participants.add(updated.id);
    prevDocsForFirestoreRef.current.participants.set(updated.id, JSON.stringify(updated));
    for (const gp of updatedParticipations) {
      inFlightUpdateIdsRef.current.participations.add(gp.id);
      prevDocsForFirestoreRef.current.garudaParticipations.set(gp.id, JSON.stringify(gp));
    }

    setParticipants((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setSelectedParticipant((prev) => (prev && prev.id === updated.id ? updated : prev));
    if (updatedParticipations.length > 0) {
      setGarudaParticipations((prev) => prev.map((gp) => updatedGpById.get(gp.id) || gp));
    }

    const statusLabel = STATUS_META[updated.status]?.label || updated.status;

    if (!auth.currentUser) {
      inFlightUpdateIdsRef.current.participants.delete(updated.id);
      for (const gp of updatedParticipations) {
        inFlightUpdateIdsRef.current.participations.delete(gp.id);
      }
      const msg =
        'Perubahan tersimpan di perangkat ini saja karena akun Google belum terhubung. Silakan masuk ulang agar tersinkron realtime ke semua akun.';
      setToast(`Peringatan: ${msg}`);
      throw new Error(msg);
    }

    try {
      await pushParticipantAssessmentToFirestore(updated);
      lastRemoteDocsRef.current.participants.set(updated.id, JSON.stringify(updated));
    } catch (err) {
      // Restore previous snapshot references & revert optimistic state so failed primary saves are never faked
      if (prevParticipantJson !== undefined) {
        prevDocsForFirestoreRef.current.participants.set(updated.id, prevParticipantJson);
      } else {
        prevDocsForFirestoreRef.current.participants.delete(updated.id);
      }
      for (const gp of updatedParticipations) {
        const oldGpJson = prevGpJsonMap.get(gp.id);
        if (oldGpJson !== undefined) {
          prevDocsForFirestoreRef.current.garudaParticipations.set(gp.id, oldGpJson);
        } else {
          prevDocsForFirestoreRef.current.garudaParticipations.delete(gp.id);
        }
      }
      if (prevParticipant) {
        setParticipants((prev) =>
          prev.map((p) => (p.id === updated.id ? prevParticipant : p))
        );
        setSelectedParticipant((prev) =>
          prev && prev.id === updated.id ? prevParticipant : prev
        );
      }
      if (matchedParticipations.length > 0) {
        const oldGpById = new Map(matchedParticipations.map((gp) => [gp.id, gp]));
        setGarudaParticipations((prev) => prev.map((gp) => oldGpById.get(gp.id) || gp));
      }

      const rawMsg = err instanceof Error ? err.message : String(err || '');
      let friendlyMsg: string;
      if (/permission-denied|insufficient permissions/i.test(rawMsg)) {
        const roleInfo = await getFirebaseUserRoleInfo().catch(() => null);
        if (roleInfo && !roleInfo.hasProfile) {
          friendlyMsg = `Profil akun Anda belum tercatat di Cloud Firestore (${rawMsg}). Hubungi Admin Kwarcab untuk mendaftarkan ulang akun.`;
        } else if (roleInfo && roleInfo.status !== 'disetujui') {
          friendlyMsg = `Status akun Anda di server Cloud Firestore adalah "${roleInfo.status || 'kosong'}" (belum "disetujui"). Minta Admin Kwarcab menyetujui ulang akun Anda.`;
        } else if (roleInfo && !roleInfo.isStaff && !roleInfo.isAdmin) {
          friendlyMsg = `Peran akun Anda di server tercatat sebagai "${roleInfo.role || 'tidak diketahui'}", sehingga belum memiliki izin menilai.`;
        } else {
          const schemaDiag = await getParticipantWriteDiagnostic(updated.id).catch(() => '');
          friendlyMsg = `Aturan Cloud Firestore menolak penyimpanan meskipun akun Anda sudah disetujui (${roleInfo?.role || 'staf'}). Detail: ${rawMsg}${schemaDiag ? ` | ${schemaDiag}` : ''}`;
        }
      } else if (/unavailable|network|offline/i.test(rawMsg)) {
        friendlyMsg =
          'Koneksi ke Cloud Firestore terputus. Periksa jaringan internet Anda lalu coba simpan lagi.';
      } else if (/invalid-argument/i.test(rawMsg)) {
        friendlyMsg = `Format data penilaian tidak valid untuk disimpan ke server (${rawMsg}).`;
      } else {
        friendlyMsg = rawMsg || 'Terjadi kesalahan saat menyimpan ke Cloud Firestore.';
      }
      setToast(`Gagal menyimpan ${updated.namaLengkap}: ${friendlyMsg}`);
      inFlightUpdateIdsRef.current.participants.delete(updated.id);
      for (const gp of updatedParticipations) {
        inFlightUpdateIdsRef.current.participations.delete(gp.id);
      }
      throw new Error(friendlyMsg);
    }

    // Primary participant save succeeded! Now sync secondary garudaParticipation recap without reverting primary state.
    let recapSyncWarning: string | null = null;
    if (updatedParticipations.length > 0) {
      try {
        await Promise.all(
          updatedParticipations.map((gp) => pushParticipationStatusToFirestore(gp))
        );
        for (const gp of updatedParticipations) {
          lastRemoteDocsRef.current.garudaParticipations.set(gp.id, JSON.stringify(gp));
        }
      } catch (gpErr) {
        const gpRawMsg = gpErr instanceof Error ? gpErr.message : String(gpErr || '');
        console.warn('Secondary garudaParticipation sync failed (primary saved):', gpErr);
        for (const gp of updatedParticipations) {
          const oldGpJson = prevGpJsonMap.get(gp.id);
          if (oldGpJson !== undefined) {
            prevDocsForFirestoreRef.current.garudaParticipations.set(gp.id, oldGpJson);
          } else {
            prevDocsForFirestoreRef.current.garudaParticipations.delete(gp.id);
          }
        }
        recapSyncWarning = gpRawMsg;
      }
    }

    inFlightUpdateIdsRef.current.participants.delete(updated.id);
    for (const gp of updatedParticipations) {
      inFlightUpdateIdsRef.current.participations.delete(gp.id);
    }

    // Keep public certificate verification record synced when Admin updates eligible/inaugurated participant
    if (
      (role === 'super_admin' || role === 'admin_kwarcab') &&
      isCertificateEligibleStatus(updated.status)
    ) {
      void upsertCertificateVerificationInFirestore(updated).catch((err) => {
        console.warn('Public QR verification sync skipped:', err);
      });
    }

    appendAuditLog(
      'UPDATE_PARTICIPATION',
      'garudaParticipation',
      updated.noRegistrasi,
      `Pembaruan status/penilaian ${updated.namaLengkap} (${updated.noRegistrasi}) menjadi "${statusLabel}".`,
      2026
    );
    if (recapSyncWarning) {
      setToast(
        `Peringatan: Nilai ${updated.namaLengkap} (${statusLabel}) sudah tersimpan & realtime, tetapi sinkronisasi rekap partisipasi gagal (${recapSyncWarning}).`
      );
    } else {
      setToast(
        `Perubahan ${updated.namaLengkap} (${statusLabel}) tersimpan & tersinkron realtime ke semua akun.`
      );
    }
  }

  async function handleUpdateParticipantAdminFields(
    participantId: string,
    patch: { sesiPelantikan?: string }
  ): Promise<void> {
    if (!currentUser || (currentUser.role !== 'admin_kwarcab' && currentUser.role !== 'super_admin')) {
      const msg = 'Hanya Admin Kwarcab atau Super Admin yang dapat mengubah ID Pelantikan (Banjar–Saf).';
      setToast(`Akses ditolak: ${msg}`);
      throw new Error(msg);
    }
    const prevP = participantsRef.current.find((p) => p.id === participantId);
    if (!prevP) return;
    if (typeof patch.sesiPelantikan !== 'string') return;
    const rawCode = patch.sesiPelantikan.trim().slice(0, 64);
    const normalizedCode = /^\d{1,3}\s*[-]?\s*[A-Z]$/i.test(rawCode)
      ? rawCode.replace(/\s+/g, '').toUpperCase()
      : rawCode;
    const cleanPatch: { sesiPelantikan: string; nomorIdPelantikan: string } = {
      sesiPelantikan: normalizedCode,
      nomorIdPelantikan: normalizedCode,
    };

    const updated: Participant = { ...prevP, ...cleanPatch };
    const matchedGps = garudaParticipationsRef.current.filter(
      (gp) =>
        gp.isArchivedPeriod === false &&
        (gp.sourceParticipantId === prevP.id || gp.noRegistrasi === prevP.noRegistrasi)
    );
    const nowIso = new Date().toISOString();
    const updatedGps = matchedGps.map((gp) => ({
      ...gp,
      sesiPelantikan: cleanPatch.sesiPelantikan,
      nomorIdPelantikan: cleanPatch.nomorIdPelantikan,
      updatedAt: nowIso,
    }));
    const updatedGpMap = new Map(updatedGps.map((gp) => [gp.id, gp]));

    inFlightUpdateIdsRef.current.participants.add(participantId);
    prevDocsForFirestoreRef.current.participants.set(participantId, JSON.stringify(updated));
    for (const gp of updatedGps) {
      inFlightUpdateIdsRef.current.participations.add(gp.id);
      prevDocsForFirestoreRef.current.garudaParticipations.set(gp.id, JSON.stringify(gp));
    }
    setParticipants((prev) => prev.map((p) => (p.id === participantId ? updated : p)));
    setSelectedParticipant((prev) => (prev && prev.id === participantId ? updated : prev));
    if (updatedGps.length > 0) {
      setGarudaParticipations((prev) => prev.map((gp) => updatedGpMap.get(gp.id) || gp));
    }

    if (!auth.currentUser) {
      inFlightUpdateIdsRef.current.participants.delete(participantId);
      for (const gp of updatedGps) inFlightUpdateIdsRef.current.participations.delete(gp.id);
      setToast('Peringatan: Perubahan hanya tersimpan lokal karena akun Google belum terhubung.');
      return;
    }

    try {
      await pushParticipantRegAndSeatPatch(participantId, cleanPatch);
      lastRemoteDocsRef.current.participants.set(participantId, JSON.stringify(updated));
      if (updatedGps.length > 0) {
        await Promise.all(
          updatedGps.map((gp) =>
            pushParticipationRegAndSeatPatch(gp.id, cleanPatch).catch((e) => {
              console.warn('Secondary participation seat patch skipped:', e);
            })
          )
        );
      }
      const fieldLabel = `ID Pelantikan (${cleanPatch.sesiPelantikan || 'dikosongkan'})`;
      appendAuditLog(
        'UPDATE_PARTICIPATION',
        'garudaParticipation',
        updated.noRegistrasi,
        `Pembaruan manual ${fieldLabel} untuk ${updated.namaLengkap}.`,
        activeBatch?.tahun ?? 2026
      );
      setToast(`${fieldLabel} untuk ${updated.namaLengkap} tersimpan & tersinkron realtime.`);
    } catch (err) {
      // Revert optimistic state on error
      prevDocsForFirestoreRef.current.participants.set(participantId, JSON.stringify(prevP));
      setParticipants((prev) => prev.map((p) => (p.id === participantId ? prevP : p)));
      setSelectedParticipant((prev) => (prev && prev.id === participantId ? prevP : prev));
      const rawMsg = err instanceof Error ? err.message : String(err || '');
      setToast(`Gagal menyimpan perubahan ${prevP.namaLengkap}: ${rawMsg}`);
      throw err;
    } finally {
      inFlightUpdateIdsRef.current.participants.delete(participantId);
      for (const gp of updatedGps) inFlightUpdateIdsRef.current.participations.delete(gp.id);
    }
  }

  async function handleBulkApplyPelantikanNumbers(
    updates: Array<{
      participantId: string;
      sesiPelantikan: string;
    }>
  ): Promise<number> {
    if (!currentUser || (currentUser.role !== 'admin_kwarcab' && currentUser.role !== 'super_admin')) {
      const msg = 'Hanya Admin Kwarcab atau Super Admin yang dapat mengimpor ID Pelantikan (Banjar–Saf).';
      setToast(`Akses ditolak: ${msg}`);
      throw new Error(msg);
    }
    if (updates.length === 0) return 0;

    const patchById = new Map<
      string,
      { nomorIdPelantikan: string; sesiPelantikan: string }
    >();
    const prevById = new Map<string, Participant>();
    const updatedById = new Map<string, Participant>();

    for (const u of updates) {
      const prevP = participantsRef.current.find((p) => p.id === u.participantId);
      if (!prevP) continue;
      const rawCode = (u.sesiPelantikan || '').trim().slice(0, 64);
      if (!rawCode) continue;
      const normalizedCode = /^\d{1,3}\s*[-]?\s*[A-Z]$/i.test(rawCode)
        ? rawCode.replace(/\s+/g, '').toUpperCase()
        : rawCode;
      const cleanPatch = {
        sesiPelantikan: normalizedCode,
        nomorIdPelantikan: normalizedCode,
      };
      patchById.set(prevP.id, cleanPatch);
      prevById.set(prevP.id, prevP);
      updatedById.set(prevP.id, { ...prevP, ...cleanPatch });
    }

    if (updatedById.size === 0) return 0;

    const nowIso = new Date().toISOString();
    const gpUpdates: Array<{
      gp: GarudaParticipation;
      patch: { nomorIdPelantikan?: string; sesiPelantikan?: string };
      updatedGp: GarudaParticipation;
    }> = [];
    for (const gp of garudaParticipationsRef.current) {
      if (gp.isArchivedPeriod) continue;
      const matched = Array.from(prevById.values()).find(
        (p) => gp.sourceParticipantId === p.id || gp.noRegistrasi === p.noRegistrasi
      );
      if (!matched) continue;
      const patch = patchById.get(matched.id);
      if (!patch) continue;
      const updatedGp: GarudaParticipation = {
        ...gp,
        ...(patch.nomorIdPelantikan !== undefined
          ? { nomorIdPelantikan: patch.nomorIdPelantikan }
          : {}),
        ...(patch.sesiPelantikan !== undefined ? { sesiPelantikan: patch.sesiPelantikan } : {}),
        updatedAt: nowIso,
      };
      gpUpdates.push({ gp, patch, updatedGp });
    }

    for (const [id, updated] of updatedById.entries()) {
      inFlightUpdateIdsRef.current.participants.add(id);
      prevDocsForFirestoreRef.current.participants.set(id, JSON.stringify(updated));
    }
    for (const { gp, updatedGp } of gpUpdates) {
      inFlightUpdateIdsRef.current.participations.add(gp.id);
      prevDocsForFirestoreRef.current.garudaParticipations.set(gp.id, JSON.stringify(updatedGp));
    }

    setParticipants((prev) => prev.map((p) => updatedById.get(p.id) || p));
    setSelectedParticipant((prev) => (prev ? updatedById.get(prev.id) || prev : prev));
    if (gpUpdates.length > 0) {
      const gpMap = new Map(gpUpdates.map((x) => [x.gp.id, x.updatedGp]));
      setGarudaParticipations((prev) => prev.map((gp) => gpMap.get(gp.id) || gp));
    }

    const failedIds = new Set<string>();
    try {
      if (auth.currentUser) {
        const entries = Array.from(patchById.entries());
        const CHUNK_SIZE = 10;
        for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
          const slice = entries.slice(i, i + CHUNK_SIZE);
          await Promise.all(
            slice.map(async ([id, patch]) => {
              try {
                await pushParticipantRegAndSeatPatch(id, patch);
                const upd = updatedById.get(id);
                if (upd) {
                  lastRemoteDocsRef.current.participants.set(id, JSON.stringify(upd));
                }
              } catch (e) {
                console.warn('Participant ID Pelantikan patch failed:', id, e);
                failedIds.add(id);
              }
            })
          );
        }

        for (let i = 0; i < gpUpdates.length; i += CHUNK_SIZE) {
          const slice = gpUpdates.slice(i, i + CHUNK_SIZE);
          await Promise.all(
            slice.map(({ gp, patch }) =>
              pushParticipationRegAndSeatPatch(gp.id, patch).catch((e) => {
                console.warn('Secondary participation ID Pelantikan patch skipped:', e);
              })
            )
          );
        }
      }

      if (failedIds.size > 0) {
        // Revert only failed rows
        for (const id of failedIds) {
          const prevP = prevById.get(id);
          if (prevP) {
            prevDocsForFirestoreRef.current.participants.set(id, JSON.stringify(prevP));
          }
        }
        setParticipants((prev) =>
          prev.map((p) => (failedIds.has(p.id) ? prevById.get(p.id) || p : p))
        );
        setSelectedParticipant((prev) =>
          prev && failedIds.has(prev.id) ? prevById.get(prev.id) || prev : prev
        );
      }

      const succeededCount = updatedById.size - failedIds.size;
      appendAuditLog(
        'UPDATE_PARTICIPATION',
        'periode',
        activeBatch?.batchCode || 'aktif',
        `Impor Excel No. ID Pelantikan berhasil diterapkan ke ${succeededCount} peserta${failedIds.size > 0 ? ` (${failedIds.size} gagal)` : ''}.`,
        activeBatch?.tahun ?? 2026
      );
      if (failedIds.size > 0) {
        setToast(
          `${succeededCount} peserta tersinkron realtime, ${failedIds.size} gagal disimpan ke server.`
        );
      } else {
        setToast(
          `${succeededCount} No. ID Pelantikan berhasil diimpor & tersinkron realtime ke semua akun.`
        );
      }
      return succeededCount;
    } finally {
      for (const id of updatedById.keys()) inFlightUpdateIdsRef.current.participants.delete(id);
      for (const { gp } of gpUpdates) inFlightUpdateIdsRef.current.participations.delete(gp.id);
    }
  }

  function handleApplyInterviewImports(golongan: Golongan, rows: ParsedInterviewRow[]) {
    if (rows.length === 0) return;
    if (!currentUser || !canRoleScoreInterviewGolongan(currentUser.role, golongan)) {
      setToast(
        `Akses ditolak: peran ${currentUser ? ROLE_MAP[currentUser.role].shortName : ''} tidak berwenang mengunggah nilai wawancara golongan ${golongan}.`
      );
      return;
    }

    const authorizedRows = rows.filter((r) => r.participant.golongan === golongan);
    if (authorizedRows.length === 0) return;

    const today = new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    const rowById = new Map(authorizedRows.map((r) => [r.participant.id, r]));

    setParticipants((prev) =>
      prev.map((p) => {
        const match = rowById.get(p.id);
        if (!match) return p;
        return {
          ...p,
          status: match.nextStatus,
          interviewEvaluations: match.updatedEvaluations,
          interviewAverage: match.average,
          interviewReviewer: match.reviewer,
          interviewReviewDate: today,
          interviewSummaryNote: match.summaryNote,
          gelarKaryaJudul: match.gelarKaryaJudul,
        };
      })
    );

    const rowByReg = new Map(authorizedRows.map((r) => [r.participant.noRegistrasi, r]));
    setGarudaParticipations((prev) =>
      prev.map((gp) => {
        if (gp.isArchivedPeriod) return gp;
        const match = rowByReg.get(gp.noRegistrasi);
        if (!match) return gp;
        return {
          ...gp,
          status: match.nextStatus,
          interviewAverage: match.average,
          interviewReviewer: match.reviewer,
          interviewReviewDate: today,
          interviewSummaryNote: match.summaryNote,
          gelarKaryaJudul: match.gelarKaryaJudul,
          updatedAt: nowIso,
        };
      })
    );

    appendAuditLog(
      'IMPORT_INTERVIEW_EXCEL',
      'garudaParticipation',
      `${golongan.toLowerCase()}-${currentUser.role === 'kwarran' ? currentUser.kwarran || 'kwarran' : 'kwarcab'}`,
      `Impor nilai wawancara Excel golongan ${golongan} berhasil diterapkan untuk ${authorizedRows.length} peserta oleh ${currentUser.nama}.`,
      2026
    );
    setToast(
      `Berhasil menerapkan nilai wawancara ${golongan} untuk ${authorizedRows.length} peserta.`
    );
  }

  function handleUploadCustomTemplate(template: CustomInterviewTemplate) {
    if (!currentUser || (currentUser.role !== 'admin_kwarcab' && currentUser.role !== 'super_admin')) {
      setToast('Hanya Admin Kwarcab atau Super Admin yang dapat memperbarui template Excel.');
      return;
    }
    setInterviewTemplates((prev) => ({
      ...prev,
      [template.golongan]: template,
    }));
    appendAuditLog(
      'UPLOAD_INTERVIEW_TEMPLATE',
      'system',
      `template-${template.golongan.toLowerCase()}`,
      `Memperbarui template form nilai wawancara golongan ${template.golongan}: "${template.fileName}" (${template.detectedHeaders.length} kolom terdeteksi).`,
      2026
    );
    setToast(
      !auth.currentUser
        ? `Peringatan: Template form wawancara ${template.golongan} hanya tersimpan lokal karena akun Google belum terhubung.`
        : `Template form wawancara ${template.golongan} berhasil diperbarui & disinkronkan realtime.`
    );
  }

  function handleResetCustomTemplate(golongan: Golongan) {
    if (!currentUser || (currentUser.role !== 'admin_kwarcab' && currentUser.role !== 'super_admin')) {
      return;
    }
    setInterviewTemplates((prev) => {
      const next = { ...prev };
      delete next[golongan];
      return next;
    });
    appendAuditLog(
      'RESET_INTERVIEW_TEMPLATE',
      'system',
      `template-${golongan.toLowerCase()}`,
      `Mengembalikan template form nilai wawancara golongan ${golongan} ke format Standar SOP.`,
      2026
    );
    setToast(
      !auth.currentUser
        ? `Peringatan: Reset template ${golongan} hanya tersimpan lokal karena akun Google belum terhubung.`
        : `Template golongan ${golongan} dikembalikan ke format Standar SOP & disinkronkan realtime.`
    );
  }

  async function handleSaveAppSettings(next: AppSettings): Promise<void> {
    if (!currentUser || currentUser.role !== 'super_admin') {
      const msg = 'Hanya Super Admin yang dapat mengubah pengaturan aplikasi.';
      setToast(msg);
      throw new Error(msg);
    }
    if (!auth.currentUser) {
      const msg =
        'Akun Google/Firebase belum terhubung. Masuk ulang sebagai Super Admin untuk menyinkronkan ke semua akun.';
      setToast(msg);
      throw new Error(msg);
    }
    try {
      await pushAppConfigToFirestore(
        'appSettings',
        next as unknown as Record<string, unknown>
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menyinkronkan pengaturan aplikasi ke Cloud Firestore.';
      setToast(msg);
      throw err;
    }
    setAppSettings(next);
    appendAuditLog(
      'UPDATE_APP_SETTINGS',
      'system',
      'app-settings',
      `Memperbarui identitas aplikasi: "${next.appName}" — "${next.organizationName}".`,
      2026
    );
    setToast('Pengaturan aplikasi tersimpan & tersinkron realtime ke semua akun.');
  }

  async function handleResetAppSettings(): Promise<void> {
    if (!currentUser || currentUser.role !== 'super_admin') {
      const msg = 'Hanya Super Admin yang dapat mereset pengaturan aplikasi.';
      setToast(msg);
      throw new Error(msg);
    }
    if (!auth.currentUser) {
      const msg =
        'Akun Google/Firebase belum terhubung. Masuk ulang sebagai Super Admin untuk mereset di semua akun.';
      setToast(msg);
      throw new Error(msg);
    }
    try {
      await pushAppConfigToFirestore(
        'appSettings',
        DEFAULT_APP_SETTINGS as unknown as Record<string, unknown>
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mereset pengaturan aplikasi di Cloud Firestore.';
      setToast(msg);
      throw err;
    }
    setAppSettings(DEFAULT_APP_SETTINGS);
    appendAuditLog(
      'RESET_APP_SETTINGS',
      'system',
      'app-settings',
      'Mengembalikan nama aplikasi, logo, banner, dan gambar pendukung ke bawaan.',
      2026
    );
    setToast('Pengaturan aplikasi dikembalikan ke bawaan & tersinkron ke semua akun.');
  }

  function handleAssignAssessor(
    participantId: string,
    field: 'assignedAdminAssessorId',
    assessorId: string | undefined
  ) {
    setParticipants((prev) =>
      prev.map((p) => (p.id === participantId ? { ...p, [field]: assessorId } : p))
    );
    setSelectedParticipant((prev) =>
      prev && prev.id === participantId ? { ...prev, [field]: assessorId } : prev
    );
    const assessor = assessorId ? accounts.find((a) => a.id === assessorId) : null;
    const roleLabel =
      field === 'assignedAdminAssessorId' ? 'Penilai Administrasi' : 'Penilai Wawancara';
    setToast(
      !auth.currentUser
        ? `Peringatan: Penugasan hanya tersimpan lokal karena akun Google belum terhubung.`
        : assessor
          ? `${roleLabel} ditetapkan ke ${assessor.nama} & disinkronkan realtime.`
          : `Penugasan ${roleLabel} dilepas & disinkronkan realtime.`
    );
  }

  function handleDistributeAdminRandom(
    mode: 'hanya_belum' | 'acak_ulang'
  ): AdminDistributionSummary | null {
    if (!registrationLock.registrationClosed || !registrationLock.dataFinalized) {
      setToast(
        'Generate pembagian tugas hanya dapat dilakukan setelah pendaftaran ditutup dan data peserta final.'
      );
      return null;
    }
    const summary = distributeAdminAssessorsRandomly(participants, accounts, mode);
    setParticipants(summary.updatedParticipants);
    if (selectedParticipant) {
      const updatedSel = summary.updatedParticipants.find(
        (p) => p.id === selectedParticipant.id
      );
      if (updatedSel) setSelectedParticipant(updatedSel);
    }
    appendAuditLog(
      'DISTRIBUTE_ASSESSORS',
      'periode',
      '2026',
      `Pembagian acak seimbang penilai administrasi dijalankan untuk ${summary.assignedCount} peserta periode 2026.`,
      2026
    );
    setToast(
      !auth.currentUser
        ? `Peringatan: Pembagian penilai hanya tersimpan lokal karena akun Google belum terhubung.`
        : `Berhasil membagi ${summary.assignedCount} peserta secara acak & seimbang ke Pelatih Pusdik & disinkronkan realtime.`
    );
    return summary;
  }

  // === Database Induk Handlers ===

  function handleVerifyMaster(masterId: string) {
    const target = garudaMasters.find((m) => m.id === masterId);
    if (!target) return;
    const today = new Date().toISOString().slice(0, 10);
    setGarudaMasters((prev) =>
      prev.map((m) =>
        m.id === masterId
          ? {
              ...m,
              verificationStatus: 'terverifikasi',
              verifiedByName: currentUser?.nama || 'Admin Kwarcab',
              verifiedAt: today,
              updatedAt: new Date().toISOString(),
            }
          : m
      )
    );
    appendAuditLog(
      'VERIFY_MASTER',
      'garudaMaster',
      masterId,
      `Profil induk ${target.namaLengkap} (${target.idInduk}) diverifikasi oleh ${currentUser?.nama || 'Admin Kwarcab'}.`
    );
    setToast(`Profil induk ${target.idInduk} berhasil diverifikasi.`);
  }

  function handleUpdateMaster(
    masterId: string,
    updates: Partial<
      Pick<
        GarudaMaster,
        | 'namaLengkap'
        | 'tempatLahir'
        | 'tanggalLahir'
        | 'ntaKta'
        | 'kwarranAsal'
        | 'gudepAsalNomor'
        | 'namaPangkalanAsal'
      >
    >
  ) {
    const target = garudaMasters.find((m) => m.id === masterId);
    if (!target) return;
    setGarudaMasters((prev) =>
      prev.map((m) =>
        m.id === masterId
          ? {
              ...m,
              ...updates,
              namaNormalized: updates.namaLengkap
                ? normalizePersonName(updates.namaLengkap)
                : m.namaNormalized,
              updatedAt: new Date().toISOString(),
            }
          : m
      )
    );
    appendAuditLog(
      'UPDATE_MASTER',
      'garudaMaster',
      masterId,
      `Biodata profil induk ${target.idInduk} (${target.namaLengkap}) diperbarui.`
    );
    setToast(`Biodata ${target.idInduk} diperbarui.`);
  }

  function handleEnrollParticipation(payload: {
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
  }) {
    const nowIso = new Date().toISOString();
    let masterId = payload.existingMasterId || '';
    let idInduk = '';
    let masterName = '';

    if (payload.mode === 'new' && payload.newMaster) {
      masterId = `gm-${Date.now()}`;
      idInduk = generateNextIdInduk(garudaMasters);
      masterName = payload.newMaster.namaLengkap;
      const created: GarudaMaster = {
        id: masterId,
        idInduk,
        namaLengkap: payload.newMaster.namaLengkap,
        namaNormalized: normalizePersonName(payload.newMaster.namaLengkap),
        gender: payload.newMaster.gender,
        tempatLahir: payload.newMaster.tempatLahir,
        tanggalLahir: payload.newMaster.tanggalLahir,
        ntaKta: payload.newMaster.ntaKta,
        kwarranAsal: payload.newMaster.kwarranAsal,
        gudepAsalNomor: payload.newMaster.gudepAsalNomor,
        namaPangkalanAsal: payload.newMaster.namaPangkalanAsal,
        verificationStatus: 'terverifikasi',
        createdByName: currentUser?.nama || 'Admin Kwarcab',
        verifiedByName: currentUser?.nama || 'Admin Kwarcab',
        verifiedAt: nowIso.slice(0, 10),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setGarudaMasters((prev) => [created, ...prev]);
      appendAuditLog(
        'CREATE_MASTER',
        'garudaMaster',
        masterId,
        `Profil induk baru ${idInduk} (${created.namaLengkap}) dibuat melalui Database Induk.`,
        payload.tahunSeleksi
      );
    } else {
      const existing = garudaMasters.find((m) => m.id === masterId);
      if (!existing) return;
      idInduk = existing.idInduk;
      masterName = existing.namaLengkap;
    }

    const newParticipation: GarudaParticipation = {
      id: `gp-${payload.tahunSeleksi}-${Date.now()}`,
      masterId,
      idInduk,
      tahunSeleksi: payload.tahunSeleksi,
      periodeLabel: `Periode ${payload.tahunSeleksi}`,
      noRegistrasi: payload.noRegistrasi,
      golongan: payload.golongan,
      kwarran: payload.kwarran,
      gudepNomor: payload.gudepNomor,
      namaPangkalan: payload.namaPangkalan,
      namaPembina: payload.namaPembina,
      noHpPembina: payload.noHpPembina,
      tanggalDaftar: payload.tanggalDaftar,
      status: payload.status,
      interviewAverage: payload.interviewAverage,
      gelarKaryaJudul: payload.gelarKaryaJudul,
      nomorSk: payload.nomorSk,
      nomorSertifikat: payload.nomorSertifikat,
      tanggalPelantikan: payload.tanggalPelantikan,
      isArchivedPeriod: payload.isArchivedPeriod,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setGarudaParticipations((prev) => [newParticipation, ...prev]);
    appendAuditLog(
      'ENROLL_PERIOD',
      'garudaParticipation',
      newParticipation.id,
      `Partisipasi ${newParticipation.periodeLabel} (${payload.noRegistrasi}) ditambahkan untuk ${masterName} (${idInduk}) · ${payload.golongan}.`,
      payload.tahunSeleksi
    );
    setToast(
      `Partisipasi ${payload.tahunSeleksi} (${payload.noRegistrasi}) ditambahkan ke ${idInduk}.`
    );
  }

  function handleMergeDuplicate(reportId: string, note: string) {
    const report = duplicateReports.find((r) => r.id === reportId);
    if (!report) return;
    const primary = garudaMasters.find((m) => m.id === report.primaryMasterId);
    const candidate = garudaMasters.find((m) => m.id === report.candidateMasterId);
    if (!primary || !candidate) return;

    const nowIso = new Date().toISOString();
    const movedCount = garudaParticipations.filter(
      (p) => p.masterId === candidate.id
    ).length;

    // Transfer all participations from candidate to surviving primary masterId & idInduk
    setGarudaParticipations((prev) =>
      prev.map((p) =>
        p.masterId === candidate.id
          ? {
              ...p,
              masterId: primary.id,
              idInduk: primary.idInduk,
              updatedAt: nowIso,
            }
          : p
      )
    );

    // Keep candidate record as historical audit trail marked duplikat_digabung
    setGarudaMasters((prev) =>
      prev.map((m) =>
        m.id === candidate.id
          ? {
              ...m,
              verificationStatus: 'duplikat_digabung',
              mergedIntoMasterId: primary.id,
              verifiedByName: currentUser?.nama || 'Admin Kwarcab',
              verifiedAt: nowIso.slice(0, 10),
              updatedAt: nowIso,
            }
          : m
      )
    );

    setDuplicateReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status: 'digabung',
              resolutionNote: note || 'Riwayat digabungkan ke profil induk utama.',
              resolvedByName: currentUser?.nama || 'Admin Kwarcab',
              resolvedAt: nowIso.slice(0, 10),
              updatedAt: nowIso,
            }
          : r
      )
    );

    appendAuditLog(
      'MERGE_DUPLICATE',
      'duplicateReport',
      reportId,
      `Kandidat ${candidate.idInduk} (${candidate.namaLengkap}) digabung ke ${primary.idInduk} (${primary.namaLengkap}). ${movedCount} riwayat partisipasi dipindahkan utuh.`
    );
    setToast(
      `Penggabungan berhasil: ${movedCount} riwayat partisipasi dipindahkan ke ${primary.idInduk}.`
    );
  }

  function handleResolveDuplicate(
    reportId: string,
    resolution: 'individu_berbeda' | 'diabaikan',
    note: string
  ) {
    const report = duplicateReports.find((r) => r.id === reportId);
    if (!report) return;
    const nowIso = new Date().toISOString();

    setDuplicateReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status: resolution,
              resolutionNote:
                note ||
                (resolution === 'individu_berbeda'
                  ? 'Ditetapkan sebagai dua individu berbeda.'
                  : 'Laporan diabaikan.'),
              resolvedByName: currentUser?.nama || 'Admin Kwarcab',
              resolvedAt: nowIso.slice(0, 10),
              updatedAt: nowIso,
            }
          : r
      )
    );

    if (resolution === 'individu_berbeda') {
      setGarudaMasters((prev) =>
        prev.map((m) =>
          m.id === report.candidateMasterId && m.verificationStatus === 'perlu_verifikasi'
            ? {
                ...m,
                verificationStatus: 'terverifikasi',
                verifiedByName: currentUser?.nama || 'Admin Kwarcab',
                verifiedAt: nowIso.slice(0, 10),
                updatedAt: nowIso,
              }
            : m
        )
      );
    }

    appendAuditLog(
      resolution === 'individu_berbeda' ? 'MARK_DISTINCT' : 'IGNORE_DUPLICATE',
      'duplicateReport',
      reportId,
      `Laporan duplikat ${reportId} diselesaikan sebagai "${resolution}".`
    );
    setToast(
      resolution === 'individu_berbeda'
        ? 'Pasangan profil ditetapkan sebagai individu berbeda.'
        : 'Laporan duplikat diabaikan.'
    );
  }

  function handleRescanDuplicates(): number {
    const found = detectPotentialDuplicates(garudaMasters, duplicateReports);
    if (found.length > 0) {
      setDuplicateReports((prev) => [...found, ...prev]);
      appendAuditLog(
        'DUPLICATE_SCAN',
        'duplicateReport',
        'manual-scan',
        `Pemindaian manual menemukan ${found.length} pasangan baru terindikasi duplikat.`
      );
      setToast(`Ditemukan ${found.length} pasangan baru terindikasi data ganda.`);
    } else {
      setToast('Pemindaian selesai: tidak ada dugaan data ganda baru.');
    }
    return found.length;
  }

  function handleLogExport(exportLabel: string, rowCount: number) {
    appendAuditLog(
      'EXPORT_EXCEL',
      'export',
      'database-induk',
      `${exportLabel} (${rowCount} baris) diunduh oleh ${currentUser?.nama || 'Pengguna'}.`
    );
    setToast(`${exportLabel} berhasil diunduh (${rowCount} baris).`);
  }

  function handleUpdateStage(stageNumber: number, updates: Partial<ScheduleStage>) {
    setStages((prev) =>
      prev.map((s) => (s.number === stageNumber ? { ...s, ...updates } : s))
    );
    if (stageNumber === 3 && updates.status) {
      if (updates.status === 'selesai') {
        setRegistrationLock((prev) => ({
          ...prev,
          registrationClosed: true,
          closedAt: prev.closedAt || new Date().toISOString().slice(0, 10),
        }));
      } else {
        setRegistrationLock({
          registrationClosed: false,
          dataFinalized: false,
        });
      }
    }
    setToast(
      !auth.currentUser
        ? `Peringatan: Jadwal Tahap ${stageNumber} hanya tersimpan lokal karena akun Google belum terhubung.`
        : `Jadwal Tahap ${stageNumber} diperbarui & disinkronkan realtime.`
    );
  }

  function handlePrintDocument(p: Participant, docType: DocType) {
    setSelectedParticipant(null);
    setPrintTarget({ id: p.id, docType });
    setActiveTab('dokumen');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // === Database Batch Handlers (Super Admin only) ===

  function handleCreateBatch(newBatch: SelectionBatch, activateImmediately: boolean) {
    if (!currentUser || currentUser.role !== 'super_admin') return;
    const nowIso = new Date().toISOString();
    setBatches((prev) => {
      const updatedPrev = activateImmediately
        ? prev.map((b) =>
            b.status === 'aktif'
              ? { ...b, status: 'ditutup' as const, registrationClosed: true, updatedAt: nowIso }
              : b
          )
        : prev;
      return [{ ...newBatch, status: activateImmediately ? 'aktif' : 'draft' }, ...updatedPrev];
    });
    if (activateImmediately) {
      setRegistrationLock({ registrationClosed: false, dataFinalized: false });
      setStages((prev) =>
        prev.map((s) =>
          s.number === 14 ? { ...s, startDate: newBatch.tanggalPelantikan } : s
        )
      );
    }
    appendAuditLog(
      'CREATE_BATCH',
      'periode',
      newBatch.id,
      `Database batch baru ${newBatch.namaBatch} (${newBatch.batchCode}) dibuat oleh ${currentUser.nama}${activateImmediately ? ' dan langsung diaktifkan.' : ' sebagai draf.'}`,
      newBatch.tahun
    );
    setToast(
      `Database batch ${newBatch.namaBatch} (${newBatch.batchCode}) berhasil dibuat${activateImmediately ? ' & diaktifkan' : ''}.`
    );
  }

  function handleCreateYearBatches(tahun: number) {
    if (!currentUser || currentUser.role !== 'super_admin') return;
    const candidates = makeDefaultYearBatches(tahun, currentUser.nama);
    const toAdd = candidates.filter(
      (c) => !batches.some((b) => b.tahun === c.tahun && b.batchNumber === c.batchNumber)
    );
    if (toAdd.length === 0) {
      setToast(`Batch 1 dan Batch 2 tahun ${tahun} sudah tersedia.`);
      return;
    }
    setBatches((prev) => [...toAdd, ...prev]);
    appendAuditLog(
      'CREATE_YEAR_BATCHES',
      'periode',
      `year-${tahun}`,
      `${toAdd.length} database batch tahun ${tahun} (${toAdd.map((b) => b.batchCode).join(', ')}) dibuat sebagai draf.`,
      tahun
    );
    setToast(`Berhasil membuat ${toAdd.length} database batch untuk tahun ${tahun}.`);
  }

  function handleActivateBatch(batchId: string) {
    if (!currentUser || currentUser.role !== 'super_admin') return;
    const target = batches.find((b) => b.id === batchId);
    if (!target || target.status === 'arsip') return;
    const nowIso = new Date().toISOString();
    setBatches((prev) =>
      prev.map((b) => {
        if (b.id === batchId) {
          return { ...b, status: 'aktif', updatedAt: nowIso };
        }
        if (b.status === 'aktif') {
          return { ...b, status: 'ditutup', registrationClosed: true, updatedAt: nowIso };
        }
        return b;
      })
    );
    setRegistrationLock({
      registrationClosed: target.registrationClosed,
      dataFinalized: target.dataFinalized,
    });
    setStages((prev) =>
      prev.map((s) => {
        if (s.number === 14) return { ...s, startDate: target.tanggalPelantikan };
        if (s.number === 3)
          return { ...s, status: target.registrationClosed ? 'selesai' : 'berjalan' };
        return s;
      })
    );
    appendAuditLog(
      'ACTIVATE_BATCH',
      'periode',
      batchId,
      `Batch ${target.namaBatch} (${target.batchCode}) diaktifkan. Batch aktif sebelumnya ditutup tanpa menghapus arsip.`,
      target.tahun
    );
    setToast(`Batch aktif berpindah ke ${target.namaBatch} (${target.batchCode}).`);
  }

  function handleUpdateBatch(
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
  ) {
    if (!currentUser || currentUser.role !== 'super_admin') return;
    const target = batches.find((b) => b.id === batchId);
    if (!target || target.status === 'arsip') return;
    setBatches((prev) =>
      prev.map((b) =>
        b.id === batchId ? { ...b, ...updates, updatedAt: new Date().toISOString() } : b
      )
    );
    if (target.status === 'aktif' && updates.tanggalPelantikan) {
      setStages((prev) =>
        prev.map((s) =>
          s.number === 14 ? { ...s, startDate: updates.tanggalPelantikan! } : s
        )
      );
    }
    appendAuditLog(
      'UPDATE_BATCH',
      'periode',
      batchId,
      `Jadwal/keterangan batch ${target.batchCode} diperbarui oleh ${currentUser.nama}.`,
      target.tahun
    );
    setToast(`Perubahan batch ${target.batchCode} disimpan.`);
  }

  function handleToggleBatchRegistration(batchId: string) {
    if (!currentUser || currentUser.role !== 'super_admin') return;
    const target = batches.find((b) => b.id === batchId);
    if (!target) return;
    if (activeBatch && activeBatch.id === batchId) {
      handleToggleRegistrationClosed();
      return;
    }
    const nextClosed = !target.registrationClosed;
    setBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? {
              ...b,
              registrationClosed: nextClosed,
              dataFinalized: nextClosed ? b.dataFinalized : false,
              updatedAt: new Date().toISOString(),
            }
          : b
      )
    );
    setToast(
      `Pendaftaran batch ${target.batchCode} ${nextClosed ? 'ditutup' : 'dibuka kembali'}.`
    );
  }

  function handleArchiveBatch(batchId: string) {
    if (!currentUser || currentUser.role !== 'super_admin') return;
    const target = batches.find((b) => b.id === batchId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    setBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? {
              ...b,
              status: 'arsip',
              registrationClosed: true,
              dataFinalized: true,
              updatedAt: nowIso,
            }
          : b
      )
    );
    setGarudaParticipations((prev) =>
      prev.map((gp) =>
        gp.batchId === batchId ? { ...gp, isArchivedPeriod: true, updatedAt: nowIso } : gp
      )
    );
    if (activeBatch?.id === batchId) {
      setRegistrationLock({ registrationClosed: true, dataFinalized: true });
    }
    appendAuditLog(
      'ARCHIVE_BATCH',
      'periode',
      batchId,
      `Batch ${target.namaBatch} (${target.batchCode}) diarsipkan secara permanen.`,
      target.tahun
    );
    setToast(`Batch ${target.namaBatch} diarsipkan secara permanen.`);
  }

  function handleDeleteDraftBatch(batchId: string) {
    if (!currentUser || currentUser.role !== 'super_admin') return;
    const target = batches.find((b) => b.id === batchId);
    if (!target || target.status === 'aktif') return;
    const linkedCount = garudaParticipations.filter(
      (gp) => (gp.batchId || `batch-${gp.tahunSeleksi}-${gp.batchNumber || 1}`) === batchId
    ).length;
    if (linkedCount > 0) {
      setToast('Batch yang sudah memiliki riwayat peserta tidak dapat dihapus.');
      return;
    }
    setBatches((prev) => prev.filter((b) => b.id !== batchId));
    appendAuditLog(
      'DELETE_EMPTY_BATCH',
      'periode',
      batchId,
      `Draf batch kosong ${target.namaBatch} (${target.batchCode}) dihapus.`,
      target.tahun
    );
    setToast(`Draf batch kosong ${target.batchCode} berhasil dihapus.`);
  }

  function handleOpenBatchInDatabase(batchId: string) {
    setDatabaseBatchFilter(batchId);
    handleNavigate('database');
  }

  function handleClearAllSampleData() {
    if (!currentUser || currentUser.role !== 'super_admin') return;
    const preservedAccounts = accounts.filter((a) => a.id === currentUser.id);
    const hasFirebaseAuth = Boolean(auth.currentUser);
    // Cegah useEffect individual delete bertabrakan dengan batch clear di Firestore
    if (hasFirebaseAuth) {
      skipFirestorePushRef.current.add('participants');
      skipFirestorePushRef.current.add('batches');
      skipFirestorePushRef.current.add('garudaMasters');
      skipFirestorePushRef.current.add('garudaParticipations');
      skipFirestorePushRef.current.add('duplicateReports');
    }
    hasRemoteNonEmptyRef.current = {
      participants: true,
      batches: true,
      garudaMasters: true,
      garudaParticipations: true,
      duplicateReports: true,
    };
    prevDocsForFirestoreRef.current = {
      participants: new Map(),
      batches: new Map(),
      garudaMasters: new Map(),
      garudaParticipations: new Map(),
      duplicateReports: new Map(),
      auditLogs: prevDocsForFirestoreRef.current.auditLogs,
    };
    setAccounts(preservedAccounts.length > 0 ? preservedAccounts : [currentUser]);
    setParticipants([]);
    setGarudaMasters([]);
    setGarudaParticipations([]);
    setDuplicateReports([]);
    setBatches([]);
    setRegistrationLock(DEFAULT_LOCK);
    setStages(INITIAL_SCHEDULE_STAGES);
    setSelectedParticipant(null);
    setClearSampleModalOpen(false);
    setAuditLogs([
      {
        id: `log-clear-${Date.now()}`,
        action: 'CLEAR_SAMPLE_DATA',
        entityType: 'system',
        entityId: 'all-collections',
        actorId: currentUser.id,
        actorName: currentUser.nama,
        actorRole: currentUser.role,
        summary:
          'Seluruh data contoh (peserta, profil induk, riwayat partisipasi, laporan duplikat, database batch contoh, dan akun contoh) dikosongkan oleh Super Admin. Akun Super Admin tetap aktif.',
        timestamp: new Date().toISOString(),
      },
    ]);

    if (hasFirebaseAuth) {
      setToast('Menghapus data di Cloud Firestore dan menyinkronkan ke semua akun...');
      void clearAllDataInFirestore(currentUser.nama)
        .then((res) => {
          lastAppliedClearRevRef.current = res.clearRevision;
          try {
            localStorage.setItem(STORAGE_KEY_CLEAR_REV, String(res.clearRevision));
          } catch {
            // ignore storage errors
          }
          setToast(
            `Berhasil mengosongkan ${res.deletedCount} dokumen di Cloud Firestore secara realtime.`
          );
        })
        .catch((err) => {
          console.error('Clear Firestore failed:', err);
          setToast(
            'Data lokal dikosongkan, namun penghapusan Cloud Firestore gagal. Pastikan email Super Admin sudah diverifikasi.'
          );
        });
    } else {
      setToast(
        'Data contoh lokal dikosongkan. Masuk dengan Akun Google agar penghapusan tersinkronisasi realtime ke semua akun online.'
      );
    }
  }

  function handleResetDemoData() {
    if (role !== 'super_admin') return;
    lastAppliedClearRevRef.current = 0;
    hasRemoteNonEmptyRef.current = {
      participants: false,
      batches: false,
      garudaMasters: false,
      garudaParticipations: false,
      duplicateReports: false,
    };
    setAccounts(INITIAL_ACCOUNTS);
    setParticipants(INITIAL_PARTICIPANTS);
    setStages(INITIAL_SCHEDULE_STAGES);
    setRegistrationLock(DEFAULT_LOCK);
    setGarudaMasters(INITIAL_GARUDA_MASTERS);
    setGarudaParticipations(INITIAL_GARUDA_PARTICIPATIONS);
    setDuplicateReports(INITIAL_DUPLICATE_REPORTS);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    setBatches(INITIAL_SELECTION_BATCHES);
    setInterviewTemplates({});
    setDatabaseBatchFilter('semua');
    localStorage.removeItem(STORAGE_KEY_ACCOUNTS);
    localStorage.removeItem(STORAGE_KEY_PARTICIPANTS);
    localStorage.removeItem(STORAGE_KEY_STAGES);
    localStorage.removeItem(STORAGE_KEY_LOCK);
    localStorage.removeItem(STORAGE_KEY_MASTERS);
    localStorage.removeItem(STORAGE_KEY_PARTICIPATIONS);
    localStorage.removeItem(STORAGE_KEY_DUPLICATES);
    localStorage.removeItem(STORAGE_KEY_AUDIT);
    localStorage.removeItem(STORAGE_KEY_BATCHES);
    localStorage.removeItem(STORAGE_KEY_INTERVIEW_TEMPLATES);
    localStorage.removeItem(STORAGE_KEY_CLEAR_REV);
    setCurrentUserId(null);
    setToast('Data akun, peserta, batch, dan Database Induk dikembalikan ke kondisi awal.');
  }

  if (!currentUser) {
    return (
      <>
        <LoginView
          initialMode={loginPageMode}
          accounts={accounts}
          pelantikanDate={pelantikanDate}
          appSettings={appSettings}
          sessionNotice={sessionNotice}
          onDismissSessionNotice={() => setSessionNotice(null)}
          onLoginSuccess={handleLoginSuccess}
          onRegisterGudep={handleRegisterGudep}
          onOpenVerify={() => {
            setVerifyInitialCode('');
            setVerifyModalOpen(true);
          }}
        />
        <VerifyCertificateModal
          open={verifyModalOpen}
          onClose={() => {
            setVerifyModalOpen(false);
            setVerifyInitialCode('');
          }}
          initialCode={verifyInitialCode}
          localParticipants={[]}
          appName={appSettings.appName}
        />
        {toast && (
          <div
            role="status"
            className="no-print fixed bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 px-4 py-3 bg-[#231A16] text-white text-xs font-medium shadow-lg border border-white/10 rounded-xl sm:max-w-sm"
          >
            {toast}
          </div>
        )}
      </>
    );
  }

  const mobileBottomTabIds: NavTab[] =
    role === 'gudep'
      ? ['beranda', 'peserta', 'dokumen', 'sop']
      : role === 'pelatih_pusdik'
        ? ['beranda', 'peserta', 'sop', 'jadwal']
        : role === 'kwarran'
          ? ['beranda', 'peserta', 'rekap', 'sop']
          : ['beranda', 'peserta', 'rekap', 'database'];

  const mobileBottomLabel = (id: NavTab) => {
    switch (id) {
      case 'beranda':
        return 'Beranda';
      case 'peserta':
        return 'Peserta';
      case 'rekap':
        return 'Rekap';
      case 'database':
        return 'Induk';
      case 'dokumen':
        return 'Cetak';
      case 'sop':
        return 'SOP';
      default:
        return NAV_ITEMS.find((n) => n.id === id)?.label || id;
    }
  };

  const berandaItem = visibleNav.find((item) => item.id === 'beranda');
  const visibleNavGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.itemIds
      .map((id) => visibleNav.find((item) => item.id === id))
      .filter((item): item is (typeof NAV_ITEMS)[number] => Boolean(item)),
  })).filter((group) => group.items.length > 0);

  const toggleNavGroup = (groupId: NavGroupId) => {
    setOpenNavGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const getNavItemBadge = (id: NavTab) => {
    if (id === 'akun' && pendingGudepCount > 0) return pendingGudepCount;
    if (
      id === 'database' &&
      (role === 'super_admin' || role === 'admin_kwarcab') &&
      pendingDuplicateCount > 0
    ) {
      return pendingDuplicateCount;
    }
    return 0;
  };

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#231A16] text-stone-100">
      <div className="px-4 py-4 border-b border-white/10 flex items-center gap-3">
        <img
          src={appSettings.logoUrl}
          alt={`Logo ${appSettings.appName}`}
          referrerPolicy="no-referrer"
          className="w-9 h-9 rounded-xl object-cover border border-amber-300/45 bg-[#FAF6EB] shrink-0"
        />
        <div className="min-w-0 pr-6 lg:pr-0">
          <div className="text-[15px] font-bold tracking-tight font-display text-white truncate">
            {appSettings.appName}
          </div>
          <div className="text-[11px] text-stone-300/90 mt-0.5 leading-snug truncate">
            {appSettings.organizationShortName}
          </div>
        </div>
      </div>

      <div className="px-3 py-3 border-b border-white/10">
        <div className="px-3 py-2 rounded-xl bg-[#3B2E28]/85 border border-amber-300/20 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-200/85">
              Batch Aktif
            </div>
            <div className="text-sm font-bold font-mono tracking-tight text-white tabular-nums truncate mt-0.5">
              {activeBatch ? activeBatch.batchCode : 'Belum Aktif'}
            </div>
          </div>
          <Layers className="w-4 h-4 text-amber-300/85 shrink-0" />
        </div>
      </div>

      <nav className="flex-1 px-3 py-3 space-y-2 overflow-y-auto" aria-label="Menu utama">
        {berandaItem && (() => {
          const Icon = berandaItem.icon;
          const active = activeTab === berandaItem.id;
          return (
            <button
              type="button"
              onClick={() => handleNavigate(berandaItem.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#3B2E28] text-amber-200 shadow-xs'
                  : 'text-stone-200 hover:bg-white/6 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{berandaItem.label}</span>
            </button>
          );
        })()}

        <div className="space-y-1.5 pt-0.5">
          {visibleNavGroups.map((group) => {
            const isOpen = openNavGroups[group.id];
            const groupBadgeCount = group.items.reduce(
              (sum, item) => sum + getNavItemBadge(item.id),
              0
            );
            const hasActiveChild = group.items.some((item) => item.id === activeTab);

            return (
              <div key={group.id} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => toggleNavGroup(group.id)}
                  aria-expanded={isOpen}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-[10px] font-semibold uppercase tracking-[0.11em] transition-colors cursor-pointer ${
                    hasActiveChild && !isOpen
                      ? 'text-amber-200 bg-white/6'
                      : 'text-stone-400 hover:text-stone-200 hover:bg-white/5'
                  }`}
                >
                  <span className="truncate">{group.label}</span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {!isOpen && groupBadgeCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-300/20 text-amber-200 font-mono text-[10px] leading-none tabular-nums">
                        {groupBadgeCount}
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isOpen ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </span>
                </button>

                {isOpen && (
                  <div className="ml-3 pl-2.5 border-l border-white/10 space-y-0.5 py-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      const badgeCount = getNavItemBadge(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavigate(item.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-[#3B2E28] text-amber-200 shadow-xs'
                              : 'text-stone-300 hover:bg-white/6 hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon className="w-4 h-4 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {badgeCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-300/20 text-amber-200 font-mono text-[10px] leading-none font-semibold tabular-nums">
                              {badgeCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="pt-2.5 mt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setVerifyInitialCode('');
              setVerifyModalOpen(true);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-amber-200 bg-amber-300/8 hover:bg-amber-300/14 hover:text-amber-100 border border-amber-300/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-4 h-4 shrink-0" />
            <span className="truncate">Verifikasi QR</span>
          </button>
        </div>
      </nav>

      {/* Account Footer */}
      <div className="p-3.5 border-t border-white/10 space-y-2 bg-[#1B1310]">
        <div className="px-0.5 space-y-0.5">
          <div className="text-[10px] uppercase tracking-[0.08em] text-stone-400">Akun Aktif</div>
          <div className="text-xs font-semibold text-white truncate">
            {currentUser.namaPangkalan || currentUser.nama}
          </div>
          <div className="text-[11px] text-stone-400 truncate">
            {ROLE_MAP[currentUser.role].name}
            {currentUser.role === 'gudep' && (
              <span>
                {' '}
                ·{' '}
                {currentUser.status === 'disetujui'
                  ? 'Aktif'
                  : currentUser.status === 'menunggu'
                    ? 'Menunggu'
                    : 'Ditolak'}
              </span>
            )}
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-white bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar
        </button>

        {role === 'super_admin' && (
          <div className="grid grid-cols-1 gap-1.5 pt-0.5">
            <button
              onClick={() => setClearSampleModalOpen(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] text-red-200 hover:text-white border border-red-400/25 hover:bg-red-950/60 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3 shrink-0" />
              Hapus Data Contoh
            </button>

            <button
              onClick={handleResetDemoData}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] text-stone-400 hover:text-white border border-white/10 hover:bg-white/5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              Reset Simulasi
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F4F1] text-[#1C1917]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl relative z-10 rounded-r-2xl overflow-hidden">
            {sidebarContent}
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-3 text-stone-300 hover:text-white p-2 rounded-xl hover:bg-white/10 cursor-pointer"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className="flex-1 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Translucent Top Bar */}
        <header className="no-print sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 bg-white/90 backdrop-blur-md border-b border-stone-200/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={appSettings.logoUrl}
              alt={`Logo ${appSettings.appName}`}
              referrerPolicy="no-referrer"
              className="lg:hidden w-7 h-7 rounded-lg object-cover border border-stone-200 bg-[#FAF6EB] shrink-0"
            />
            <div className="text-sm font-medium text-stone-500 truncate whitespace-nowrap">
              <span className="hidden sm:inline">{appSettings.appName}</span>
              <span className="hidden sm:inline mx-2 text-stone-300">/</span>
              <span className="text-stone-900 font-semibold">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeBatch && (
              <span className="hidden md:inline font-mono text-[11px] text-stone-600 border border-stone-200 bg-stone-50 px-2.5 py-1 rounded-lg whitespace-nowrap">
                {activeBatch.batchCode}
              </span>
            )}
            <span className="hidden sm:inline text-xs text-stone-600 whitespace-nowrap max-w-[180px] truncate">
              {currentUser.namaPangkalan || currentUser.nama}
            </span>
            <button
              type="button"
              onClick={() => {
                setVerifyInitialCode('');
                setVerifyModalOpen(true);
              }}
              aria-label="Scan verifikasi keaslian sertifikat"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold border border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Verifikasi QR</span>
            </button>
            {(role === 'gudep' || role === 'admin_kwarcab' || role === 'super_admin') && (
              <button
                type="button"
                disabled={registrationLock.registrationClosed}
                onClick={handleOpenRegister}
                className={`px-3 sm:px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  registrationLock.registrationClosed
                    ? 'bg-stone-200 text-stone-500 cursor-not-allowed'
                    : 'bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer'
                }`}
              >
                {registrationLock.registrationClosed ? (
                  <>
                    <span className="sm:hidden">Tutup</span>
                    <span className="hidden sm:inline">Pendaftaran Ditutup</span>
                  </>
                ) : (
                  <>
                    <span className="sm:hidden">+ Daftar</span>
                    <span className="hidden sm:inline">Daftar Peserta</span>
                  </>
                )}
              </button>
            )}
          </div>
        </header>

        {/* Email verification banner for bootstrapped Super Admin */}
        {fbEmailUnverified && (
          <div className="no-print px-4 sm:px-6 lg:px-8 py-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Verifikasi Email Super Admin:</strong> Buka tautan verifikasi yang dikirim ke{' '}
              <span className="font-mono">{auth.currentUser?.email}</span> agar hak akses penuh
              Cloud Firestore aktif di semua perangkat.
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={resendingVerify}
                onClick={async () => {
                  setResendingVerify(true);
                  try {
                    await resendFirebaseVerificationEmail();
                    setToast('Email verifikasi berhasil dikirim ulang. Periksa kotak masuk/spam.');
                  } catch {
                    setToast('Gagal mengirim ulang email verifikasi. Coba beberapa saat lagi.');
                  } finally {
                    setResendingVerify(false);
                  }
                }}
                className="font-semibold text-amber-900 underline cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {resendingVerify ? 'Mengirim...' : 'Kirim Ulang Verifikasi'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await auth.currentUser?.reload();
                  if (auth.currentUser?.emailVerified) {
                    setFbEmailUnverified(false);
                    setToast('Email terverifikasi. Muat ulang halaman untuk akses admin penuh.');
                  } else {
                    setToast('Email belum terverifikasi. Klik tautan di email Anda terlebih dahulu.');
                  }
                }}
                className="font-semibold text-amber-900 underline cursor-pointer whitespace-nowrap"
              >
                Cek Status
              </button>
            </div>
          </div>
        )}

        {/* Pending Gudep Approval Banner */}
        {isUnapprovedGudep && (
          <div className="no-print px-4 sm:px-6 lg:px-8 py-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Status Akun Gudep:</strong>{' '}
              {currentUser.status === 'menunggu'
                ? 'Menunggu persetujuan Admin Kwarcab. Pendaftaran calon Pramuka Garuda akan terbuka setelah disetujui.'
                : `Akun ditolak${currentUser.rejectionNote ? ` — ${currentUser.rejectionNote}` : ''}.`}
            </span>
            <button
              onClick={handleLogout}
              className="font-semibold text-amber-900 underline cursor-pointer whitespace-nowrap"
            >
              Keluar
            </button>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 px-4 py-5 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto">
          {activeTab === 'beranda' && (
            <DashboardView
              role={role}
              participants={dashboardParticipants}
              stages={stages}
              scopeText={dashboardScopeText}
              appSettings={appSettings}
              onNavigate={handleNavigate}
              onOpenRegister={handleOpenRegister}
              onSelectParticipant={(p) => {
                setDrawerInitialTab(undefined);
                setSelectedParticipant(p);
              }}
              onViewFiles={(p) => {
                setDrawerInitialTab('admin');
                setSelectedParticipant(p);
              }}
              onOpenVerify={() => {
                setVerifyInitialCode('');
                setVerifyModalOpen(true);
              }}
            />
          )}

          {activeTab === 'skenario' && (
            <ScenarioView stages={stages} onNavigate={handleNavigate} />
          )}

          {activeTab === 'akun' && (
            <AccountsView
              currentUser={currentUser}
              accounts={accounts}
              participants={participants}
              staffInvites={staffInvites}
              onCreateAccount={handleCreateNonGudepAccount}
              onCreateStaffInvite={handleCreateStaffInvite}
              onDeleteStaffInvite={handleDeleteStaffInvite}
              onUpdateAccountStatus={handleUpdateAccountStatus}
              onUpdateAccountRole={handleUpdateAccountRole}
              onUpdateTrainerGolongan={handleUpdateTrainerGolongan}
              onRequestClearSampleData={
                role === 'super_admin' ? () => setClearSampleModalOpen(true) : undefined
              }
            />
          )}

          {activeTab === 'batch' && role === 'super_admin' && (
            <BatchDatabaseView
              batches={batches}
              participations={garudaParticipations}
              createdByName={currentUser.nama}
              onCreateBatch={handleCreateBatch}
              onCreateYearBatches={handleCreateYearBatches}
              onActivateBatch={handleActivateBatch}
              onUpdateBatch={handleUpdateBatch}
              onToggleRegistrationClosed={handleToggleBatchRegistration}
              onArchiveBatch={handleArchiveBatch}
              onDeleteDraftBatch={handleDeleteDraftBatch}
              onOpenInDatabase={handleOpenBatchInDatabase}
            />
          )}

          {activeTab === 'jadwal' && (
            <TimelineView
              role={role}
              stages={stages}
              onUpdateStage={handleUpdateStage}
            />
          )}

          {activeTab === 'sop' && <SopView />}

          {activeTab === 'peserta' && (
            <ParticipantsView
              role={role}
              scopeText={scopeText}
              participants={scopedParticipants}
              accounts={accounts}
              registrationLock={registrationLock}
              onOpenRegister={handleOpenRegister}
              onSelectParticipant={(p) => {
                setDrawerInitialTab(undefined);
                setSelectedParticipant(p);
              }}
              onViewFiles={(p) => {
                setDrawerInitialTab('admin');
                setSelectedParticipant(p);
              }}
              onPrintDocument={handlePrintDocument}
              onAssignAssessor={handleAssignAssessor}
              onToggleRegistrationClosed={handleToggleRegistrationClosed}
              onToggleValidationClosed={handleToggleValidationClosed}
              onToggleDataFinalized={handleToggleDataFinalized}
              onDistributeAdminRandom={handleDistributeAdminRandom}
              onUpdateParticipantAdminFields={handleUpdateParticipantAdminFields}
              onBulkApplyPelantikanNumbers={handleBulkApplyPelantikanNumbers}
              onEditParticipant={(p) => setEditingGudepParticipant(p)}
              onOpenBaValidasi={(record) =>
                setBaValidasiModalState({ open: true, record: record || null })
              }
              onOpenReceiptPdf={(p) =>
                setReceiptModalState({ participant: p, justRegistered: false })
              }
              ownGudepBaValidasi={ownGudepBaValidasi}
              gudepValidations={gudepValidations}
              onUnlockGudepValidation={handleUnlockGudepValidation}
              activeBatchCodeLabel={activeBatch?.batchCode}
            />
          )}

          {activeTab === 'database' &&
            role !== 'gudep' &&
            role !== 'kwarran' &&
            role !== 'pelatih_pusdik' && (
            <MasterDatabaseView
              currentUser={currentUser}
              masters={scopedMasterDb.masters}
              participations={scopedMasterDb.participations}
              duplicateReports={duplicateReports}
              auditLogs={auditLogs}
              batches={visibleBatches}
              initialBatchFilter={isAdminRole ? databaseBatchFilter : activeBatchId || 'semua'}
              onVerifyMaster={handleVerifyMaster}
              onUpdateMaster={handleUpdateMaster}
              onEnrollParticipation={handleEnrollParticipation}
              onMergeDuplicate={handleMergeDuplicate}
              onResolveDuplicate={handleResolveDuplicate}
              onRescanDuplicates={handleRescanDuplicates}
              onLogExport={handleLogExport}
            />
          )}

          {activeTab === 'rekap' && (
            <KwarranRecapView
              role={role}
              activeUserName={currentUser.nama}
              activeKwarran={effectiveKwarran}
              participants={scopedParticipants}
              customTemplates={interviewTemplates}
              onApplyInterviewImports={handleApplyInterviewImports}
              onUploadCustomTemplate={handleUploadCustomTemplate}
              onResetCustomTemplate={handleResetCustomTemplate}
            />
          )}

          {activeTab === 'dokumen' && (
            <DocumentsView
              participants={scopedParticipants}
              initialParticipantId={printTarget?.id}
              initialDocType={printTarget?.docType}
              appSettings={appSettings}
              pelantikanDate={pelantikanDate}
              onOpenVerify={() => {
                setVerifyInitialCode('');
                setVerifyModalOpen(true);
              }}
              canBulkPrintCerts={role === 'super_admin' || role === 'admin_kwarcab'}
              canSyncPublicQr={role === 'super_admin' || role === 'admin_kwarcab'}
              onSyncPublicQr={async () => {
                try {
                  const res = await bulkSyncCertificateVerificationsInFirestore(participants);
                  if (res.failed > 0) {
                    setToast(
                      `Sinkronisasi QR selesai sebagian: ${res.synced} berhasil, ${res.failed} gagal.`
                    );
                  } else if (res.synced === 0) {
                    setToast('Belum ada peserta berstatus Lulus / Tervalidasi / Dilantik untuk disinkronkan.');
                  } else {
                    setToast(
                      `${res.synced} QR verifikasi sertifikat berhasil disinkronkan ke server publik.`
                    );
                  }
                } catch (err) {
                  setToast(
                    err instanceof Error
                      ? `Gagal menyinkronkan QR verifikasi: ${err.message}`
                      : 'Gagal menyinkronkan QR verifikasi sertifikat.'
                  );
                }
              }}
            />
          )}

          {activeTab === 'pengaturan' && role === 'super_admin' && (
            <AppSettingsView
              settings={appSettings}
              adminName={currentUser.nama}
              onSave={handleSaveAppSettings}
              onResetAll={handleResetAppSettings}
            />
          )}
        </main>

        <footer className="no-print px-4 sm:px-6 lg:px-8 pt-4 pb-24 lg:py-4 border-t border-stone-200/80 bg-white/80 text-xs text-stone-500 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
          <span>{appSettings.footerText}</span>
          <span>Data tersinkronisasi realtime melalui Cloud Firestore.</span>
        </footer>
      </div>

      {/* Mobile Bottom Navigation Bar (thumb-friendly, role-aware) */}
      <nav
        aria-label="Navigasi bawah seluler"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200/90 pb-safe shadow-[0_-2px_10px_rgba(28,25,23,0.04)]"
      >
        <div className="grid grid-cols-5 h-14">
          {mobileBottomTabIds.map((tabId) => {
            const navDef = NAV_ITEMS.find((n) => n.id === tabId);
            if (!navDef) return null;
            const Icon = navDef.icon;
            const active = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => handleNavigate(tabId)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#231A16]' : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                <span
                  className={`flex items-center justify-center w-8 h-6 rounded-full transition-colors ${
                    active ? 'bg-amber-100 text-[#231A16]' : ''
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="truncate max-w-full px-0.5">{mobileBottomLabel(tabId)}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-stone-500 hover:text-stone-800 cursor-pointer relative"
            aria-label="Buka menu lainnya"
          >
            <span className="flex items-center justify-center w-8 h-6 rounded-full">
              <Menu className="w-4 h-4" />
            </span>
            <span>Menu</span>
            {(pendingGudepCount > 0 || pendingDuplicateCount > 0) &&
              (role === 'super_admin' || role === 'admin_kwarcab') && (
                <span className="absolute top-2 right-[28%] w-2 h-2 rounded-full bg-amber-600" />
              )}
          </button>
        </div>
      </nav>

      {/* Participant Registration Modal */}
      {registerOpen && (
        <RegisterModal
          currentUser={currentUser}
          pelantikanDate={pelantikanDate}
          activeBatch={activeBatch}
          defaultKwarran={effectiveKwarran}
          nextSequenceNumber={activeBatchParticipants.length + 1}
          existingParticipants={activeBatchParticipants}
          garudaMasters={garudaMasters}
          onClose={() => setRegisterOpen(false)}
          onCreate={handleCreateParticipant}
        />
      )}

      {/* Assessment & Workflow Drawer */}
      {selectedParticipant && (
        <AssessmentDrawer
          participant={selectedParticipant}
          role={role}
          currentUserName={currentUser.nama}
          accounts={accounts}
          initialTab={drawerInitialTab}
          onClose={() => {
            setDrawerInitialTab(undefined);
            setSelectedParticipant(null);
          }}
          onUpdate={handleUpdateParticipant}
          onPrintDocument={handlePrintDocument}
        />
      )}

      {/* Gudep Edit Participant Biodata Modal */}
      {editingGudepParticipant && role === 'gudep' && (
        <EditParticipantModal
          participant={editingGudepParticipant}
          pelantikanDate={pelantikanDate}
          onClose={() => setEditingGudepParticipant(null)}
          onSave={handleSaveGudepBiodata}
        />
      )}

      {/* BA Validasi Data Peserta Modal (Gudep & Admin Kwarcab) */}
      {baValidasiModalState.open && (
        <BaValidasiModal
          existingRecord={baValidasiModalState.record}
          previewMeta={
            role === 'gudep'
              ? {
                  nomorBa: `BA-VAL/${activeBatch?.batchCode || new Date().getFullYear()}/${(
                    currentUser.kwarran ||
                    scopedParticipants[0]?.kwarran ||
                    'BOJONEGORO'
                  )
                    .toUpperCase()
                    .replace(/[^A-Z0-9]+/g, '')}-${(
                    currentUser.gudepNomor ||
                    scopedParticipants[0]?.gudepNomor ||
                    '00.000'
                  )
                    .toUpperCase()
                    .replace(/[^A-Z0-9.]+/g, '')}`,
                  batchCode: activeBatch?.batchCode,
                  kwarran: currentUser.kwarran || scopedParticipants[0]?.kwarran || 'Bojonegoro',
                  gudepNomor: currentUser.gudepNomor || scopedParticipants[0]?.gudepNomor || '-',
                  namaPangkalan:
                    currentUser.namaPangkalan ||
                    scopedParticipants[0]?.namaPangkalan ||
                    currentUser.nama,
                  printedByName: currentUser.nama,
                  participants: scopedParticipants,
                }
              : undefined
          }
          appSettings={appSettings}
          isAdminViewing={role === 'admin_kwarcab' || role === 'super_admin'}
          onConfirmSealAndLock={role === 'gudep' ? handleSealGudepBaValidasi : undefined}
          onUnlockByAdmin={
            role === 'admin_kwarcab' || role === 'super_admin'
              ? handleUnlockGudepValidation
              : undefined
          }
          onClose={() => setBaValidasiModalState({ open: false, record: null })}
        />
      )}

      {/* Gudep Participant Registration Receipt PDF Modal */}
      {receiptModalState && (
        <ParticipantReceiptModal
          participant={receiptModalState.participant}
          appSettings={appSettings}
          justRegistered={receiptModalState.justRegistered}
          onRegisterAnother={
            role === 'gudep' && !registrationLock.registrationClosed
              ? () => {
                  setReceiptModalState(null);
                  handleOpenRegister();
                }
              : undefined
          }
          onClose={() => setReceiptModalState(null)}
        />
      )}

      {/* Confirm Clear Sample Data Modal (Super Admin only) */}
      {clearSampleModalOpen && role === 'super_admin' && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Kosongkan Semua Data Contoh?
                </h3>
                <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                  Tindakan ini akan menghapus seluruh data peserta simulasi, profil induk contoh (
                  <span className="font-mono">garudaMaster</span>), riwayat partisipasi contoh (
                  <span className="font-mono">garudaParticipation</span>), antrean duplikat, serta
                  seluruh akun contoh selain akun Super Admin yang sedang aktif.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClearSampleModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 space-y-1.5">
              <div>
                Akun Super Admin <strong>{currentUser.username}</strong> tetap dipertahankan agar
                Anda dapat langsung membuat akun resmi dan menginput data asli.
              </div>
              {!auth.currentUser && (
                <div className="font-medium text-red-800">
                  Perhatian: sesi Google belum aktif. Masuk menggunakan Akun Google terlebih dahulu
                  agar penghapusan berlaku realtime di semua akun dan perangkat lain.
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClearSampleModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleClearAllSampleData}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-red-700 text-white hover:bg-red-800 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Ya, Kosongkan Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Idle Session Timeout Warning Modal */}
      {idleCountdownSec !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="idle-timeout-title"
          className="no-print fixed inset-0 z-[70] bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-stone-200 rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5 text-amber-800" />
              </div>
              <div>
                <h3 id="idle-timeout-title" className="text-base font-bold text-stone-900">
                  Sesi Akan Ditutup Otomatis
                </h3>
                <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                  Tidak ada aktivitas terdeteksi. Demi keamanan akun, aplikasi akan keluar otomatis
                  dalam{' '}
                  <strong className="font-mono text-amber-900 tabular-nums">
                    {idleCountdownSec} detik
                  </strong>
                  .
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleLogout}
                className="px-3.5 py-2 rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Keluar Sekarang
              </button>
              <button
                type="button"
                onClick={resetIdleActivity}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer"
              >
                Lanjutkan Sesi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Certificate QR Verification Modal (available on all accounts) */}
      <VerifyCertificateModal
        open={verifyModalOpen}
        onClose={() => {
          setVerifyModalOpen(false);
          setVerifyInitialCode('');
        }}
        initialCode={verifyInitialCode}
        localParticipants={scopedParticipants}
        appName={appSettings.appName}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-20 lg:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 px-4 py-3 bg-[#231A16] text-white text-xs font-medium shadow-lg border border-white/10 rounded-xl sm:max-w-sm"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
