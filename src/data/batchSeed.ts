import type { BatchStatus, Golongan, SelectionBatch } from '../types';

export const GOLONGAN_REG_CODE: Record<Golongan, string> = {
  Siaga: 'S',
  Penggalang: 'G',
  Penegak: 'T',
  Pandega: 'D',
};

export function buildBatchId(tahun: number, batchNumber: 1 | 2): string {
  return `batch-${tahun}-${batchNumber}`;
}

export function buildBatchCode(tahun: number, batchNumber: 1 | 2): string {
  return `${tahun}-B${batchNumber}`;
}

export function buildBatchRegNo(
  tahun: number,
  batchNumber: 1 | 2,
  seq: number,
  golongan?: Golongan
): string {
  const yy = String(tahun).slice(-2);
  if (golongan) {
    const code = GOLONGAN_REG_CODE[golongan];
    return `GRD.${yy}-B${batchNumber}.${code}-${String(Math.max(1, seq)).padStart(3, '0')}`;
  }
  return `GRD.${yy}-B${batchNumber}.${String(Math.max(1, seq)).padStart(4, '0')}`;
}

export function buildYearGolonganRegNo(
  tahun: number,
  golongan: Golongan,
  seq: number
): string {
  const yy = String(tahun).slice(-2);
  const code = GOLONGAN_REG_CODE[golongan];
  return `GRD.${yy}.${code}-${String(Math.max(1, seq)).padStart(3, '0')}`;
}

/**
 * Menghitung nomor urut registrasi berikutnya (mulai dari 1) khusus untuk satu golongan
 * dalam batch/tahun aktif agar setiap golongan memiliki urutan sendiri (S-001, G-001, T-001, D-001),
 * misalnya GRD.27-B1.S-001.
 */
export function getNextRegSeqForGolongan(
  existing: Array<{
    golongan: Golongan;
    noRegistrasi: string;
    batchId?: string;
    batchCode?: string;
    tahunSeleksi?: number;
  }>,
  golongan: Golongan,
  tahun: number,
  batchId?: string | null,
  batchCode?: string | null
): number {
  const code = GOLONGAN_REG_CODE[golongan];
  const yy = String(tahun).slice(-2);
  const sameScope = existing.filter((item) => {
    if (item.golongan !== golongan) return false;
    if (batchId && item.batchId) return item.batchId === batchId;
    if (batchCode && item.batchCode) return item.batchCode === batchCode;
    if (typeof item.tahunSeleksi === 'number') return item.tahunSeleksi === tahun;
    return (
      item.noRegistrasi.includes(`.${yy}-`) ||
      item.noRegistrasi.includes(`.${yy}.`) ||
      item.noRegistrasi.includes(`-${tahun}-`) ||
      (!item.batchId && !item.tahunSeleksi)
    );
  });

  const codePattern = new RegExp(`[.-]${code}-(\\d+)$`, 'i');
  let maxSeq = 0;
  for (const item of sameScope) {
    const m = item.noRegistrasi.match(codePattern);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  if (maxSeq > 0) return maxSeq + 1;
  return sameScope.length + 1;
}

export function getBatchStatusLabel(status: BatchStatus): string {
  const map: Record<BatchStatus, string> = {
    draft: 'Draf',
    aktif: 'Aktif',
    ditutup: 'Ditutup',
    arsip: 'Arsip',
  };
  return map[status];
}

export function makeDefaultYearBatches(tahun: number, createdByName: string): SelectionBatch[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: buildBatchId(tahun, 1),
      batchCode: buildBatchCode(tahun, 1),
      tahun,
      batchNumber: 1,
      namaBatch: `Batch 1 — ${tahun}`,
      tanggalMulaiDaftar: `${tahun}-01-15`,
      tanggalTutupDaftar: `${tahun}-02-15`,
      tanggalPelantikan: `${tahun}-04-18`,
      skNomorPrefix: `SK/KWC-BJN/IV/${tahun}`,
      catatan: `Periode seleksi semester I tahun ${tahun}.`,
      status: 'draft',
      registrationClosed: false,
      dataFinalized: false,
      createdByName,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: buildBatchId(tahun, 2),
      batchCode: buildBatchCode(tahun, 2),
      tahun,
      batchNumber: 2,
      namaBatch: `Batch 2 — ${tahun}`,
      tanggalMulaiDaftar: `${tahun}-07-15`,
      tanggalTutupDaftar: `${tahun}-08-15`,
      tanggalPelantikan: `${tahun}-10-17`,
      skNomorPrefix: `SK/KWC-BJN/X/${tahun}`,
      catatan: `Periode seleksi semester II tahun ${tahun}.`,
      status: 'draft',
      registrationClosed: false,
      dataFinalized: false,
      createdByName,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export const INITIAL_SELECTION_BATCHES: SelectionBatch[] = [
  {
    id: 'batch-2026-1',
    batchCode: '2026-B1',
    tahun: 2026,
    batchNumber: 1,
    namaBatch: 'Batch 1 — 2026',
    tanggalMulaiDaftar: '2026-01-20',
    tanggalTutupDaftar: '2026-02-12',
    tanggalPelantikan: '2026-04-18',
    skNomorPrefix: 'SK/014/KWC-BJN/IV/2026',
    catatan: 'Batch seleksi pertama semester I.',
    status: 'aktif',
    registrationClosed: false,
    dataFinalized: false,
    createdByName: 'Super Admin Kwarcab',
    createdAt: '2026-01-02T08:00:00.000Z',
    updatedAt: '2026-01-02T08:00:00.000Z',
  },
  {
    id: 'batch-2026-2',
    batchCode: '2026-B2',
    tahun: 2026,
    batchNumber: 2,
    namaBatch: 'Batch 2 — 2026',
    tanggalMulaiDaftar: '2026-07-15',
    tanggalTutupDaftar: '2026-08-14',
    tanggalPelantikan: '2026-10-17',
    skNomorPrefix: 'SK/KWC-BJN/X/2026',
    catatan: 'Persiapan batch seleksi kedua semester II.',
    status: 'draft',
    registrationClosed: false,
    dataFinalized: false,
    createdByName: 'Super Admin Kwarcab',
    createdAt: '2026-01-02T08:05:00.000Z',
    updatedAt: '2026-01-02T08:05:00.000Z',
  },
  {
    id: 'batch-2025-1',
    batchCode: '2025-B1',
    tahun: 2025,
    batchNumber: 1,
    namaBatch: 'Batch 1 — 2025',
    tanggalMulaiDaftar: '2025-01-20',
    tanggalTutupDaftar: '2025-02-14',
    tanggalPelantikan: '2025-04-19',
    skNomorPrefix: 'SK/KWC-BJN/IV/2025',
    catatan: 'Arsip batch seleksi tahun 2025.',
    status: 'arsip',
    registrationClosed: true,
    dataFinalized: true,
    createdByName: 'Sistem Database Induk',
    createdAt: '2025-01-05T08:00:00.000Z',
    updatedAt: '2025-04-20T08:00:00.000Z',
  },
  {
    id: 'batch-2023-1',
    batchCode: '2023-B1',
    tahun: 2023,
    batchNumber: 1,
    namaBatch: 'Batch 1 — 2023',
    tanggalMulaiDaftar: '2023-01-18',
    tanggalTutupDaftar: '2023-02-12',
    tanggalPelantikan: '2023-04-15',
    skNomorPrefix: 'SK/011/KWC-BJN/IV/2023',
    catatan: 'Arsip batch seleksi tahun 2023.',
    status: 'arsip',
    registrationClosed: true,
    dataFinalized: true,
    createdByName: 'Sistem Database Induk',
    createdAt: '2023-01-05T08:00:00.000Z',
    updatedAt: '2023-04-16T08:00:00.000Z',
  },
  {
    id: 'batch-2022-1',
    batchCode: '2022-B1',
    tahun: 2022,
    batchNumber: 1,
    namaBatch: 'Batch 1 — 2022',
    tanggalMulaiDaftar: '2022-01-15',
    tanggalTutupDaftar: '2022-02-10',
    tanggalPelantikan: '2022-04-16',
    skNomorPrefix: 'SK/009/KWC-BJN/IV/2022',
    catatan: 'Arsip batch seleksi tahun 2022.',
    status: 'arsip',
    registrationClosed: true,
    dataFinalized: true,
    createdByName: 'Sistem Database Induk',
    createdAt: '2022-01-05T08:00:00.000Z',
    updatedAt: '2022-04-17T08:00:00.000Z',
  },
];
