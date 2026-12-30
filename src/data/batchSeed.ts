import type { BatchStatus, SelectionBatch } from '../types';

export function buildBatchId(tahun: number, batchNumber: 1 | 2): string {
  return `batch-${tahun}-${batchNumber}`;
}

export function buildBatchCode(tahun: number, batchNumber: 1 | 2): string {
  return `${tahun}-B${batchNumber}`;
}

export function buildBatchRegNo(tahun: number, batchNumber: 1 | 2, seq: number): string {
  return `GRD-${tahun}-B${batchNumber}-${String(seq).padStart(4, '0')}`;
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
