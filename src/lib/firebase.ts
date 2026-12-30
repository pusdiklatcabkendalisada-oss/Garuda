import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  doc,
  deleteDoc,
  getDoc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
  collection,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AuditLogEntry,
  DuplicateReport,
  GarudaMaster,
  GarudaParticipation,
  SelectionBatch,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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

export async function signInFirebaseWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase() {
  await signOut(auth);
}

function clampStr(val: string | undefined, max: number, fallback = ''): string {
  const s = (val ?? fallback).trim();
  return s.length > max ? s.slice(0, max) : s;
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

export async function isFirebaseAdminUser(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (
    user.email === 'um.sukosewu@gmail.com' ||
    user.email === 'pusdiklatcabkendalisada@gmail.com'
  ) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

function buildMasterDocPayload(m: GarudaMaster, uid: string) {
  return {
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
    updatedAt: serverTimestamp(),
  };
}

function buildParticipationDocPayload(p: GarudaParticipation, uid: string) {
  return {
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

export async function pushBatchToFirestore(sb: SelectionBatch): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    const ref = doc(db, 'selectionBatches', sb.id);
    const existingSnap = await getDoc(ref);
    await setDoc(
      ref,
      {
        ...buildBatchDocPayload(sb, existingSnap.exists() ? String(existingSnap.data().ownerUid || uid) : uid),
        createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
      },
      { merge: false }
    );
  } catch (err) {
    console.warn('Firestore realtime batch push skipped:', err);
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

/**
 * Mengosongkan seluruh koleksi data contoh di Cloud Firestore secara berurutan
 * dan menaikkan penanda `syncState/global` agar semua akun/perangkat lain ikut
 * terhapus secara realtime.
 */
export async function clearAllDataInFirestore(
  actorName: string
): Promise<{ deletedCount: number; clearRevision: number }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Akun Google belum terhubung atau belum terverifikasi.');
  }
  const uid = user.uid;
  const admin = await isFirebaseAdminUser();
  const collectionsInOrder = [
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

export async function pushMasterToFirestore(m: GarudaMaster): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    const ref = doc(db, 'garudaMaster', m.id);
    const existingSnap = await getDoc(ref);
    await setDoc(
      ref,
      {
        ...buildMasterDocPayload(m, existingSnap.exists() ? String(existingSnap.data().ownerUid || uid) : uid),
        createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
      },
      { merge: false }
    );
  } catch (err) {
    console.warn('Firestore realtime master push skipped:', err);
  }
}

export async function pushParticipationToFirestore(p: GarudaParticipation): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    const ref = doc(db, 'garudaParticipation', p.id);
    const existingSnap = await getDoc(ref);
    await setDoc(
      ref,
      {
        ...buildParticipationDocPayload(p, existingSnap.exists() ? String(existingSnap.data().ownerUid || uid) : uid),
        createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
      },
      { merge: false }
    );
  } catch (err) {
    console.warn('Firestore realtime participation push skipped:', err);
  }
}

export async function pushDuplicateReportToFirestore(r: DuplicateReport): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    const ref = doc(db, 'duplicateReports', r.id);
    const existingSnap = await getDoc(ref);
    await setDoc(
      ref,
      {
        id: clampStr(r.id, 128),
        primaryMasterId: clampStr(r.primaryMasterId, 128),
        candidateMasterId: clampStr(r.candidateMasterId, 128),
        matchScore: r.matchScore,
        matchReasons: r.matchReasons.slice(0, 10).map((s) => clampStr(s, 120)),
        status: r.status,
        ...(r.resolutionNote ? { resolutionNote: clampStr(r.resolutionNote, 300) } : {}),
        ...(r.resolvedByName ? { resolvedByName: clampStr(r.resolvedByName, 120) } : {}),
        ownerUid: existingSnap.exists() ? String(existingSnap.data().ownerUid || uid) : uid,
        createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    );
  } catch (err) {
    console.warn('Firestore realtime duplicate report push skipped:', err);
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
  onSyncStateSnapshot?: (
    state: RemoteSyncState,
    hasPendingWrites: boolean,
    fromCache: boolean
  ) => void;
  onError?: (err: Error) => void;
}

/**
 * Berlangganan pembaruan realtime (onSnapshot) ke koleksi Cloud Firestore
 * sesuai hak akses pengguna Google yang sedang terautentikasi.
 */
export function subscribeToRealtimeFirestore(
  callbacks: RealtimeFirestoreCallbacks
): () => void {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return () => {};
  }

  let cancelled = false;
  const unsubscribers: Array<() => void> = [];

  void (async () => {
    const admin = await isFirebaseAdminUser();
    if (cancelled) return;

    const uid = user.uid;

    // 0. syncState/global — propagates cross-account clear/delete revisions immediately
    if (callbacks.onSyncStateSnapshot) {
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

    // 1. selectionBatches
    if (callbacks.onBatchesSnapshot) {
      const q = admin
        ? query(collection(db, 'selectionBatches'), limit(100))
        : query(collection(db, 'selectionBatches'), where('ownerUid', '==', uid), limit(100));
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
      const q = admin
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
      const q = admin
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

    // 5. auditLogs (admin only per firestore.rules)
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

// Initial startup connectivity check (per skill guidelines)
void testConnection();
