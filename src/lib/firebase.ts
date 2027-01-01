import { getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  deleteDoc,
  deleteField,
  getDoc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  collection,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AppSettings,
  AuditLogEntry,
  CustomInterviewTemplatesMap,
  DuplicateReport,
  GarudaMaster,
  GarudaParticipation,
  GudepBaValidasiRecord,
  Participant,
  RegistrationLockState,
  ScheduleStage,
  SelectionBatch,
  StaffInvite,
  UserAccount,
} from '../types';
import {
  buildVerificationRecordFromParticipant,
  normalizeCertificateVerifyKey,
  type CertificateVerificationRecord,
} from './certificateVerify';

const app = getApps().find((a) => a.name === '[DEFAULT]') || initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

// Secondary Firebase app used solely to create staff Email/Password accounts
// without signing out the active Super Admin session.
function getSecondaryAuth() {
  const secondary =
    getApps().find((a) => a.name === 'AccountCreator') ||
    initializeApp(firebaseConfig, 'AccountCreator');
  return getAuth(secondary);
}

export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'um.sukosewu@gmail.com',
  'pusdiklatcabkendalisada@gmail.com',
] as const;

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const lower = email.trim().toLowerCase();
  return (BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(lower);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return `Domain ${window.location.hostname} belum diizinkan untuk Google Sign-In. Tambahkan domain ini di Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai. Silakan coba lagi.';
    case 'auth/popup-blocked':
      return 'Pop-up login Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba lagi.';
    case 'auth/cancelled-popup-request':
      return 'Permintaan login Google dibatalkan. Silakan klik tombol masuk sekali lagi.';
    case 'auth/operation-not-allowed':
      return 'Metode login ini belum diaktifkan di Firebase Console.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Akun tidak ditemukan atau kredensial tidak sesuai.';
    case 'auth/email-already-in-use':
      return 'Email tersebut sudah terdaftar di Firebase Auth.';
    case 'auth/weak-password':
      return 'Kata sandi minimal 6 karakter.';
    case 'auth/invalid-email':
      return 'Format email tidak valid.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan login. Tunggu beberapa menit lalu coba lagi.';
    case 'auth/network-request-failed':
      return 'Gagal terhubung ke server. Periksa koneksi internet Anda.';
    default:
      return error instanceof Error ? error.message : 'Autentikasi gagal. Silakan coba lagi.';
  }
}

export async function signInFirebaseWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInFirebaseWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function registerFirebaseWithEmail(email: string, password: string): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  try {
    await sendEmailVerification(cred.user);
  } catch {
    // Email verification send failure should not block profile creation
  }
  return cred.user;
}

export async function resendFirebaseVerificationEmail(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Tidak ada sesi akun aktif.');
  await sendEmailVerification(user);
}

export async function sendFirebasePasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutFirebase() {
  await signOut(auth);
}

export function isFirebaseAuthConnected(): boolean {
  return Boolean(auth.currentUser);
}

function clampStr(val: string | undefined, max: number, fallback = ''): string {
  const raw = (val ?? '').trim();
  const s = raw.length > 0 ? raw : fallback.trim();
  return s.length > max ? s.slice(0, max) : s;
}

function clampMinStr(val: string | undefined, min: number, max: number, fallback: string): string {
  const s = clampStr(val, max, fallback);
  if (s.length >= min) return s;
  const fb = fallback.trim();
  return fb.length >= min ? fb.slice(0, max) : s.padEnd(min, '0').slice(0, max);
}

function ensureDateStr(val: string | undefined, fallback?: string): string {
  const s = (val ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (fallback && /^\d{4}-\d{2}-\d{2}$/.test(fallback)) return fallback;
  return new Date().toISOString().slice(0, 10);
}

function isNotFoundFirestoreError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'not-found'
  );
}

/**
 * Sinkronisasi data Database Induk lokal ke Cloud Firestore (batch <= 10 dok per panggilan atau bertahap)
 * dengan memastikan setiap dokumen memenuhi batasan schema firebase-blueprint.json.
 */
export async function syncMasterDatabaseToFirestore(payload: {
  masters: GarudaMaster[];
  participations: GarudaParticipation[];
  duplicates: DuplicateReport[];
  auditLogs: AuditLogEntry[];
  batches?: SelectionBatch[];
}): Promise<{ syncedMasters: number; syncedParticipations: number; syncedReports: number; syncedLogs: number; syncedBatches: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu untuk sinkronisasi Firestore.');
  }

  try {
    // 0. Sync selectionBatches (Batch 1 & Batch 2 per year)
    const batchList = payload.batches || [];
    if (batchList.length > 0) {
      const bChunks = chunkArray(batchList, 200);
      for (const chunk of bChunks) {
        const batch = writeBatch(db);
        for (const sb of chunk) {
          const ref = doc(db, 'selectionBatches', sb.id);
          batch.set(ref, {
            id: clampStr(sb.id, 128),
            batchCode: clampStr(sb.batchCode, 24),
            tahun: sb.tahun,
            batchNumber: sb.batchNumber,
            namaBatch: clampStr(sb.namaBatch, 100),
            tanggalMulaiDaftar: clampStr(sb.tanggalMulaiDaftar, 10),
            tanggalTutupDaftar: clampStr(sb.tanggalTutupDaftar, 10),
            tanggalPelantikan: clampStr(sb.tanggalPelantikan, 10),
            ...(sb.skNomorPrefix ? { skNomorPrefix: clampStr(sb.skNomorPrefix, 80) } : {}),
            ...(sb.catatan ? { catatan: clampStr(sb.catatan, 300) } : {}),
            status: sb.status,
            registrationClosed: Boolean(sb.registrationClosed),
            dataFinalized: Boolean(sb.dataFinalized),
            ownerUid: uid,
            createdByName: clampStr(sb.createdByName, 120, 'Super Admin'),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    }

    // 1. Sync garudaMaster first so exists() checks on garudaParticipation pass
    const masterChunks = chunkArray(payload.masters, 200);
    for (const chunk of masterChunks) {
      const batch = writeBatch(db);
      for (const m of chunk) {
        const ref = doc(db, 'garudaMaster', m.id);
        batch.set(ref, {
          id: clampStr(m.id, 128),
          idInduk: clampStr(m.idInduk, 40),
          namaLengkap: clampStr(m.namaLengkap, 120),
          namaNormalized: clampStr(m.namaNormalized, 120),
          gender: m.gender,
          tempatLahir: clampStr(m.tempatLahir, 80, 'Bojonegoro'),
          tanggalLahir: clampStr(m.tanggalLahir, 10),
          ntaKta: clampStr(m.ntaKta, 40),
          kwarranAsal: clampStr(m.kwarranAsal, 64),
          gudepAsalNomor: clampStr(m.gudepAsalNomor, 40),
          namaPangkalanAsal: clampStr(m.namaPangkalanAsal, 140),
          verificationStatus: m.verificationStatus,
          ...(m.mergedIntoMasterId ? { mergedIntoMasterId: clampStr(m.mergedIntoMasterId, 128) } : {}),
          ownerUid: uid,
          createdByName: clampStr(m.createdByName, 120, 'Admin Kwarcab'),
          ...(m.verifiedByName ? { verifiedByName: clampStr(m.verifiedByName, 120) } : {}),
          ...(m.verifiedAt ? { verifiedAt: clampStr(m.verifiedAt, 32) } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    // 2. Sync garudaParticipation
    const partChunks = chunkArray(payload.participations, 200);
    for (const chunk of partChunks) {
      const batch = writeBatch(db);
      for (const p of chunk) {
        const ref = doc(db, 'garudaParticipation', p.id);
        batch.set(ref, {
          id: clampStr(p.id, 128),
          masterId: clampStr(p.masterId, 128),
          idInduk: clampStr(p.idInduk, 40),
          tahunSeleksi: p.tahunSeleksi,
          periodeLabel: clampStr(p.periodeLabel, 64),
          ...(p.batchId ? { batchId: clampStr(p.batchId, 64) } : {}),
          ...(p.batchCode ? { batchCode: clampStr(p.batchCode, 24) } : {}),
          ...(p.batchNumber === 1 || p.batchNumber === 2 ? { batchNumber: p.batchNumber } : {}),
          noRegistrasi: clampStr(p.noRegistrasi, 40),
          golongan: p.golongan,
          kwarran: clampStr(p.kwarran, 64),
          gudepNomor: clampStr(p.gudepNomor, 40),
          namaPangkalan: clampStr(p.namaPangkalan, 140),
          namaPembina: clampStr(p.namaPembina, 120, '-'),
          tanggalDaftar: clampStr(p.tanggalDaftar, 10),
          status: p.status,
          ...(typeof p.interviewAverage === 'number' ? { interviewAverage: p.interviewAverage } : {}),
          ...(p.adminReviewer ? { adminReviewer: clampStr(p.adminReviewer, 120) } : {}),
          ...(p.interviewReviewer ? { interviewReviewer: clampStr(p.interviewReviewer, 120) } : {}),
          ...(p.gelarKaryaJudul ? { gelarKaryaJudul: clampStr(p.gelarKaryaJudul, 200) } : {}),
          ...(p.nomorSk ? { nomorSk: clampStr(p.nomorSk, 80) } : {}),
          ...(p.nomorSertifikat ? { nomorSertifikat: clampStr(p.nomorSertifikat, 80) } : {}),
          ...(p.nomorIdPelantikan ? { nomorIdPelantikan: clampStr(p.nomorIdPelantikan, 64) } : {}),
          ...(p.tanggalPelantikan ? { tanggalPelantikan: clampStr(p.tanggalPelantikan, 10) } : {}),
          isArchivedPeriod: Boolean(p.isArchivedPeriod),
          ownerUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    // 3. Sync duplicateReports
    const dupChunks = chunkArray(payload.duplicates, 200);
    for (const chunk of dupChunks) {
      const batch = writeBatch(db);
      for (const r of chunk) {
        const ref = doc(db, 'duplicateReports', r.id);
        batch.set(ref, {
          id: clampStr(r.id, 128),
          primaryMasterId: clampStr(r.primaryMasterId, 128),
          candidateMasterId: clampStr(r.candidateMasterId, 128),
          matchScore: r.matchScore,
          matchReasons: r.matchReasons.slice(0, 10).map((s) => clampStr(s, 120)),
          status: r.status,
          ...(r.resolutionNote ? { resolutionNote: clampStr(r.resolutionNote, 300) } : {}),
          ...(r.resolvedByName ? { resolvedByName: clampStr(r.resolvedByName, 120) } : {}),
          ownerUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    // 4. Write summary audit entry (append-only)
    const auditId = `log-sync-${Date.now()}`;
    const auditBatch = writeBatch(db);
    auditBatch.set(doc(db, 'auditLogs', auditId), {
      id: auditId,
      action: 'SYNC_FIRESTORE',
      entityType: 'system',
      entityId: 'database-induk',
      actorUid: uid,
      actorName: clampStr(auth.currentUser?.displayName || auth.currentUser?.email || 'Admin', 120),
      actorRole: 'admin_kwarcab',
      summary: clampStr(
        `Sinkronisasi Cloud Firestore: ${payload.masters.length} profil induk, ${payload.participations.length} partisipasi, ${payload.duplicates.length} laporan duplikat.`,
        400
      ),
      createdAt: serverTimestamp(),
    });
    await auditBatch.commit();

    return {
      syncedMasters: payload.masters.length,
      syncedParticipations: payload.participations.length,
      syncedReports: payload.duplicates.length,
      syncedLogs: 1,
      syncedBatches: batchList.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'garudaMaster');
  }
}

export async function loadMasterDatabaseCountFromFirestore(): Promise<{
  masters: number;
  participations: number;
  auditLogs: number;
}> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    return { masters: 0, participations: 0, auditLogs: 0 };
  }
  try {
    const [mSnap, pSnap, aSnap] = await Promise.all([
      getDocs(query(collection(db, 'garudaMaster'), where('ownerUid', '==', uid), limit(200))),
      getDocs(query(collection(db, 'garudaParticipation'), where('ownerUid', '==', uid), limit(300))),
      getDocs(query(collection(db, 'auditLogs'), where('actorUid', '==', uid), limit(100))),
    ]);
    return {
      masters: mSnap.size,
      participations: pSnap.size,
      auditLogs: aSnap.size,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'garudaMaster');
  }
}

function timestampToIso(val: unknown, fallback = new Date().toISOString()): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return fallback;
}

export async function getFirebaseUserRoleInfo(): Promise<{
  isAdmin: boolean;
  isStaff: boolean;
  hasProfile: boolean;
  role: UserAccount['role'] | null;
  status: UserAccount['status'] | null;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { isAdmin: false, isStaff: false, hasProfile: false, role: null, status: null };
  }
  if (user.emailVerified && isBootstrappedAdminEmail(user.email)) {
    return {
      isAdmin: true,
      isStaff: true,
      hasProfile: true,
      role: 'super_admin',
      status: 'disetujui',
    };
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists()) {
      return {
        isAdmin: true,
        isStaff: true,
        hasProfile: true,
        role: 'super_admin',
        status: 'disetujui',
      };
    }
  } catch {
    // continue checking users/{uid}
  }
  try {
    const userSnap = await getDocFromServer(doc(db, 'users', user.uid));
    if (userSnap.exists()) {
      const data = userSnap.data();
      const role = data.role as UserAccount['role'];
      const status = data.status as UserAccount['status'];
      const isApproved = status === 'disetujui';
      const isAdmin = isApproved && (role === 'super_admin' || role === 'admin_kwarcab');
      const isStaff =
        isApproved &&
        (role === 'super_admin' ||
          role === 'admin_kwarcab' ||
          role === 'pelatih_pusdik' ||
          role === 'kwarran');
      return { isAdmin, isStaff, hasProfile: true, role, status };
    }
  } catch {
    // profile missing or unreadable
  }
  return { isAdmin: false, isStaff: false, hasProfile: false, role: null, status: null };
}

export async function isFirebaseAdminUser(): Promise<boolean> {
  const info = await getFirebaseUserRoleInfo();
  return info.isAdmin;
}

function buildUserProfilePayload(acc: UserAccount, uid: string) {
  return {
    uid: clampStr(uid, 128),
    nama: clampStr(acc.nama, 120, 'Pengguna SIGARUDA'),
    role: acc.role,
    status: acc.status,
    ...(acc.kwarran ? { kwarran: clampStr(acc.kwarran, 64) } : {}),
    ...(acc.gudepNomor ? { gudepNomor: clampStr(acc.gudepNomor, 40) } : {}),
    ...(acc.namaPangkalan ? { namaPangkalan: clampStr(acc.namaPangkalan, 120) } : {}),
    ...(acc.golonganPenilai ? { golonganPenilai: acc.golonganPenilai } : {}),
    ...(acc.username ? { username: clampStr(acc.username, 64) } : {}),
    ...(acc.createdBy ? { createdBy: acc.createdBy } : {}),
    ...(acc.approvedBy ? { approvedBy: clampStr(acc.approvedBy, 120) } : {}),
    ...(acc.approvedAt ? { approvedAt: clampStr(acc.approvedAt, 32) } : {}),
    ...(acc.rejectionNote ? { rejectionNote: clampStr(acc.rejectionNote, 300) } : {}),
    updatedAt: serverTimestamp(),
  };
}

export async function saveUserProfileToFirestore(
  acc: UserAccount,
  uid: string,
  includePrivateInfo = true
): Promise<void> {
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  await setDoc(ref, {
    ...buildUserProfilePayload(acc, uid),
    createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
  });
  if (includePrivateInfo) {
    await setDoc(doc(db, 'users', uid, 'private', 'info'), {
      uid: clampStr(uid, 128),
      email: clampStr(acc.email, 160),
      ...(acc.noHp ? { noHp: clampStr(acc.noHp, 32) } : {}),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function fetchUserProfileFromFirestore(uid: string): Promise<UserAccount | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  let email = auth.currentUser?.uid === uid ? auth.currentUser.email || '' : '';
  let noHp = '';
  try {
    const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (privSnap.exists()) {
      const priv = privSnap.data();
      email = String(priv.email || email);
      noHp = String(priv.noHp || '');
    }
  } catch {
    // ignore PII read failure if non-owner non-admin
  }
  return {
    id: String(data.uid || snap.id),
    nama: String(data.nama || ''),
    username: String(data.username || (email ? email.split('@')[0] : snap.id)),
    email,
    password: '',
    role: data.role as UserAccount['role'],
    status: data.status as UserAccount['status'],
    kwarran: data.kwarran ? String(data.kwarran) : undefined,
    gudepNomor: data.gudepNomor ? String(data.gudepNomor) : undefined,
    namaPangkalan: data.namaPangkalan ? String(data.namaPangkalan) : undefined,
    golonganPenilai: data.golonganPenilai ? (data.golonganPenilai as UserAccount['golonganPenilai']) : undefined,
    noHp: noHp || undefined,
    createdBy: data.createdBy === 'super_admin' ? 'super_admin' : 'self_register',
    createdAt: timestampToIso(data.createdAt).slice(0, 10),
    approvedBy: data.approvedBy ? String(data.approvedBy) : undefined,
    approvedAt: data.approvedAt ? String(data.approvedAt) : undefined,
    rejectionNote: data.rejectionNote ? String(data.rejectionNote) : undefined,
  };
}

export async function updateUserProfileInFirestore(
  accountId: string,
  updates: Partial<
    Pick<
      UserAccount,
      | 'role'
      | 'status'
      | 'approvedBy'
      | 'approvedAt'
      | 'rejectionNote'
      | 'golonganPenilai'
      | 'nama'
      | 'kwarran'
      | 'gudepNomor'
      | 'namaPangkalan'
    >
  >
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Akun Google/Firebase belum terhubung.');
  }
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.role !== undefined) clean.role = updates.role;
  if (updates.status !== undefined) clean.status = updates.status;
  if (updates.approvedBy !== undefined) clean.approvedBy = clampStr(updates.approvedBy, 120);
  if (updates.approvedAt !== undefined) clean.approvedAt = clampStr(updates.approvedAt, 32);
  if (updates.rejectionNote !== undefined) clean.rejectionNote = clampStr(updates.rejectionNote, 300);
  if (updates.golonganPenilai !== undefined) clean.golonganPenilai = updates.golonganPenilai;
  if (updates.nama !== undefined) clean.nama = clampStr(updates.nama, 120);
  if (updates.kwarran !== undefined) clean.kwarran = clampStr(updates.kwarran, 64);
  if (updates.gudepNomor !== undefined) clean.gudepNomor = clampStr(updates.gudepNomor, 40);
  if (updates.namaPangkalan !== undefined) clean.namaPangkalan = clampStr(updates.namaPangkalan, 120);
  try {
    await updateDoc(doc(db, 'users', accountId), clean);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const detail = err instanceof Error ? err.message : String(err);
    console.error(`Firestore user profile update failed [users/${accountId}]:`, err);
    if (code === 'not-found') {
      const wrapped = new Error(
        'Profil akun ini belum ada di Cloud Firestore (akun contoh atau belum pernah masuk menggunakan Akun Google).'
      );
      (wrapped as Error & { code?: string }).code = 'not-found';
      throw wrapped;
    }
    if (code === 'permission-denied') {
      try {
        const snap = await getDoc(doc(db, 'users', accountId));
        if (!snap.exists()) {
          const wrapped = new Error(
            'Profil akun ini belum ada di Cloud Firestore (akun contoh atau belum pernah masuk menggunakan Akun Google).'
          );
          (wrapped as Error & { code?: string }).code = 'not-found';
          throw wrapped;
        }
      } catch (probeErr) {
        if (
          typeof probeErr === 'object' &&
          probeErr !== null &&
          'code' in probeErr &&
          (probeErr as { code?: unknown }).code === 'not-found'
        ) {
          throw probeErr;
        }
      }
      const roleInfo = await getFirebaseUserRoleInfo();
      const emailInfo = auth.currentUser?.email || 'tanpa email';
      const verifiedInfo = auth.currentUser?.emailVerified ? 'terverifikasi' : 'belum terverifikasi';
      const msg = !roleInfo.isAdmin
        ? `Akun Google yang sedang terhubung (${emailInfo}, ${verifiedInfo}) tidak memiliki izin Admin/Super Admin yang aktif. Silakan keluar lalu masuk kembali dengan akun Admin.`
        : `Izin ditolak oleh Cloud Firestore saat memperbarui akun ini (${emailInfo}). Pastikan aturan keamanan sudah diperbarui lalu coba lagi.`;
      const wrapped = new Error(msg);
      (wrapped as Error & { code?: string }).code = 'permission-denied';
      throw wrapped;
    }
    const wrapped = new Error(
      `Gagal memperbarui profil akun${code ? ` (${code})` : ''}: ${detail}`
    );
    if (code) (wrapped as Error & { code?: string }).code = code;
    throw wrapped;
  }
}

export async function deleteUserProfileFromFirestore(accountId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await deleteDoc(doc(db, 'users', accountId, 'private', 'info')).catch(() => undefined);
    await deleteDoc(doc(db, 'users', accountId));
  } catch (err) {
    console.warn('Firestore user profile delete skipped:', err);
  }
}

// === Staff Gmail Whitelist Invites (Passwordless Google Sign-In Onboarding) ===

export function emailToInviteId(email: string): string {
  const clean = email.trim().toLowerCase();
  const slug = clean
    .replace(/%/g, '_p_')
    .replace(/@/g, '_at_')
    .replace(/\./g, '_dot_')
    .replace(/[^a-z0-9_]/g, '_');
  return `inv_${slug}`.slice(0, 124);
}

export async function createStaffInviteInFirestore(input: {
  email: string;
  nama: string;
  role: StaffInvite['role'];
  kwarran?: string;
  golonganPenilai?: StaffInvite['golonganPenilai'];
  noHp?: string;
  invitedByName: string;
}): Promise<StaffInvite> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Masuk dengan Akun Google Admin terlebih dahulu untuk mendaftarkan email staf.');
  }
  const emailClean = input.email.trim().toLowerCase();
  if (!emailClean || !emailClean.includes('@') || emailClean.length < 5) {
    throw new Error('Masukkan alamat email Google / Gmail yang valid.');
  }
  const id = emailToInviteId(emailClean);
  const payload: Record<string, unknown> = {
    id,
    email: clampStr(emailClean, 160),
    nama: clampStr(input.nama, 120),
    role: input.role,
    claimed: false,
    invitedByName: clampStr(input.invitedByName, 120, 'Admin Kwarcab'),
    invitedByUid: current.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.kwarran) payload.kwarran = clampStr(input.kwarran, 64);
  if (input.role === 'pelatih_pusdik' && input.golonganPenilai) {
    payload.golonganPenilai = input.golonganPenilai;
  }
  if (input.noHp && input.noHp.trim() && input.noHp.trim() !== '-') {
    payload.noHp = clampStr(input.noHp, 32);
  }
  await setDoc(doc(db, 'staffInvites', id), payload);
  const nowIso = new Date().toISOString();
  return {
    id,
    email: emailClean,
    nama: clampStr(input.nama, 120),
    role: input.role,
    kwarran: input.kwarran,
    golonganPenilai: input.role === 'pelatih_pusdik' ? input.golonganPenilai : undefined,
    noHp: input.noHp?.trim() || undefined,
    claimed: false,
    invitedByName: clampStr(input.invitedByName, 120, 'Admin Kwarcab'),
    invitedByUid: current.uid,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function deleteStaffInviteFromFirestore(inviteId: string): Promise<void> {
  if (!auth.currentUser) return;
  await deleteDoc(doc(db, 'staffInvites', inviteId));
}

export async function fetchStaffInviteForCurrentUser(email: string): Promise<StaffInvite | null> {
  if (!auth.currentUser) return null;
  const emailClean = email.trim().toLowerCase();
  const id = emailToInviteId(emailClean);
  const snap = await getDoc(doc(db, 'staffInvites', id));
  if (!snap.exists()) return null;
  const data = snap.data();
  if (Boolean(data.claimed)) return null;
  if (String(data.email || '').toLowerCase() !== emailClean) return null;
  return {
    id: String(data.id || snap.id),
    email: String(data.email || emailClean),
    nama: String(data.nama || ''),
    role: data.role as StaffInvite['role'],
    kwarran: data.kwarran ? String(data.kwarran) : undefined,
    golonganPenilai: data.golonganPenilai
      ? (data.golonganPenilai as StaffInvite['golonganPenilai'])
      : undefined,
    noHp: data.noHp ? String(data.noHp) : undefined,
    claimed: Boolean(data.claimed),
    claimedByUid: data.claimedByUid ? String(data.claimedByUid) : undefined,
    claimedAt: data.claimedAt ? String(data.claimedAt) : undefined,
    invitedByName: String(data.invitedByName || 'Admin Kwarcab'),
    invitedByUid: String(data.invitedByUid || ''),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function claimStaffInviteForCurrentUser(
  invite: StaffInvite,
  fbUser: User
): Promise<UserAccount> {
  const uid = fbUser.uid;
  const emailClean = (fbUser.email || invite.email).trim().toLowerCase();
  const baseUsername = (emailClean.split('@')[0] || uid.slice(0, 8))
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
  const todayStr = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  const userProfilePayload: Record<string, unknown> = {
    uid: clampStr(uid, 128),
    nama: clampStr(invite.nama || fbUser.displayName || baseUsername, 120),
    role: invite.role,
    status: 'disetujui',
    username: clampStr(baseUsername, 64),
    createdBy: 'super_admin',
    approvedBy: clampStr(invite.invitedByName, 120, 'Admin Kwarcab'),
    approvedAt: todayStr,
    inviteId: clampStr(invite.id, 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (invite.kwarran) userProfilePayload.kwarran = clampStr(invite.kwarran, 64);
  if (invite.role === 'pelatih_pusdik' && invite.golonganPenilai) {
    userProfilePayload.golonganPenilai = invite.golonganPenilai;
  }

  const privatePayload: Record<string, unknown> = {
    uid: clampStr(uid, 128),
    email: clampStr(emailClean, 160),
    updatedAt: serverTimestamp(),
  };
  if (invite.noHp && invite.noHp.trim() && invite.noHp.trim() !== '-') {
    privatePayload.noHp = clampStr(invite.noHp, 32);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), userProfilePayload);
  batch.set(doc(db, 'users', uid, 'private', 'info'), privatePayload);
  batch.update(doc(db, 'staffInvites', invite.id), {
    claimed: true,
    claimedByUid: uid,
    claimedAt: nowIso,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  return {
    id: uid,
    nama: String(userProfilePayload.nama),
    username: baseUsername,
    email: emailClean,
    password: '',
    role: invite.role,
    status: 'disetujui',
    kwarran: invite.kwarran,
    golonganPenilai: invite.role === 'pelatih_pusdik' ? invite.golonganPenilai : undefined,
    noHp: invite.noHp,
    createdBy: 'super_admin',
    createdAt: todayStr,
    approvedBy: invite.invitedByName,
    approvedAt: todayStr,
  };
}

/**
 * Membuat akun staf (Admin Kwarcab / Pelatih Pusdik / Kwarran / Super Admin) di
 * Firebase Auth tanpa mengeluarkan sesi Super Admin yang sedang aktif.
 */
export async function createStaffFirebaseAccount(account: UserAccount): Promise<UserAccount> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Silakan login dengan akun admin Firebase terlebih dahulu.');
  }
  const secAuth = getSecondaryAuth();
  try {
    const cred = await createUserWithEmailAndPassword(
      secAuth,
      account.email.trim(),
      account.password
    );
    const newUid = cred.user.uid;
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // optional verification send
    }
    await signOut(secAuth);
    const persisted: UserAccount = {
      ...account,
      id: newUid,
      password: '',
    };
    await saveUserProfileToFirestore(persisted, newUid, true);
    return persisted;
  } catch (err) {
    await signOut(secAuth).catch(() => undefined);
    throw new Error(formatFirebaseAuthError(err));
  }
}

function buildMasterDocPayload(m: GarudaMaster, uid?: string) {
  return {
    id: clampStr(m.id, 128),
    idInduk: clampStr(m.idInduk, 40),
    namaLengkap: clampMinStr(m.namaLengkap, 2, 120, 'Peserta'),
    namaNormalized: clampMinStr(m.namaNormalized || m.namaLengkap, 2, 120, 'peserta'),
    gender: m.gender === 'Putri' ? 'Putri' : 'Putra',
    tempatLahir: clampMinStr(m.tempatLahir, 2, 80, 'Bojonegoro'),
    tanggalLahir: ensureDateStr(m.tanggalLahir, '2010-01-01'),
    ntaKta: clampMinStr(m.ntaKta, 3, 40, '000'),
    kwarranAsal: clampMinStr(m.kwarranAsal, 2, 64, 'Bojonegoro'),
    gudepAsalNomor: clampMinStr(m.gudepAsalNomor, 1, 40, '00'),
    namaPangkalanAsal: clampMinStr(m.namaPangkalanAsal, 2, 140, 'Pangkalan'),
    verificationStatus: m.verificationStatus,
    ...(m.mergedIntoMasterId ? { mergedIntoMasterId: clampStr(m.mergedIntoMasterId, 128) } : {}),
    ...(uid ? { ownerUid: uid } : {}),
    createdByName: clampMinStr(m.createdByName, 1, 120, 'Admin Kwarcab'),
    ...(m.verifiedByName ? { verifiedByName: clampStr(m.verifiedByName, 120) } : {}),
    ...(m.verifiedAt ? { verifiedAt: clampStr(m.verifiedAt, 32) } : {}),
    updatedAt: serverTimestamp(),
  };
}

function buildParticipationDocPayload(p: GarudaParticipation, uid?: string) {
  return {
    id: clampStr(p.id, 128),
    masterId: clampStr(p.masterId, 128),
    idInduk: clampStr(p.idInduk, 40),
    tahunSeleksi: p.tahunSeleksi,
    periodeLabel: clampMinStr(p.periodeLabel, 4, 64, `Periode ${p.tahunSeleksi}`),
    ...(p.batchId ? { batchId: clampStr(p.batchId, 64) } : {}),
    ...(p.batchCode ? { batchCode: clampStr(p.batchCode, 24) } : {}),
    ...(p.batchNumber === 1 || p.batchNumber === 2 ? { batchNumber: p.batchNumber } : {}),
    noRegistrasi: clampMinStr(p.noRegistrasi, 5, 40, `GRD-${p.tahunSeleksi}`),
    golongan: p.golongan,
    kwarran: clampMinStr(p.kwarran, 2, 64, 'Bojonegoro'),
    gudepNomor: clampMinStr(p.gudepNomor, 1, 40, '00'),
    namaPangkalan: clampMinStr(p.namaPangkalan, 2, 140, 'Pangkalan'),
    namaPembina: clampMinStr(p.namaPembina, 1, 120, '-'),
    tanggalDaftar: ensureDateStr(p.tanggalDaftar),
    status: p.status,
    ...(typeof p.interviewAverage === 'number' && Number.isFinite(p.interviewAverage)
      ? { interviewAverage: p.interviewAverage }
      : {}),
    ...(p.adminReviewer ? { adminReviewer: clampStr(p.adminReviewer, 120) } : {}),
    ...(p.interviewReviewer ? { interviewReviewer: clampStr(p.interviewReviewer, 120) } : {}),
    ...(p.gelarKaryaJudul ? { gelarKaryaJudul: clampStr(p.gelarKaryaJudul, 200) } : {}),
    ...(p.nomorSk ? { nomorSk: clampStr(p.nomorSk, 80) } : {}),
    ...(p.nomorSertifikat ? { nomorSertifikat: clampStr(p.nomorSertifikat, 80) } : {}),
    ...(p.nomorIdPelantikan ? { nomorIdPelantikan: clampStr(p.nomorIdPelantikan, 64) } : {}),
    ...(p.sesiPelantikan ? { sesiPelantikan: clampStr(p.sesiPelantikan, 64) } : {}),
    ...(p.tanggalPelantikan && /^\d{4}-\d{2}-\d{2}$/.test(p.tanggalPelantikan)
      ? { tanggalPelantikan: p.tanggalPelantikan }
      : {}),
    isArchivedPeriod: Boolean(p.isArchivedPeriod),
    ...(uid ? { ownerUid: uid } : {}),
    updatedAt: serverTimestamp(),
  };
}

function buildBatchDocPayload(sb: SelectionBatch, uid: string) {
  return {
    id: clampStr(sb.id, 128),
    batchCode: clampStr(sb.batchCode, 24),
    tahun: sb.tahun,
    batchNumber: sb.batchNumber,
    namaBatch: clampStr(sb.namaBatch, 100),
    tanggalMulaiDaftar: clampStr(sb.tanggalMulaiDaftar, 10),
    tanggalTutupDaftar: clampStr(sb.tanggalTutupDaftar, 10),
    tanggalPelantikan: clampStr(sb.tanggalPelantikan, 10),
    ...(sb.skNomorPrefix ? { skNomorPrefix: clampStr(sb.skNomorPrefix, 80) } : {}),
    ...(sb.catatan ? { catatan: clampStr(sb.catatan, 300) } : {}),
    status: sb.status,
    registrationClosed: Boolean(sb.registrationClosed),
    dataFinalized: Boolean(sb.dataFinalized),
    ownerUid: uid,
    createdByName: clampStr(sb.createdByName, 120, 'Super Admin'),
    updatedAt: serverTimestamp(),
  };
}

export async function pushBatchToFirestore(
  sb: SelectionBatch,
  isNewDoc = false
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'selectionBatches', sb.id);
  const createPayload = {
    ...buildBatchDocPayload(sb, uid),
    createdAt: serverTimestamp(),
  };
  try {
    if (isNewDoc) {
      await setDoc(ref, createPayload);
      return;
    }
    const updatePayload: Record<string, unknown> = { ...buildBatchDocPayload(sb, uid) };
    delete updatePayload.ownerUid;
    await updateDoc(ref, updatePayload);
  } catch (err) {
    if (!isNewDoc && isNotFoundFirestoreError(err)) {
      try {
        await setDoc(ref, createPayload);
        return;
      } catch (createErr) {
        console.error('Firestore batch create fallback failed:', createErr);
        throw createErr;
      }
    }
    console.error('Firestore realtime batch push failed:', err);
    throw err;
  }
}

export async function deleteBatchFromFirestore(batchId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await deleteDoc(doc(db, 'selectionBatches', batchId));
  } catch (err) {
    console.warn('Firestore realtime batch delete skipped:', err);
  }
}

export const deleteDraftBatchFromFirestore = deleteBatchFromFirestore;

export async function deleteMasterFromFirestore(masterId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await deleteDoc(doc(db, 'garudaMaster', masterId));
  } catch (err) {
    console.warn('Firestore realtime master delete skipped:', err);
  }
}

export async function deleteParticipationFromFirestore(participationId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await deleteDoc(doc(db, 'garudaParticipation', participationId));
  } catch (err) {
    console.warn('Firestore realtime participation delete skipped:', err);
  }
}

export async function deleteDuplicateReportFromFirestore(reportId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await deleteDoc(doc(db, 'duplicateReports', reportId));
  } catch (err) {
    console.warn('Firestore realtime duplicate report delete skipped:', err);
  }
}

export interface RemoteSyncState {
  clearRevision: number;
  lastClearedAt: string;
  lastClearedByName: string;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function buildParticipantDocPayload(p: Participant, ownerUid?: string, isUpdate = false) {
  return {
    id: clampStr(p.id, 128),
    ...(p.masterId ? { masterId: clampStr(p.masterId, 128) } : {}),
    ...(p.idInduk ? { idInduk: clampStr(p.idInduk, 40) } : {}),
    ...(p.batchId ? { batchId: clampStr(p.batchId, 64) } : {}),
    ...(p.batchCode ? { batchCode: clampStr(p.batchCode, 24) } : {}),
    ...(p.batchNumber === 1 || p.batchNumber === 2 ? { batchNumber: p.batchNumber } : {}),
    noRegistrasi: clampMinStr(p.noRegistrasi, 1, 40, `GRD-${new Date().getFullYear()}`),
    namaLengkap: clampMinStr(p.namaLengkap, 1, 120, 'Peserta'),
    gender: p.gender === 'Putri' ? 'Putri' : 'Putra',
    tempatLahir: clampMinStr(p.tempatLahir, 2, 80, 'Bojonegoro'),
    tanggalLahir: ensureDateStr(p.tanggalLahir, '2010-01-01'),
    golongan: p.golongan,
    ntaKta: clampStr(p.ntaKta, 40),
    kwarran: clampStr(p.kwarran, 64),
    gudepNomor: clampStr(p.gudepNomor, 40),
    namaPangkalan: clampStr(p.namaPangkalan, 140),
    namaPembina: clampMinStr(p.namaPembina, 1, 120, '-'),
    noHpPembina: clampStr(p.noHpPembina, 32, '-'),
    tanggalDaftar: ensureDateStr(p.tanggalDaftar),
    ...(p.registeredByAccountId
      ? { registeredByAccountId: clampStr(p.registeredByAccountId, 128) }
      : {}),
    ...(p.assignedAdminAssessorId
      ? { assignedAdminAssessorId: clampStr(p.assignedAdminAssessorId, 128) }
      : isUpdate
        ? { assignedAdminAssessorId: deleteField() }
        : {}),
    status: p.status,
    adminEvaluations: stripUndefinedDeep(p.adminEvaluations || {}),
    ...(p.adminReviewer ? { adminReviewer: clampStr(p.adminReviewer, 120) } : {}),
    ...(p.adminReviewDate ? { adminReviewDate: clampStr(p.adminReviewDate, 32) } : {}),
    ...(p.adminSummaryNote ? { adminSummaryNote: clampStr(p.adminSummaryNote, 500) } : {}),
    interviewEvaluations: stripUndefinedDeep(p.interviewEvaluations || {}),
    ...(p.interviewReviewer ? { interviewReviewer: clampStr(p.interviewReviewer, 120) } : {}),
    ...(p.interviewReviewDate ? { interviewReviewDate: clampStr(p.interviewReviewDate, 32) } : {}),
    ...(p.interviewSummaryNote
      ? { interviewSummaryNote: clampStr(p.interviewSummaryNote, 500) }
      : {}),
    ...(typeof p.interviewAverage === 'number' && Number.isFinite(p.interviewAverage)
      ? { interviewAverage: p.interviewAverage }
      : {}),
    ...(p.klarifikasiNote ? { klarifikasiNote: clampStr(p.klarifikasiNote, 500) } : {}),
    ...(p.gelarKaryaJudul ? { gelarKaryaJudul: clampStr(p.gelarKaryaJudul, 200) } : {}),
    ...(p.nomorSk ? { nomorSk: clampStr(p.nomorSk, 80) } : {}),
    ...(p.nomorSertifikat ? { nomorSertifikat: clampStr(p.nomorSertifikat, 80) } : {}),
    ...(p.nomorIdPelantikan ? { nomorIdPelantikan: clampStr(p.nomorIdPelantikan, 64) } : {}),
    ...(p.sesiPelantikan ? { sesiPelantikan: clampStr(p.sesiPelantikan, 64) } : {}),
    ...(p.tanggalPelantikan && /^\d{4}-\d{2}-\d{2}$/.test(p.tanggalPelantikan)
      ? { tanggalPelantikan: p.tanggalPelantikan }
      : {}),
    ...(ownerUid ? { ownerUid } : {}),
    updatedAt: serverTimestamp(),
  };
}

export async function pushParticipantToFirestore(
  p: Participant,
  isNewDoc = false
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'participants', p.id);
  const createPayload = {
    ...buildParticipantDocPayload(p, uid, false),
    createdAt: serverTimestamp(),
  };
  try {
    if (isNewDoc) {
      await setDoc(ref, createPayload);
      return;
    }
    const updatePayload = buildParticipantDocPayload(p, undefined, true);
    await updateDoc(ref, updatePayload);
  } catch (err) {
    if (!isNewDoc && isNotFoundFirestoreError(err)) {
      await setDoc(ref, createPayload);
      return;
    }
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const baseMsg = err instanceof Error ? err.message : String(err || '');
    console.error(`Firestore realtime participant push failed [participants/${p.id}]:`, err);
    const wrapped = new Error(`[participants/${p.id}${code ? ` · ${code}` : ''}] ${baseMsg}`);
    if (code) (wrapped as Error & { code?: string }).code = code;
    throw wrapped;
  }
}

function buildParticipantAssessmentPatch(p: Participant) {
  return {
    status: p.status,
    adminEvaluations: stripUndefinedDeep(p.adminEvaluations || {}),
    ...(typeof p.adminReviewer === 'string'
      ? { adminReviewer: clampStr(p.adminReviewer, 120) }
      : {}),
    ...(typeof p.adminReviewDate === 'string'
      ? { adminReviewDate: clampStr(p.adminReviewDate, 32) }
      : {}),
    ...(typeof p.adminSummaryNote === 'string'
      ? { adminSummaryNote: clampStr(p.adminSummaryNote, 500) }
      : {}),
    interviewEvaluations: stripUndefinedDeep(p.interviewEvaluations || {}),
    ...(typeof p.interviewReviewer === 'string'
      ? { interviewReviewer: clampStr(p.interviewReviewer, 120) }
      : {}),
    ...(typeof p.interviewReviewDate === 'string'
      ? { interviewReviewDate: clampStr(p.interviewReviewDate, 32) }
      : {}),
    ...(typeof p.interviewSummaryNote === 'string'
      ? { interviewSummaryNote: clampStr(p.interviewSummaryNote, 500) }
      : {}),
    ...(typeof p.interviewAverage === 'number' && Number.isFinite(p.interviewAverage)
      ? { interviewAverage: Math.max(0, Math.min(100, p.interviewAverage)) }
      : {}),
    ...(typeof p.klarifikasiNote === 'string'
      ? { klarifikasiNote: clampStr(p.klarifikasiNote, 500) }
      : {}),
    ...(typeof p.gelarKaryaJudul === 'string'
      ? { gelarKaryaJudul: clampStr(p.gelarKaryaJudul, 200) }
      : {}),
    ...(typeof p.nomorSk === 'string' ? { nomorSk: clampStr(p.nomorSk, 80) } : {}),
    ...(typeof p.nomorSertifikat === 'string'
      ? { nomorSertifikat: clampStr(p.nomorSertifikat, 80) }
      : {}),
    ...(typeof p.nomorIdPelantikan === 'string'
      ? { nomorIdPelantikan: clampStr(p.nomorIdPelantikan, 64) }
      : {}),
    ...(typeof p.sesiPelantikan === 'string'
      ? { sesiPelantikan: clampStr(p.sesiPelantikan, 64) }
      : {}),
    ...(typeof p.tanggalPelantikan === 'string' &&
    (p.tanggalPelantikan === '' || /^\d{4}-\d{2}-\d{2}$/.test(p.tanggalPelantikan))
      ? { tanggalPelantikan: p.tanggalPelantikan }
      : {}),
    ...(typeof p.assignedAdminAssessorId === 'string' && p.assignedAdminAssessorId.trim()
      ? { assignedAdminAssessorId: clampStr(p.assignedAdminAssessorId, 128) }
      : { assignedAdminAssessorId: deleteField() }),
    updatedAt: serverTimestamp(),
  };
}

export async function pushParticipantAssessmentToFirestore(p: Participant): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'participants', p.id);
  const patchPayload = buildParticipantAssessmentPatch(p);
  try {
    await updateDoc(ref, patchPayload);
  } catch (err) {
    if (isNotFoundFirestoreError(err)) {
      const createPayload = {
        ...buildParticipantDocPayload(p, uid),
        createdAt: serverTimestamp(),
      };
      await setDoc(ref, createPayload);
      return;
    }
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const baseMsg = err instanceof Error ? err.message : String(err || '');
    console.error(`Firestore assessment patch failed [participants/${p.id}]:`, err);
    const wrapped = new Error(`[participants/${p.id}${code ? ` · ${code}` : ''}] ${baseMsg}`);
    if (code) (wrapped as Error & { code?: string }).code = code;
    throw wrapped;
  }
}

export async function getParticipantWriteDiagnostic(participantId: string): Promise<string> {
  try {
    const snap = await getDocFromServer(doc(db, 'participants', participantId));
    if (!snap.exists()) return 'dokumen tidak ditemukan di server';
    const data = snap.data() as Record<string, unknown>;
    const nullFields = Object.entries(data)
      .filter(([, v]) => v === null)
      .map(([k]) => k)
      .slice(0, 6);
    const parts = [
      `idMatch=${data.id === participantId}`,
      `hasOwner=${Boolean(data.ownerUid)}`,
      `hasCreatedAt=${data.createdAt instanceof Timestamp}`,
      `status=${typeof data.status === 'string' ? data.status : typeof data.status}`,
      `db=${firebaseConfig.firestoreDatabaseId}`,
    ];
    if (nullFields.length > 0) parts.push(`null=[${nullFields.join(',')}]`);
    return parts.join(', ');
  } catch {
    return 'diagnostik server tidak tersedia';
  }
}

export async function pushParticipantRegAndSeatPatch(
  participantId: string,
  patch: { sesiPelantikan?: string; nomorIdPelantikan?: string }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof patch.sesiPelantikan === 'string') {
    payload.sesiPelantikan = clampStr(patch.sesiPelantikan, 64);
  }
  if (typeof patch.nomorIdPelantikan === 'string') {
    payload.nomorIdPelantikan = clampStr(patch.nomorIdPelantikan, 64);
  }
  try {
    await updateDoc(doc(db, 'participants', participantId), payload);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const baseMsg = err instanceof Error ? err.message : String(err || '');
    const wrapped = new Error(
      `[participants/${participantId}${code ? ` · ${code}` : ''}] ${baseMsg}`
    );
    if (code) (wrapped as Error & { code?: string }).code = code;
    throw wrapped;
  }
}

export async function pushParticipantGudepBiodataPatch(
  participantId: string,
  patch: {
    namaLengkap: string;
    gender: 'Putra' | 'Putri';
    tempatLahir: string;
    tanggalLahir: string;
    ntaKta: string;
    kwarran: string;
    gudepNomor: string;
    namaPangkalan: string;
    namaPembina: string;
    noHpPembina: string;
  }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error(
      'Akun Google/Firebase belum terhubung. Masuk ulang untuk menyimpan perubahan data peserta.'
    );
  }
  const payload = {
    namaLengkap: clampMinStr(patch.namaLengkap, 1, 120, 'Peserta'),
    gender: patch.gender === 'Putri' ? 'Putri' : 'Putra',
    tempatLahir: clampMinStr(patch.tempatLahir, 1, 80, 'Bojonegoro'),
    tanggalLahir: ensureDateStr(patch.tanggalLahir, '2010-01-01'),
    ntaKta: clampStr(patch.ntaKta, 40),
    kwarran: clampStr(patch.kwarran, 64),
    gudepNomor: clampStr(patch.gudepNomor, 40),
    namaPangkalan: clampStr(patch.namaPangkalan, 140),
    namaPembina: clampMinStr(patch.namaPembina, 1, 120, '-'),
    noHpPembina: clampStr(patch.noHpPembina, 32, '-'),
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, 'participants', participantId), payload);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    let message = `Gagal menyimpan perubahan data peserta${code ? ` (${code})` : ''}: ${
      err instanceof Error ? err.message : String(err)
    }`;
    if (code === 'permission-denied') {
      try {
        const [lockSnap, baSnap, pSnap] = await Promise.all([
          getDoc(doc(db, 'appConfig', 'registrationLock')).catch(() => null),
          getDoc(doc(db, 'gudepValidations', uid)).catch(() => null),
          getDoc(doc(db, 'participants', participantId)).catch(() => null),
        ]);
        const isValClosed = Boolean(lockSnap?.exists() && lockSnap.data()?.payload?.validationClosed);
        const isBaLocked = Boolean(baSnap?.exists() && baSnap.data()?.locked);
        const docExists = Boolean(pSnap?.exists());
        const ownerUid = docExists ? String(pSnap?.data()?.ownerUid || '') : '';
        const ownerMismatch = docExists && ownerUid !== uid;
        if (isBaLocked) {
          message =
            'Edit data peserta terkunci karena BA Validasi Data Peserta sudah dicetak/disahkan oleh Gudep.';
        } else if (isValClosed) {
          message =
            'Edit data peserta terkunci karena Masa Validasi pasca-kelulusan sudah ditutup oleh Admin Kwarcab.';
        } else if (!pSnap) {
          message =
            'Akun Gudep ini tidak memiliki izin membaca dokumen peserta tersebut di Cloud Firestore. Pastikan akun Gudep sudah masuk ulang dengan akun Google yang sama saat pendaftaran.';
        } else if (!docExists) {
          message =
            'Data peserta belum tersimpan di server Cloud Firestore (hanya ada di perangkat lokal). Hubungi Admin Kwarcab atau muat ulang halaman.';
        } else if (ownerMismatch) {
          message =
            'Peserta ini didaftarkan melalui akun berbeda sehingga tidak dapat diedit oleh akun Gudep ini. Hubungi Admin Kwarcab untuk perubahan data.';
        } else {
          message =
            `Perubahan ditolak oleh aturan Cloud Firestore (${code}). Pastikan akun Gudep sudah masuk ulang lalu coba kembali.`;
        }
      } catch {
        message =
          'Edit data peserta terkunci (Masa Validasi ditutup atau BA Validasi sudah dicetak/disahkan oleh Gudep).';
      }
    }
    const wrapped = new Error(message);
    if (code) (wrapped as Error & { code?: string }).code = code;
    throw wrapped;
  }
}

export async function createGudepBaValidasiInFirestore(
  record: GudepBaValidasiRecord
): Promise<GudepBaValidasiRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error(
      'Akun Google/Firebase belum terhubung. Masuk ulang untuk mengesahkan BA Validasi.'
    );
  }
  const normalized: GudepBaValidasiRecord = {
    ...record,
    id: uid,
    ownerUid: uid,
    accountId: clampStr(record.accountId || uid, 128),
    ...(record.batchCode ? { batchCode: clampStr(record.batchCode, 24) } : {}),
    kwarran: clampStr(record.kwarran, 64),
    gudepNomor: clampStr(record.gudepNomor, 40),
    namaPangkalan: clampStr(record.namaPangkalan, 140),
    nomorBa: clampMinStr(record.nomorBa, 1, 80, `BA-VAL/${Date.now()}`),
    locked: true,
    printedByName: clampMinStr(record.printedByName, 1, 120, 'Pembina Gudep'),
    printedAt: clampMinStr(record.printedAt, 1, 40, new Date().toISOString()),
    participantCount: record.participantsSnapshot.length,
    participantIds: record.participantIds.slice(0, 500),
    participantsSnapshot: record.participantsSnapshot.slice(0, 500),
  };
  try {
    await setDoc(doc(db, 'gudepValidations', uid), {
      ...stripUndefinedDeep(normalized),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return normalized;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const message =
      code === 'permission-denied'
        ? 'BA Validasi Gudep sudah pernah disahkan atau izin ditolak oleh Cloud Firestore.'
        : `Gagal menyimpan BA Validasi ke Cloud Firestore${code ? ` (${code})` : ''}: ${
            err instanceof Error ? err.message : String(err)
          }`;
    const wrapped = new Error(message);
    if (code) (wrapped as Error & { code?: string }).code = code;
    throw wrapped;
  }
}

export async function deleteGudepBaValidasiInFirestore(validationId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Akun Google/Firebase belum terhubung.');
  }
  try {
    await deleteDoc(doc(db, 'gudepValidations', validationId));
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const message =
      code === 'permission-denied'
        ? 'Hanya Admin Kwarcab atau Super Admin yang dapat membuka kunci BA Validasi Gudep.'
        : `Gagal membuka kunci BA Validasi${code ? ` (${code})` : ''}: ${
            err instanceof Error ? err.message : String(err)
          }`;
    const wrapped = new Error(message);
    if (code) (wrapped as Error & { code?: string }).code = code;
    throw wrapped;
  }
}

export async function deleteParticipantFromFirestore(participantId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await deleteDoc(doc(db, 'participants', participantId));
  } catch (err) {
    console.warn('Firestore realtime participant delete skipped:', err);
  }
}

export async function pushAppConfigToFirestore(
  configId: 'stages' | 'registrationLock' | 'appSettings' | 'interviewTemplates',
  payload: Record<string, unknown>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error(
      'Akun Google/Firebase belum terhubung. Masuk ulang sebagai Admin/Super Admin untuk menyinkronkan ke semua akun.'
    );
  }
  const sanitized = stripUndefinedDeep(payload);
  const docPayload = {
    id: configId,
    kind: configId,
    payload: sanitized,
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };

  // Validate serialized payload stays comfortably below Firestore's 1 MiB document limit
  const approxBytes = new TextEncoder().encode(
    JSON.stringify({
      id: configId,
      kind: configId,
      payload: sanitized,
      updatedByUid: uid,
    })
  ).length;
  if (approxBytes > 900_000) {
    throw new Error(
      `Ukuran total pengaturan/gambar (${Math.round(approxBytes / 1024)} KB) melebihi batas Cloud Firestore (~900 KB). Gunakan gambar yang lebih kecil lalu coba simpan ulang.`
    );
  }

  try {
    await setDoc(doc(db, 'appConfig', configId), docPayload);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const detail = err instanceof Error ? err.message : String(err);
    console.warn(`Firestore appConfig/${configId} push failed:`, err);
    const message =
      code === 'permission-denied'
        ? 'Izin ditolak oleh Cloud Firestore. Pastikan Anda masuk dengan akun Admin/Super Admin yang terhubung dan disetujui.'
        : `Gagal menyinkronkan appConfig/${configId} ke Cloud Firestore${code ? ` (${code})` : ''}: ${detail}`;
    const wrapped = new Error(message);
    if (code) (wrapped as Error & { code?: string }).code = code;
    throw wrapped;
  }
}

export async function clearAllDataInFirestore(
  actorName: string
): Promise<{ deletedCount: number; clearRevision: number }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Akun Firebase belum terhubung.');
  }
  const uid = user.uid;
  const admin = await isFirebaseAdminUser();
  const collectionsInOrder = [
    'participants',
    'duplicateReports',
    'garudaParticipation',
    'garudaMaster',
    'selectionBatches',
  ] as const;

  let deletedCount = 0;

  try {
    for (const colName of collectionsInOrder) {
      const q = admin
        ? query(collection(db, colName), limit(500))
        : query(collection(db, colName), where('ownerUid', '==', uid), limit(500));
      let hasMore = true;
      while (hasMore) {
        const snap = await getDocs(q);
        if (snap.empty) {
          hasMore = false;
          break;
        }
        const chunks = chunkArray(snap.docs, 400);
        for (const chunk of chunks) {
          if (colName === 'participants') {
            for (const d of chunk) {
              try {
                const evSnap = await getDocs(
                  query(collection(db, 'participants', d.id, 'evidenceFiles'), limit(200))
                );
                for (const evDoc of evSnap.docs) {
                  if (Number(evDoc.data().chunkCount || 1) > 1) {
                    const cSnap = await getDocs(
                      query(
                        collection(
                          db,
                          'participants',
                          d.id,
                          'evidenceFiles',
                          evDoc.id,
                          'chunks'
                        ),
                        limit(20)
                      )
                    );
                    await Promise.all(
                      cSnap.docs.map((c) => deleteDoc(c.ref).catch(() => undefined))
                    );
                  }
                  await deleteDoc(evDoc.ref).catch(() => undefined);
                }
              } catch {
                // Ignore subcollection cleanup failures during bulk clear
              }
            }
          }
          const wb = writeBatch(db);
          for (const d of chunk) {
            wb.delete(d.ref);
          }
          await wb.commit();
          deletedCount += chunk.length;
        }
        if (snap.size < 500) {
          hasMore = false;
        }
      }
    }

    const syncRef = doc(db, 'syncState', 'global');
    const syncSnap = await getDoc(syncRef);
    const prevRev = syncSnap.exists() ? Number(syncSnap.data().clearRevision || 0) : 0;
    const nextRev = prevRev + 1;
    const nowIso = new Date().toISOString();

    await setDoc(syncRef, {
      id: 'global',
      clearRevision: nextRev,
      lastClearedAt: clampStr(nowIso, 40),
      lastClearedByName: clampStr(actorName, 120, 'Super Admin'),
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });

    if (admin) {
      await pushAppConfigToFirestore('registrationLock', {
        registrationClosed: false,
        dataFinalized: false,
      });
    }

    const auditId = `log-clear-${Date.now()}`;
    await setDoc(doc(db, 'auditLogs', auditId), {
      id: auditId,
      action: 'CLEAR_SAMPLE_DATA',
      entityType: 'system',
      entityId: 'all-collections',
      actorUid: uid,
      actorName: clampStr(actorName || user.displayName || user.email || 'Super Admin', 120),
      actorRole: 'super_admin',
      summary: clampStr(
        `Pengosongan Cloud Firestore oleh ${actorName}: ${deletedCount} dokumen dihapus (revisi sinkronisasi #${nextRev}).`,
        400
      ),
      createdAt: serverTimestamp(),
    });

    return { deletedCount, clearRevision: nextRev };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'all-collections');
  }
}

export async function syncAllAppDataToFirestore(payload: {
  batches: SelectionBatch[];
  masters: GarudaMaster[];
  participations: GarudaParticipation[];
  duplicates: DuplicateReport[];
  participants: Participant[];
  stages: ScheduleStage[];
  registrationLock: RegistrationLockState;
  appSettings: AppSettings;
  auditLogs: AuditLogEntry[];
}): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Silakan masuk ke akun Firebase terlebih dahulu.');
  let count = 0;

  await syncMasterDatabaseToFirestore({
    masters: payload.masters,
    participations: payload.participations,
    duplicates: payload.duplicates,
    auditLogs: payload.auditLogs,
    batches: payload.batches,
  });
  count +=
    payload.batches.length +
    payload.masters.length +
    payload.participations.length +
    payload.duplicates.length;

  const pChunks = chunkArray(payload.participants, 200);
  for (const chunk of pChunks) {
    const wb = writeBatch(db);
    for (const p of chunk) {
      wb.set(doc(db, 'participants', p.id), {
        ...buildParticipantDocPayload(p, uid),
        createdAt: serverTimestamp(),
      });
    }
    await wb.commit();
    count += chunk.length;
  }

  await pushAppConfigToFirestore('stages', { items: stripUndefinedDeep(payload.stages) });
  await pushAppConfigToFirestore(
    'registrationLock',
    stripUndefinedDeep(payload.registrationLock) as unknown as Record<string, unknown>
  );
  await pushAppConfigToFirestore(
    'appSettings',
    stripUndefinedDeep(payload.appSettings) as unknown as Record<string, unknown>
  );
  count += 3;

  return count;
}

export async function pushMasterToFirestore(
  m: GarudaMaster,
  isNewDoc = false
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'garudaMaster', m.id);
  const createPayload = {
    ...buildMasterDocPayload(m, uid),
    createdAt: serverTimestamp(),
  };
  try {
    if (isNewDoc) {
      await setDoc(ref, createPayload);
      return;
    }
    const updatePayload = buildMasterDocPayload(m);
    await updateDoc(ref, updatePayload);
  } catch (err) {
    if (!isNewDoc && isNotFoundFirestoreError(err)) {
      await setDoc(ref, createPayload);
      return;
    }
    console.error('Firestore realtime master push failed:', err);
    throw err;
  }
}

export async function pushParticipationToFirestore(
  p: GarudaParticipation,
  isNewDoc = false
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'garudaParticipation', p.id);
  const createPayload = {
    ...buildParticipationDocPayload(p, uid),
    createdAt: serverTimestamp(),
  };
  try {
    if (isNewDoc) {
      await setDoc(ref, createPayload);
      return;
    }
    const updatePayload = buildParticipationDocPayload(p);
    await updateDoc(ref, updatePayload);
  } catch (err) {
    if (!isNewDoc && isNotFoundFirestoreError(err)) {
      await setDoc(ref, createPayload);
      return;
    }
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const baseMsg = err instanceof Error ? err.message : String(err || '');
    console.error(
      `Firestore realtime participation push failed [garudaParticipation/${p.id}]:`,
      err
    );
    const wrapped = new Error(
      `[garudaParticipation/${p.id}${code ? ` · ${code}` : ''}] ${baseMsg}`
    );
    if (code) (wrapped as Error & { code?: string }).code = code;
    throw wrapped;
  }
}

function buildParticipationStatusPatch(p: GarudaParticipation) {
  return {
    status: p.status,
    ...(typeof p.interviewAverage === 'number' && Number.isFinite(p.interviewAverage)
      ? { interviewAverage: Math.max(0, Math.min(100, p.interviewAverage)) }
      : {}),
    ...(typeof p.adminReviewer === 'string'
      ? { adminReviewer: clampStr(p.adminReviewer, 120) }
      : {}),
    ...(typeof p.interviewReviewer === 'string'
      ? { interviewReviewer: clampStr(p.interviewReviewer, 120) }
      : {}),
    ...(typeof p.gelarKaryaJudul === 'string'
      ? { gelarKaryaJudul: clampStr(p.gelarKaryaJudul, 200) }
      : {}),
    ...(typeof p.nomorSk === 'string' ? { nomorSk: clampStr(p.nomorSk, 80) } : {}),
    ...(typeof p.nomorSertifikat === 'string'
      ? { nomorSertifikat: clampStr(p.nomorSertifikat, 80) }
      : {}),
    ...(typeof p.nomorIdPelantikan === 'string'
      ? { nomorIdPelantikan: clampStr(p.nomorIdPelantikan, 64) }
      : {}),
    ...(typeof p.sesiPelantikan === 'string'
      ? { sesiPelantikan: clampStr(p.sesiPelantikan, 64) }
      : {}),
    ...(typeof p.tanggalPelantikan === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.tanggalPelantikan)
      ? { tanggalPelantikan: p.tanggalPelantikan }
      : {}),
    updatedAt: serverTimestamp(),
  };
}

export async function pushParticipationRegAndSeatPatch(
  participationId: string,
  patch: { sesiPelantikan?: string; nomorIdPelantikan?: string }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof patch.sesiPelantikan === 'string') {
    payload.sesiPelantikan = clampStr(patch.sesiPelantikan, 64);
  }
  if (typeof patch.nomorIdPelantikan === 'string') {
    payload.nomorIdPelantikan = clampStr(patch.nomorIdPelantikan, 64);
  }
  try {
    await updateDoc(doc(db, 'garudaParticipation', participationId), payload);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const baseMsg = err instanceof Error ? err.message : String(err || '');
    const wrapped = new Error(
      `[garudaParticipation/${participationId}${code ? ` · ${code}` : ''}] ${baseMsg}`
    );
    if (code) (wrapped as Error & { code?: string }).code = code;
    throw wrapped;
  }
}

export async function pushParticipationStatusToFirestore(
  p: GarudaParticipation
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'garudaParticipation', p.id);
  const patchPayload = buildParticipationStatusPatch(p);
  try {
    await updateDoc(ref, patchPayload);
  } catch (err) {
    if (isNotFoundFirestoreError(err)) {
      const createPayload = {
        ...buildParticipationDocPayload(p, uid),
        createdAt: serverTimestamp(),
      };
      await setDoc(ref, createPayload);
      return;
    }
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const baseMsg = err instanceof Error ? err.message : String(err || '');
    console.error(
      `Firestore participation status patch failed [garudaParticipation/${p.id}]:`,
      err
    );
    const wrapped = new Error(
      `[garudaParticipation/${p.id}${code ? ` · ${code}` : ''}] ${baseMsg}`
    );
    if (code) (wrapped as Error & { code?: string }).code = code;
    throw wrapped;
  }
}

/**
 * Menulis pendaftaran peserta baru secara berurutan ke Cloud Firestore:
 * 1) Buat garudaMaster terlebih dahulu (jika profil induk baru) agar rule exists() terpenuhi.
 * 2) Buat participants & garudaParticipation secara bersamaan setelah master tersimpan di server.
 */
export async function registerParticipantOrderedInFirestore(input: {
  master?: GarudaMaster | null;
  participant: Participant;
  participation: GarudaParticipation;
}): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Akun Google belum terhubung. Silakan masuk ulang agar data tersinkron realtime.');
  }
  if (input.master) {
    await pushMasterToFirestore(input.master, true);
  }
  await Promise.all([
    pushParticipantToFirestore(input.participant, true),
    pushParticipationToFirestore(input.participation, true),
  ]);
}

export async function pushDuplicateReportToFirestore(
  r: DuplicateReport,
  isNewDoc = false
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'duplicateReports', r.id);
  const basePayload = {
    id: clampStr(r.id, 128),
    primaryMasterId: clampStr(r.primaryMasterId, 128),
    candidateMasterId: clampStr(r.candidateMasterId, 128),
    matchScore: r.matchScore,
    matchReasons: (r.matchReasons.length > 0 ? r.matchReasons : ['Kemiripan data'])
      .slice(0, 10)
      .map((s) => clampStr(s, 120)),
    status: r.status,
    ...(r.resolutionNote ? { resolutionNote: clampStr(r.resolutionNote, 300) } : {}),
    ...(r.resolvedByName ? { resolvedByName: clampStr(r.resolvedByName, 120) } : {}),
    updatedAt: serverTimestamp(),
  };
  const createPayload = {
    ...basePayload,
    ownerUid: uid,
    createdAt: serverTimestamp(),
  };
  try {
    if (isNewDoc) {
      await setDoc(ref, createPayload);
      return;
    }
    await updateDoc(ref, {
      status: basePayload.status,
      ...(r.resolutionNote ? { resolutionNote: clampStr(r.resolutionNote, 300) } : {}),
      ...(r.resolvedByName ? { resolvedByName: clampStr(r.resolvedByName, 120) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (!isNewDoc && isNotFoundFirestoreError(err)) {
      await setDoc(ref, createPayload);
      return;
    }
    console.error('Firestore realtime duplicate report push failed:', err);
    throw err;
  }
}

export async function pushAuditLogToFirestore(entry: AuditLogEntry): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    const id = clampStr(entry.id, 128);
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      action: clampStr(entry.action, 64),
      entityType: entry.entityType,
      entityId: clampStr(entry.entityId, 128),
      actorUid: uid,
      actorName: clampStr(entry.actorName, 120, 'Admin'),
      actorRole: clampStr(String(entry.actorRole), 40, 'admin_kwarcab'),
      summary: clampStr(entry.summary, 400),
      ...(typeof entry.periodYear === 'number' ? { periodYear: entry.periodYear } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Firestore realtime audit push skipped:', err);
  }
}

export interface RealtimeFirestoreCallbacks {
  onBatchesSnapshot?: (
    batches: SelectionBatch[],
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onMastersSnapshot?: (
    masters: GarudaMaster[],
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onParticipationsSnapshot?: (
    participations: GarudaParticipation[],
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onParticipantsSnapshot?: (
    participants: Participant[],
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onDuplicateReportsSnapshot?: (
    reports: DuplicateReport[],
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onAuditLogsSnapshot?: (
    logs: AuditLogEntry[],
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onUsersSnapshot?: (
    users: UserAccount[],
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onStaffInvitesSnapshot?: (
    invites: StaffInvite[],
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onStagesSnapshot?: (
    stages: ScheduleStage[],
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onRegistrationLockSnapshot?: (
    lock: RegistrationLockState,
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onAppSettingsSnapshot?: (settings: Partial<AppSettings>, fromCache: boolean) => void;
  onInterviewTemplatesSnapshot?: (
    templates: CustomInterviewTemplatesMap,
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onGudepValidationsSnapshot?: (
    validations: GudepBaValidasiRecord[],
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onSyncStateSnapshot?: (
    state: RemoteSyncState,
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onError?: (err: Error) => void;
}

/**
 * Berlangganan pembaruan realtime (onSnapshot) ke dokumen publik non-PII
 * `appConfig/appSettings` agar identitas, logo, dan banner aplikasi selalu
 * tersinkron di halaman Login maupun seluruh akun pada perangkat berbeda.
 */
export function subscribePublicAppSettings(
  onUpdate: (
    settings: Partial<AppSettings>,
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    doc(db, 'appConfig', 'appSettings'),
    (snap) => {
      if (!snap.exists()) return;
      const payload = snap.data().payload as Partial<AppSettings> | undefined;
      if (payload && typeof payload === 'object') {
        onUpdate(payload, snap.metadata.hasPendingWrites, snap.metadata.fromCache);
      }
    },
    (err) => {
      console.warn('Public appSettings listener warning:', err);
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );
}

/**
 * Berlangganan pembaruan realtime (onSnapshot) ke seluruh koleksi Cloud Firestore
 * untuk akun Firebase Auth (Email/Password atau Google) yang sedang aktif.
 */
export function subscribeToRealtimeFirestore(
  callbacks: RealtimeFirestoreCallbacks
): () => void {
  const user = auth.currentUser;
  if (!user) {
    return () => {};
  }

  let cancelled = false;
  const unsubscribers: Array<() => void> = [];

  void (async () => {
    const roleInfo = await getFirebaseUserRoleInfo();
    if (cancelled) return;

    const uid = user.uid;
    const admin = roleInfo.isAdmin;
    const staff = roleInfo.isStaff;
    const isMember = admin || roleInfo.hasProfile;

    // 0. syncState/global — propagates cross-account clear/delete revisions immediately
    if (isMember && callbacks.onSyncStateSnapshot) {
      unsubscribers.push(
        onSnapshot(
          doc(db, 'syncState', 'global'),
          (snap) => {
            if (!snap.exists()) return;
            const data = snap.data();
            callbacks.onSyncStateSnapshot?.(
              {
                clearRevision: Number(data.clearRevision || 0),
                lastClearedAt: String(data.lastClearedAt || ''),
                lastClearedByName: String(data.lastClearedByName || 'Super Admin'),
              },
              snap.metadata.hasPendingWrites,
              snap.metadata.fromCache
            );
          },
          (err) => callbacks.onError?.(err)
        )
      );
    }

    // 1. selectionBatches (members read all batches)
    if (isMember && callbacks.onBatchesSnapshot) {
      const q = query(collection(db, 'selectionBatches'), limit(100));
      unsubscribers.push(
        onSnapshot(
          q,
          (snap) => {
            const list: SelectionBatch[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: String(data.id || d.id),
                batchCode: String(data.batchCode || ''),
                tahun: Number(data.tahun || new Date().getFullYear()),
                batchNumber: data.batchNumber === 2 ? 2 : 1,
                namaBatch: String(data.namaBatch || ''),
                tanggalMulaiDaftar: String(data.tanggalMulaiDaftar || ''),
                tanggalTutupDaftar: String(data.tanggalTutupDaftar || ''),
                tanggalPelantikan: String(data.tanggalPelantikan || ''),
                skNomorPrefix: data.skNomorPrefix ? String(data.skNomorPrefix) : undefined,
                catatan: data.catatan ? String(data.catatan) : undefined,
                status: data.status as SelectionBatch['status'],
                registrationClosed: Boolean(data.registrationClosed),
                dataFinalized: Boolean(data.dataFinalized),
                createdByName: String(data.createdByName || 'Super Admin'),
                createdAt: timestampToIso(data.createdAt),
                updatedAt: timestampToIso(data.updatedAt),
              };
            });
            callbacks.onBatchesSnapshot?.(
              list,
              snap.metadata.hasPendingWrites,
              snap.metadata.fromCache
            );
          },
          (err) => callbacks.onError?.(err)
        )
      );
    }

    // 2. garudaMaster
    if (callbacks.onMastersSnapshot) {
      const q =
        admin || staff
          ? query(collection(db, 'garudaMaster'), limit(500))
          : query(collection(db, 'garudaMaster'), where('ownerUid', '==', uid), limit(200));
      unsubscribers.push(
        onSnapshot(
          q,
          (snap) => {
            const list: GarudaMaster[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: String(data.id || d.id),
                idInduk: String(data.idInduk || ''),
                namaLengkap: String(data.namaLengkap || ''),
                namaNormalized: String(data.namaNormalized || ''),
                gender: data.gender === 'Putri' ? 'Putri' : 'Putra',
                tempatLahir: String(data.tempatLahir || 'Bojonegoro'),
                tanggalLahir: String(data.tanggalLahir || ''),
                ntaKta: String(data.ntaKta || ''),
                kwarranAsal: String(data.kwarranAsal || ''),
                gudepAsalNomor: String(data.gudepAsalNomor || ''),
                namaPangkalanAsal: String(data.namaPangkalanAsal || ''),
                verificationStatus: data.verificationStatus as GarudaMaster['verificationStatus'],
                mergedIntoMasterId: data.mergedIntoMasterId ? String(data.mergedIntoMasterId) : undefined,
                createdByName: String(data.createdByName || 'Admin Kwarcab'),
                verifiedByName: data.verifiedByName ? String(data.verifiedByName) : undefined,
                verifiedAt: data.verifiedAt ? String(data.verifiedAt) : undefined,
                createdAt: timestampToIso(data.createdAt),
                updatedAt: timestampToIso(data.updatedAt),
              };
            });
            callbacks.onMastersSnapshot?.(
              list,
              snap.metadata.hasPendingWrites,
              snap.metadata.fromCache
            );
          },
          (err) => callbacks.onError?.(err)
        )
      );
    }

    // 3. garudaParticipation
    if (callbacks.onParticipationsSnapshot) {
      const q =
        admin || staff
          ? query(collection(db, 'garudaParticipation'), limit(1000))
          : query(collection(db, 'garudaParticipation'), where('ownerUid', '==', uid), limit(300));
      unsubscribers.push(
        onSnapshot(
          q,
          (snap) => {
            const list: GarudaParticipation[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: String(data.id || d.id),
                masterId: String(data.masterId || ''),
                idInduk: String(data.idInduk || ''),
                tahunSeleksi: Number(data.tahunSeleksi || 2026),
                periodeLabel: String(data.periodeLabel || ''),
                batchId: data.batchId ? String(data.batchId) : undefined,
                batchCode: data.batchCode ? String(data.batchCode) : undefined,
                batchNumber: data.batchNumber === 1 || data.batchNumber === 2 ? data.batchNumber : undefined,
                noRegistrasi: String(data.noRegistrasi || ''),
                golongan: data.golongan as GarudaParticipation['golongan'],
                kwarran: String(data.kwarran || ''),
                gudepNomor: String(data.gudepNomor || ''),
                namaPangkalan: String(data.namaPangkalan || ''),
                namaPembina: String(data.namaPembina || '-'),
                tanggalDaftar: String(data.tanggalDaftar || ''),
                status: data.status as GarudaParticipation['status'],
                interviewAverage: typeof data.interviewAverage === 'number' ? data.interviewAverage : undefined,
                adminReviewer: data.adminReviewer ? String(data.adminReviewer) : undefined,
                interviewReviewer: data.interviewReviewer ? String(data.interviewReviewer) : undefined,
                gelarKaryaJudul: data.gelarKaryaJudul ? String(data.gelarKaryaJudul) : undefined,
                nomorSk: data.nomorSk ? String(data.nomorSk) : undefined,
                nomorSertifikat: data.nomorSertifikat ? String(data.nomorSertifikat) : undefined,
                nomorIdPelantikan: data.nomorIdPelantikan ? String(data.nomorIdPelantikan) : undefined,
                sesiPelantikan: data.sesiPelantikan ? String(data.sesiPelantikan) : undefined,
                tanggalPelantikan: data.tanggalPelantikan ? String(data.tanggalPelantikan) : undefined,
                isArchivedPeriod: Boolean(data.isArchivedPeriod),
                createdAt: timestampToIso(data.createdAt),
                updatedAt: timestampToIso(data.updatedAt),
              };
            });
            callbacks.onParticipationsSnapshot?.(
              list,
              snap.metadata.hasPendingWrites,
              snap.metadata.fromCache
            );
          },
          (err) => callbacks.onError?.(err)
        )
      );
    }

    // 3b. participants (realtime across all devices)
    if (callbacks.onParticipantsSnapshot) {
      const q =
        admin || staff
          ? query(collection(db, 'participants'), limit(1000))
          : query(collection(db, 'participants'), where('ownerUid', '==', uid), limit(300));
      unsubscribers.push(
        onSnapshot(
          q,
          (snap) => {
            const list: Participant[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: String(data.id || d.id),
                masterId: data.masterId ? String(data.masterId) : undefined,
                idInduk: data.idInduk ? String(data.idInduk) : undefined,
                batchId: data.batchId ? String(data.batchId) : undefined,
                batchCode: data.batchCode ? String(data.batchCode) : undefined,
                batchNumber: data.batchNumber === 1 || data.batchNumber === 2 ? data.batchNumber : undefined,
                noRegistrasi: String(data.noRegistrasi || ''),
                namaLengkap: String(data.namaLengkap || ''),
                gender: data.gender === 'Putri' ? 'Putri' : 'Putra',
                tempatLahir: String(data.tempatLahir || 'Bojonegoro'),
                tanggalLahir: String(data.tanggalLahir || ''),
                golongan: data.golongan as Participant['golongan'],
                ntaKta: String(data.ntaKta || ''),
                kwarran: String(data.kwarran || ''),
                gudepNomor: String(data.gudepNomor || ''),
                namaPangkalan: String(data.namaPangkalan || ''),
                namaPembina: String(data.namaPembina || '-'),
                noHpPembina: String(data.noHpPembina || '-'),
                tanggalDaftar: String(data.tanggalDaftar || ''),
                registeredByAccountId: data.registeredByAccountId ? String(data.registeredByAccountId) : undefined,
                assignedAdminAssessorId: data.assignedAdminAssessorId ? String(data.assignedAdminAssessorId) : undefined,
                status: data.status as Participant['status'],
                adminEvaluations: (data.adminEvaluations as Participant['adminEvaluations']) || {},
                adminReviewer: data.adminReviewer ? String(data.adminReviewer) : undefined,
                adminReviewDate: data.adminReviewDate ? String(data.adminReviewDate) : undefined,
                adminSummaryNote: data.adminSummaryNote ? String(data.adminSummaryNote) : undefined,
                interviewEvaluations:
                  (data.interviewEvaluations as Participant['interviewEvaluations']) || {},
                interviewReviewer: data.interviewReviewer ? String(data.interviewReviewer) : undefined,
                interviewReviewDate: data.interviewReviewDate ? String(data.interviewReviewDate) : undefined,
                interviewSummaryNote: data.interviewSummaryNote ? String(data.interviewSummaryNote) : undefined,
                interviewAverage: typeof data.interviewAverage === 'number' ? data.interviewAverage : undefined,
                klarifikasiNote: data.klarifikasiNote ? String(data.klarifikasiNote) : undefined,
                gelarKaryaJudul: data.gelarKaryaJudul ? String(data.gelarKaryaJudul) : undefined,
                nomorSk: data.nomorSk ? String(data.nomorSk) : undefined,
                nomorSertifikat: data.nomorSertifikat ? String(data.nomorSertifikat) : undefined,
                nomorIdPelantikan: data.nomorIdPelantikan ? String(data.nomorIdPelantikan) : undefined,
                sesiPelantikan: data.sesiPelantikan ? String(data.sesiPelantikan) : undefined,
                tanggalPelantikan: data.tanggalPelantikan ? String(data.tanggalPelantikan) : undefined,
              };
            });
            callbacks.onParticipantsSnapshot?.(
              list,
              snap.metadata.hasPendingWrites,
              snap.metadata.fromCache
            );
          },
          (err) => callbacks.onError?.(err)
        )
      );
    }

    // 4. duplicateReports
    if (callbacks.onDuplicateReportsSnapshot) {
      const q = admin
        ? query(collection(db, 'duplicateReports'), limit(300))
        : query(collection(db, 'duplicateReports'), where('ownerUid', '==', uid), limit(100));
      unsubscribers.push(
        onSnapshot(
          q,
          (snap) => {
            const list: DuplicateReport[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: String(data.id || d.id),
                primaryMasterId: String(data.primaryMasterId || ''),
                candidateMasterId: String(data.candidateMasterId || ''),
                matchScore: Number(data.matchScore || 0),
                matchReasons: Array.isArray(data.matchReasons)
                  ? data.matchReasons.map((s: unknown) => String(s))
                  : [],
                status: data.status as DuplicateReport['status'],
                resolutionNote: data.resolutionNote ? String(data.resolutionNote) : undefined,
                resolvedByName: data.resolvedByName ? String(data.resolvedByName) : undefined,
                createdAt: timestampToIso(data.createdAt),
                updatedAt: timestampToIso(data.updatedAt),
              };
            });
            callbacks.onDuplicateReportsSnapshot?.(
              list,
              snap.metadata.hasPendingWrites,
              snap.metadata.fromCache
            );
          },
          (err) => callbacks.onError?.(err)
        )
      );
    }

    // 5. users (admin/staff sees accounts; non-staff sees own profile status)
    if (callbacks.onUsersSnapshot) {
      if (admin || staff) {
        unsubscribers.push(
          onSnapshot(
            query(collection(db, 'users'), limit(300)),
            (snap) => {
              const list: UserAccount[] = snap.docs.map((d) => {
                const data = d.data();
                return {
                  id: String(data.uid || d.id),
                  nama: String(data.nama || ''),
                  username: String(data.username || d.id),
                  email: '',
                  password: '',
                  role: data.role as UserAccount['role'],
                  status: data.status as UserAccount['status'],
                  kwarran: data.kwarran ? String(data.kwarran) : undefined,
                  gudepNomor: data.gudepNomor ? String(data.gudepNomor) : undefined,
                  namaPangkalan: data.namaPangkalan ? String(data.namaPangkalan) : undefined,
                  golonganPenilai: data.golonganPenilai
                    ? (data.golonganPenilai as UserAccount['golonganPenilai'])
                    : undefined,
                  createdBy: data.createdBy === 'super_admin' ? 'super_admin' : 'self_register',
                  createdAt: timestampToIso(data.createdAt).slice(0, 10),
                  approvedBy: data.approvedBy ? String(data.approvedBy) : undefined,
                  approvedAt: data.approvedAt ? String(data.approvedAt) : undefined,
                  rejectionNote: data.rejectionNote ? String(data.rejectionNote) : undefined,
                };
              });
              callbacks.onUsersSnapshot?.(
                list,
                snap.metadata.hasPendingWrites,
                snap.metadata.fromCache
              );
            },
            (err) => callbacks.onError?.(err)
          )
        );
      } else {
        unsubscribers.push(
          onSnapshot(
            doc(db, 'users', uid),
            (snap) => {
              if (!snap.exists()) return;
              const data = snap.data();
              callbacks.onUsersSnapshot?.(
                [
                  {
                    id: String(data.uid || snap.id),
                    nama: String(data.nama || ''),
                    username: String(data.username || user.email?.split('@')[0] || snap.id),
                    email: user.email || '',
                    password: '',
                    role: data.role as UserAccount['role'],
                    status: data.status as UserAccount['status'],
                    kwarran: data.kwarran ? String(data.kwarran) : undefined,
                    gudepNomor: data.gudepNomor ? String(data.gudepNomor) : undefined,
                    namaPangkalan: data.namaPangkalan ? String(data.namaPangkalan) : undefined,
                    golonganPenilai: data.golonganPenilai
                      ? (data.golonganPenilai as UserAccount['golonganPenilai'])
                      : undefined,
                    createdBy: data.createdBy === 'super_admin' ? 'super_admin' : 'self_register',
                    createdAt: timestampToIso(data.createdAt).slice(0, 10),
                    approvedBy: data.approvedBy ? String(data.approvedBy) : undefined,
                    approvedAt: data.approvedAt ? String(data.approvedAt) : undefined,
                    rejectionNote: data.rejectionNote ? String(data.rejectionNote) : undefined,
                  },
                ],
                snap.metadata.hasPendingWrites,
                snap.metadata.fromCache
              );
            },
            (err) => callbacks.onError?.(err)
          )
        );
      }
    }

    // 6. appConfig (stages, registrationLock, appSettings)
    if (isMember) {
      if (callbacks.onStagesSnapshot) {
        unsubscribers.push(
          onSnapshot(
            doc(db, 'appConfig', 'stages'),
            (snap) => {
              if (!snap.exists()) return;
              const items = snap.data().payload?.items;
              if (Array.isArray(items) && items.length > 0) {
                callbacks.onStagesSnapshot?.(
                  items as ScheduleStage[],
                  snap.metadata.hasPendingWrites,
                  snap.metadata.fromCache
                );
              }
            },
            (err) => callbacks.onError?.(err)
          )
        );
      }
      if (callbacks.onRegistrationLockSnapshot) {
        unsubscribers.push(
          onSnapshot(
            doc(db, 'appConfig', 'registrationLock'),
            (snap) => {
              if (!snap.exists()) return;
              const payload = snap.data().payload as RegistrationLockState | undefined;
              if (payload && typeof payload.registrationClosed === 'boolean') {
                callbacks.onRegistrationLockSnapshot?.(
                  payload,
                  snap.metadata.hasPendingWrites,
                  snap.metadata.fromCache
                );
              }
            },
            (err) => callbacks.onError?.(err)
          )
        );
      }
      if (callbacks.onAppSettingsSnapshot) {
        unsubscribers.push(
          onSnapshot(
            doc(db, 'appConfig', 'appSettings'),
            (snap) => {
              if (!snap.exists()) return;
              const payload = snap.data().payload as Partial<AppSettings> | undefined;
              if (payload && typeof payload === 'object') {
                callbacks.onAppSettingsSnapshot?.(payload, snap.metadata.fromCache);
              }
            },
            (err) => callbacks.onError?.(err)
          )
        );
      }
      if (callbacks.onInterviewTemplatesSnapshot) {
        unsubscribers.push(
          onSnapshot(
            doc(db, 'appConfig', 'interviewTemplates'),
            (snap) => {
              if (!snap.exists()) {
                callbacks.onInterviewTemplatesSnapshot?.(
                  {},
                  snap.metadata.hasPendingWrites,
                  snap.metadata.fromCache
                );
                return;
              }
              const payload = snap.data().payload as CustomInterviewTemplatesMap | undefined;
              if (payload && typeof payload === 'object') {
                callbacks.onInterviewTemplatesSnapshot?.(
                  payload,
                  snap.metadata.hasPendingWrites,
                  snap.metadata.fromCache
                );
              }
            },
            (err) => callbacks.onError?.(err)
          )
        );
      }
    }

    // 6b. gudepValidations (BA Validasi Data Peserta lock records)
    if (callbacks.onGudepValidationsSnapshot) {
      if (admin || staff) {
        const q = query(collection(db, 'gudepValidations'), limit(500));
        unsubscribers.push(
          onSnapshot(
            q,
            (snap) => {
              const list: GudepBaValidasiRecord[] = snap.docs.map((d) => {
                const data = d.data();
                return {
                  id: String(data.id || d.id),
                  ownerUid: String(data.ownerUid || d.id),
                  accountId: String(data.accountId || d.id),
                  ...(data.batchCode ? { batchCode: String(data.batchCode) } : {}),
                  kwarran: String(data.kwarran || ''),
                  gudepNomor: String(data.gudepNomor || ''),
                  namaPangkalan: String(data.namaPangkalan || ''),
                  nomorBa: String(data.nomorBa || ''),
                  locked: Boolean(data.locked),
                  printedByName: String(data.printedByName || ''),
                  printedAt: String(data.printedAt || ''),
                  participantCount: Number(data.participantCount || 0),
                  participantIds: Array.isArray(data.participantIds)
                    ? data.participantIds.map(String)
                    : [],
                  participantsSnapshot: Array.isArray(data.participantsSnapshot)
                    ? data.participantsSnapshot
                    : [],
                };
              });
              callbacks.onGudepValidationsSnapshot?.(
                list,
                snap.metadata.hasPendingWrites,
                snap.metadata.fromCache
              );
            },
            (err) => callbacks.onError?.(err)
          )
        );
      } else {
        unsubscribers.push(
          onSnapshot(
            doc(db, 'gudepValidations', user.uid),
            (snap) => {
              if (!snap.exists()) {
                callbacks.onGudepValidationsSnapshot?.(
                  [],
                  snap.metadata.hasPendingWrites,
                  snap.metadata.fromCache
                );
                return;
              }
              const data = snap.data();
              const rec: GudepBaValidasiRecord = {
                id: String(data.id || snap.id),
                ownerUid: String(data.ownerUid || snap.id),
                accountId: String(data.accountId || snap.id),
                ...(data.batchCode ? { batchCode: String(data.batchCode) } : {}),
                kwarran: String(data.kwarran || ''),
                gudepNomor: String(data.gudepNomor || ''),
                namaPangkalan: String(data.namaPangkalan || ''),
                nomorBa: String(data.nomorBa || ''),
                locked: Boolean(data.locked),
                printedByName: String(data.printedByName || ''),
                printedAt: String(data.printedAt || ''),
                participantCount: Number(data.participantCount || 0),
                participantIds: Array.isArray(data.participantIds)
                  ? data.participantIds.map(String)
                  : [],
                participantsSnapshot: Array.isArray(data.participantsSnapshot)
                  ? data.participantsSnapshot
                  : [],
              };
              callbacks.onGudepValidationsSnapshot?.(
                [rec],
                snap.metadata.hasPendingWrites,
                snap.metadata.fromCache
              );
            },
            (err) => callbacks.onError?.(err)
          )
        );
      }
    }

    // 7. auditLogs (admin only per firestore.rules)
    if (admin && callbacks.onAuditLogsSnapshot) {
      const q = query(collection(db, 'auditLogs'), limit(200));
      unsubscribers.push(
        onSnapshot(
          q,
          (snap) => {
            const list: AuditLogEntry[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: String(data.id || d.id),
                  action: String(data.action || ''),
                  entityType: data.entityType as AuditLogEntry['entityType'],
                  entityId: String(data.entityId || ''),
                  actorId: String(data.actorUid || ''),
                  actorName: String(data.actorName || ''),
                  actorRole: String(data.actorRole || 'system') as AuditLogEntry['actorRole'],
                  summary: String(data.summary || ''),
                  periodYear: typeof data.periodYear === 'number' ? data.periodYear : undefined,
                  timestamp: timestampToIso(data.createdAt),
                };
              })
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            callbacks.onAuditLogsSnapshot?.(
              list,
              snap.metadata.hasPendingWrites,
              snap.metadata.fromCache
            );
          },
          (err) => callbacks.onError?.(err)
        )
      );
    }

    // 8. staffInvites (admin only per firestore.rules)
    if (admin && callbacks.onStaffInvitesSnapshot) {
      const q = query(collection(db, 'staffInvites'), limit(300));
      unsubscribers.push(
        onSnapshot(
          q,
          (snap) => {
            const list: StaffInvite[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: String(data.id || d.id),
                  email: String(data.email || ''),
                  nama: String(data.nama || ''),
                  role: data.role as StaffInvite['role'],
                  kwarran: data.kwarran ? String(data.kwarran) : undefined,
                  golonganPenilai: data.golonganPenilai
                    ? (data.golonganPenilai as StaffInvite['golonganPenilai'])
                    : undefined,
                  noHp: data.noHp ? String(data.noHp) : undefined,
                  claimed: Boolean(data.claimed),
                  claimedByUid: data.claimedByUid ? String(data.claimedByUid) : undefined,
                  claimedAt: data.claimedAt ? String(data.claimedAt) : undefined,
                  invitedByName: String(data.invitedByName || 'Admin Kwarcab'),
                  invitedByUid: String(data.invitedByUid || ''),
                  createdAt: timestampToIso(data.createdAt),
                  updatedAt: timestampToIso(data.updatedAt),
                };
              })
              .sort((a, b) => Number(a.claimed) - Number(b.claimed) || b.createdAt.localeCompare(a.createdAt));
            callbacks.onStaffInvitesSnapshot?.(
              list,
              snap.metadata.hasPendingWrites,
              snap.metadata.fromCache
            );
          },
          (err) => callbacks.onError?.(err)
        )
      );
    }
  })();

  return () => {
    cancelled = true;
    for (const unsub of unsubscribers) {
      try {
        unsub();
      } catch {
        // ignore unsubscribe errors
      }
    }
  };
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export async function upsertCertificateVerificationInFirestore(
  participant: Participant
): Promise<CertificateVerificationRecord | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const record = buildVerificationRecordFromParticipant(participant);
  if (!record.verifyKey) return null;

  const docPayload: Record<string, unknown> = {
    verifyKey: record.verifyKey,
    noRegistrasi: clampMinStr(record.noRegistrasi, 1, 80, record.verifyKey),
    namaLengkap: clampMinStr(record.namaLengkap, 1, 140, 'Peserta'),
    golongan: record.golongan,
    gender: record.gender,
    namaPangkalan: clampMinStr(record.namaPangkalan, 1, 160, '-'),
    gudepNomor: clampMinStr(record.gudepNomor, 1, 50, '-'),
    kwarran: clampMinStr(record.kwarran, 1, 80, '-'),
    status: record.status,
    nomorSertifikat: clampMinStr(record.nomorSertifikat, 1, 100, record.verifyKey),
    isOfficial: Boolean(record.isOfficial),
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };
  if (record.nomorSk) docPayload.nomorSk = clampStr(record.nomorSk, 100);
  if (record.tanggalPelantikan) docPayload.tanggalPelantikan = clampStr(record.tanggalPelantikan, 32);

  await setDoc(doc(db, 'certificateVerifications', record.verifyKey), docPayload);
  return record;
}

export async function bulkSyncCertificateVerificationsInFirestore(
  participants: Participant[]
): Promise<{ synced: number; failed: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Akun Google/Firebase belum terhubung.');
  }
  const eligible = participants.filter(
    (p) => p.noRegistrasi.trim() && ['lulus_garuda', 'tervalidasi_pelantikan', 'dilantik'].includes(p.status)
  );
  let synced = 0;
  let failed = 0;
  for (const batchItems of chunkArray(eligible, 200)) {
    try {
      const batch = writeBatch(db);
      for (const p of batchItems) {
        const record = buildVerificationRecordFromParticipant(p);
        if (!record.verifyKey) continue;
        const docPayload: Record<string, unknown> = {
          verifyKey: record.verifyKey,
          noRegistrasi: clampMinStr(record.noRegistrasi, 1, 80, record.verifyKey),
          namaLengkap: clampMinStr(record.namaLengkap, 1, 140, 'Peserta'),
          golongan: record.golongan,
          gender: record.gender,
          namaPangkalan: clampMinStr(record.namaPangkalan, 1, 160, '-'),
          gudepNomor: clampMinStr(record.gudepNomor, 1, 50, '-'),
          kwarran: clampMinStr(record.kwarran, 1, 80, '-'),
          status: record.status,
          nomorSertifikat: clampMinStr(record.nomorSertifikat, 1, 100, record.verifyKey),
          isOfficial: Boolean(record.isOfficial),
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        };
        if (record.nomorSk) docPayload.nomorSk = clampStr(record.nomorSk, 100);
        if (record.tanggalPelantikan) docPayload.tanggalPelantikan = clampStr(record.tanggalPelantikan, 32);
        batch.set(doc(db, 'certificateVerifications', record.verifyKey), docPayload);
      }
      await batch.commit();
      synced += batchItems.length;
    } catch (err) {
      console.warn('Gagal menyinkronkan sebagian QR verifikasi sertifikat:', err);
      failed += batchItems.length;
    }
  }
  return { synced, failed };
}

export async function fetchCertificateVerificationFromFirestore(
  rawKey: string
): Promise<CertificateVerificationRecord | null> {
  const verifyKey = normalizeCertificateVerifyKey(rawKey);
  if (!verifyKey) return null;
  const snap = await getDoc(doc(db, 'certificateVerifications', verifyKey));
  if (!snap.exists()) return null;
  const data = snap.data() as Record<string, unknown>;
  return {
    verifyKey: String(data.verifyKey || verifyKey),
    noRegistrasi: String(data.noRegistrasi || verifyKey),
    namaLengkap: String(data.namaLengkap || ''),
    golongan: (data.golongan as CertificateVerificationRecord['golongan']) || 'Siaga',
    gender: data.gender === 'Putri' ? 'Putri' : 'Putra',
    namaPangkalan: String(data.namaPangkalan || '-'),
    gudepNomor: String(data.gudepNomor || '-'),
    kwarran: String(data.kwarran || '-'),
    status: (data.status as CertificateVerificationRecord['status']) || 'dilantik',
    nomorSertifikat: String(data.nomorSertifikat || '-'),
    ...(data.nomorSk ? { nomorSk: String(data.nomorSk) } : {}),
    ...(data.tanggalPelantikan ? { tanggalPelantikan: String(data.tanggalPelantikan) } : {}),
    isOfficial: Boolean(data.isOfficial),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

// Initial startup connectivity check (per skill guidelines)
void testConnection();
