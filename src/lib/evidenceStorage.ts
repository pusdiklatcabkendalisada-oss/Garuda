import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import type { UploadedEvidenceFile } from '../types';

const MAX_CHUNK_CHARS = 400_000;
const MAX_CHUNKS = 15;
const MAX_IMAGE_DIM = 1600;
const IMAGE_JPEG_QUALITY = 0.78;
const MAX_RAW_FILE_BYTES = 5_500_000;

export interface ResolvedEvidencePreview {
  url: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  label: string;
}

// Per-session blob URL cache keyed by `${participantId}:${slotId}` (or `draft:${slotId}` before submit)
const blobCache = new Map<string, ResolvedEvidencePreview>();

export function slotIdToFileDocId(slotId: string): string {
  const safe = slotId
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .replace(/_+/g, '_');
  const id = safe.startsWith('ev_') ? safe : `ev_${safe}`;
  return id.slice(0, 128);
}

function cacheKey(participantId: string, slotId: string): string {
  return `${participantId}::${slotId}`;
}

export function cacheSessionEvidenceFile(
  scopeId: string,
  slotId: string,
  file: File,
  label = ''
): string {
  const key = cacheKey(scopeId, slotId);
  const existing = blobCache.get(key);
  if (existing && existing.url.startsWith('blob:')) {
    URL.revokeObjectURL(existing.url);
  }
  const url = URL.createObjectURL(file);
  blobCache.set(key, {
    url,
    fileName: file.name,
    fileType: file.type || inferMimeFromName(file.name),
    fileSize: file.size,
    label,
  });
  return url;
}

export function getCachedEvidencePreview(
  scopeId: string,
  slotId: string
): ResolvedEvidencePreview | undefined {
  return blobCache.get(cacheKey(scopeId, slotId));
}

export function promoteDraftCacheToParticipant(
  participantId: string,
  slotIds: string[]
): void {
  for (const slotId of slotIds) {
    const draft = blobCache.get(cacheKey('draft', slotId));
    if (draft) {
      blobCache.set(cacheKey(participantId, slotId), draft);
    }
  }
}

export function inferMimeFromName(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/octet-stream';
}

function clampField(val: string, max: number, fallback: string): string {
  const s = (val || '').trim();
  const resolved = s.length > 0 ? s : fallback;
  return resolved.length > max ? resolved.slice(0, max) : resolved;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function splitIntoChunks(str: string, size: number): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < str.length; i += size) {
    chunks.push(str.slice(i, i + size));
  }
  return chunks;
}

async function compressImageIfNeeded(
  file: File
): Promise<{ base64: string; mimeType: string; byteSize: number }> {
  const isImage =
    file.type.startsWith('image/') &&
    file.type !== 'image/svg+xml' &&
    file.type !== 'image/gif';

  if (!isImage) {
    if (file.size > MAX_RAW_FILE_BYTES) {
      throw new Error(
        `Ukuran file "${file.name}" melebihi batas 5,5 MB (${(file.size / 1_048_576).toFixed(1)} MB). Kompres file PDF terlebih dahulu.`
      );
    }
    const buf = await file.arrayBuffer();
    const mimeType = file.type || inferMimeFromName(file.name);
    return {
      base64: arrayBufferToBase64(buf),
      mimeType,
      byteSize: Math.max(1, file.size),
    };
  }

  // Resize/compress camera photos so every certificate opens fast in 1 Firestore read
  return await new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { naturalWidth: w, naturalHeight: h } = img;
        if (w <= 0 || h <= 0) {
          throw new Error('Gambar tidak valid');
        }
        const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Canvas tidak tersedia');
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const dataUrl = canvas.toDataURL('image/jpeg', IMAGE_JPEG_QUALITY);
        const commaIdx = dataUrl.indexOf(',');
        const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        const byteSize = Math.max(1, Math.round((base64.length * 3) / 4));
        URL.revokeObjectURL(objectUrl);
        resolve({
          base64,
          mimeType: 'image/jpeg',
          byteSize,
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        // Fall back to raw file bytes if compression fails
        file
          .arrayBuffer()
          .then((buf) =>
            resolve({
              base64: arrayBufferToBase64(buf),
              mimeType: file.type || inferMimeFromName(file.name),
              byteSize: Math.max(1, file.size),
            })
          )
          .catch(() => reject(err));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      file
        .arrayBuffer()
        .then((buf) =>
          resolve({
            base64: arrayBufferToBase64(buf),
            mimeType: file.type || inferMimeFromName(file.name),
            byteSize: Math.max(1, file.size),
          })
        )
        .catch((err) => reject(err));
    };
    img.src = objectUrl;
  });
}

export async function uploadSingleEvidenceFileToFirestore(
  participantId: string,
  meta: UploadedEvidenceFile,
  rawFile: File
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Akun Google belum terhubung.');
  }

  const fileId = meta.storageFileId || slotIdToFileDocId(meta.slotId);
  const { base64, mimeType, byteSize } = await compressImageIfNeeded(rawFile);
  const chunks = splitIntoChunks(base64, MAX_CHUNK_CHARS);

  if (chunks.length === 0) {
    throw new Error(`File "${rawFile.name}" kosong.`);
  }
  if (chunks.length > MAX_CHUNKS) {
    throw new Error(
      `File "${rawFile.name}" terlalu besar untuk disimpan. Perkecil ukuran PDF/foto (maksimal ±4,5 MB).`
    );
  }

  const fileRef = doc(db, 'participants', participantId, 'evidenceFiles', fileId);
  await setDoc(fileRef, {
    id: fileId,
    participantId,
    slotId: clampField(meta.slotId, 128, fileId),
    label: clampField(meta.label, 200, meta.fileName),
    fileName: clampField(meta.fileName, 200, 'berkas'),
    fileType: clampField(mimeType, 100, 'application/octet-stream'),
    fileSize: Math.min(6_000_000, Math.max(1, byteSize)),
    chunkCount: chunks.length,
    dataChunk: chunks[0],
    ownerUid: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (chunks.length > 1) {
    for (let idx = 1; idx < chunks.length; idx++) {
      const chunkId = `chunk-${idx}`;
      await setDoc(
        doc(db, 'participants', participantId, 'evidenceFiles', fileId, 'chunks', chunkId),
        {
          id: chunkId,
          participantId,
          fileId,
          chunkIndex: idx,
          dataChunk: chunks[idx],
          ownerUid: uid,
          createdAt: serverTimestamp(),
        }
      );
    }
  }

  return fileId;
}

export async function uploadParticipantEvidenceFilesToFirestore(
  participantId: string,
  items: Array<{ meta: UploadedEvidenceFile; file: File }>,
  onProgress?: (progress: { done: number; total: number; fileName: string }) => void
): Promise<{ uploaded: string[]; failed: Array<{ fileName: string; reason: string }> }> {
  const uploaded: string[] = [];
  const failed: Array<{ fileName: string; reason: string }> = [];
  const total = items.length;
  let done = 0;

  const CONCURRENCY = 3;
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const current = items[cursor++];
      try {
        const fileId = await uploadSingleEvidenceFileToFirestore(
          participantId,
          current.meta,
          current.file
        );
        uploaded.push(fileId);
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Gagal mengunggah berkas.';
        failed.push({ fileName: current.meta.fileName, reason });
      } finally {
        done += 1;
        onProgress?.({ done, total, fileName: current.meta.fileName });
      }
    }
  }

  const workers: Array<Promise<void>> = [];
  for (let i = 0; i < Math.min(CONCURRENCY, items.length); i++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  return { uploaded, failed };
}

export async function listUploadedFileIdsForParticipant(
  participantId: string
): Promise<Set<string>> {
  const available = new Set<string>();
  if (!auth.currentUser) return available;
  try {
    const snap = await getDocs(
      query(collection(db, 'participants', participantId, 'evidenceFiles'), limit(200))
    );
    for (const d of snap.docs) {
      available.add(d.id);
      const slot = d.data().slotId;
      if (typeof slot === 'string' && slot.trim()) {
        available.add(slot);
      }
    }
  } catch (err) {
    console.warn('Evidence file listing skipped:', err);
  }
  return available;
}

export async function fetchEvidenceFilePreview(
  participantId: string,
  uf: UploadedEvidenceFile
): Promise<ResolvedEvidencePreview> {
  // 1) Local in-session preview cache (instant for uploader)
  const local =
    getCachedEvidencePreview(participantId, uf.slotId) ||
    getCachedEvidencePreview('draft', uf.slotId);
  if (local) {
    return {
      ...local,
      label: uf.label || local.label,
    };
  }

  // 2) Explicit external URL if present
  if (uf.fileUrl && (uf.fileUrl.startsWith('https://') || uf.fileUrl.startsWith('http://'))) {
    return {
      url: uf.fileUrl,
      fileName: uf.fileName,
      fileType: uf.fileType || inferMimeFromName(uf.fileName),
      fileSize: uf.fileSize,
      label: uf.label,
    };
  }

  // 3) Fetch from Cloud Firestore subcollection (cross-device for Pelatih Pusdik, Admin Kwarcab & Gudep)
  if (!auth.currentUser) {
    throw new Error('Silakan masuk dengan Akun Google untuk membuka berkas peserta.');
  }

  const fileId = uf.storageFileId || slotIdToFileDocId(uf.slotId);
  const fileSnap = await getDoc(doc(db, 'participants', participantId, 'evidenceFiles', fileId));
  if (!fileSnap.exists()) {
    throw new Error(
      'File asli belum tersimpan di server (kemungkinan data contoh simulasi atau diunggah sebelum fitur pratinjau online aktif). Minta Gudep mengunggah ulang berkas ini.'
    );
  }

  const data = fileSnap.data();
  const chunkCount = Math.max(1, Number(data.chunkCount || 1));
  const parts: string[] = [String(data.dataChunk || '')];

  if (chunkCount > 1) {
    const chunkPromises: Array<Promise<string>> = [];
    for (let idx = 1; idx < chunkCount; idx++) {
      chunkPromises.push(
        getDoc(
          doc(db, 'participants', participantId, 'evidenceFiles', fileId, 'chunks', `chunk-${idx}`)
        ).then((cSnap) => {
          if (!cSnap.exists()) {
            throw new Error(`Potongan berkas #${idx + 1} tidak ditemukan di server.`);
          }
          return String(cSnap.data().dataChunk || '');
        })
      );
    }
    const rest = await Promise.all(chunkPromises);
    parts.push(...rest);
  }

  const fullBase64 = parts.join('');
  const mimeType = String(data.fileType || uf.fileType || inferMimeFromName(uf.fileName));
  const fileName = String(data.fileName || uf.fileName || 'berkas');
  const fileSize = Number(data.fileSize || uf.fileSize || 0);
  const bytes = base64ToUint8Array(fullBase64);
  const arrayBuf = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([arrayBuf], { type: mimeType });
  const url = URL.createObjectURL(blob);

  const resolved: ResolvedEvidencePreview = {
    url,
    fileName,
    fileType: mimeType,
    fileSize,
    label: uf.label,
  };
  blobCache.set(cacheKey(participantId, uf.slotId), resolved);
  return resolved;
}

export async function deleteEvidenceFilesForParticipant(participantId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    const filesSnap = await getDocs(
      query(collection(db, 'participants', participantId, 'evidenceFiles'), limit(200))
    );
    for (const fDoc of filesSnap.docs) {
      const chunkCount = Number(fDoc.data().chunkCount || 1);
      if (chunkCount > 1) {
        const chunksSnap = await getDocs(
          query(
            collection(db, 'participants', participantId, 'evidenceFiles', fDoc.id, 'chunks'),
            limit(20)
          )
        );
        await Promise.all(chunksSnap.docs.map((c) => deleteDoc(c.ref).catch(() => undefined)));
      }
      await deleteDoc(fDoc.ref).catch(() => undefined);
    }
  } catch (err) {
    console.warn('Evidence cleanup skipped:', err);
  }
}
