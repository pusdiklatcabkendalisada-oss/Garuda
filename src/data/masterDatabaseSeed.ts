import * as XLSX from 'xlsx';
import type {
  AuditLogEntry,
  DuplicateReport,
  GarudaMaster,
  GarudaParticipation,
  Gender,
  Golongan,
  Participant,
  ParticipantStatus,
  UserAccount,
  VerificationStatus,
} from '../types';
import { INITIAL_PARTICIPANTS } from './seedData';

export function normalizePersonName(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeToken(value?: string): string {
  return (value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function generateNextIdInduk(masters: GarudaMaster[]): string {
  let maxNum = 0;
  for (const m of masters) {
    const match = m.idInduk.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `GRD-IND-BJN-${String(maxNum + 1).padStart(5, '0')}`;
}

export function getParticipantStatusLabel(status: ParticipantStatus): string {
  const map: Record<ParticipantStatus, string> = {
    terdaftar: 'Terdaftar',
    revisi_klarifikasi: 'Perlu Klarifikasi',
    lolos_administrasi: 'Lolos Administrasi',
    tidak_lolos_admin: 'Tidak Lolos Admin',
    lulus_garuda: 'Lulus Garuda',
    belum_lulus_wawancara: 'Belum Lulus Wawancara',
    tervalidasi_pelantikan: 'Siap Pelantikan',
    dilantik: 'Dilantik',
  };
  return map[status] || status;
}

export function getVerificationStatusLabel(status: VerificationStatus): string {
  const map: Record<VerificationStatus, string> = {
    terverifikasi: 'Terverifikasi',
    perlu_verifikasi: 'Perlu Verifikasi',
    duplikat_digabung: 'Digabung (Duplikat)',
  };
  return map[status] || status;
}

export function participantToParticipation(
  p: Participant,
  masterId: string,
  idInduk: string,
  tahunSeleksi = 2026,
  isArchivedPeriod = false,
  batchMeta?: { id?: string; batchCode?: string; batchNumber?: 1 | 2; namaBatch?: string }
): GarudaParticipation {
  const nowIso = new Date().toISOString();
  const resolvedBatchId = batchMeta?.id ?? p.batchId;
  const resolvedBatchCode = batchMeta?.batchCode ?? p.batchCode;
  const resolvedBatchNumber = batchMeta?.batchNumber ?? p.batchNumber;
  const periodeLabel =
    batchMeta?.namaBatch ||
    (resolvedBatchNumber ? `Batch ${resolvedBatchNumber} — ${tahunSeleksi}` : `Periode ${tahunSeleksi}`);
  return {
    id: `gp-${tahunSeleksi}-${resolvedBatchNumber ? `b${resolvedBatchNumber}-` : ''}${p.id}`,
    masterId,
    idInduk,
    tahunSeleksi,
    periodeLabel,
    batchId: resolvedBatchId,
    batchCode: resolvedBatchCode,
    batchNumber: resolvedBatchNumber,
    noRegistrasi: p.noRegistrasi,
    golongan: p.golongan,
    kwarran: p.kwarran,
    gudepNomor: p.gudepNomor,
    namaPangkalan: p.namaPangkalan,
    namaPembina: p.namaPembina,
    noHpPembina: p.noHpPembina,
    tanggalDaftar: p.tanggalDaftar,
    status: p.status,
    adminReviewer: p.adminReviewer,
    adminReviewDate: p.adminReviewDate,
    adminSummaryNote: p.adminSummaryNote,
    interviewReviewer: p.interviewReviewer,
    interviewReviewDate: p.interviewReviewDate,
    interviewSummaryNote: p.interviewSummaryNote,
    interviewAverage: p.interviewAverage,
    gelarKaryaJudul: p.gelarKaryaJudul,
    nomorSk: p.nomorSk,
    nomorSertifikat: p.nomorSertifikat,
    nomorIdPelantikan: p.nomorIdPelantikan,
    sesiPelantikan: p.sesiPelantikan,
    tanggalPelantikan: p.tanggalPelantikan,
    assignedAdminAssessorId: p.assignedAdminAssessorId,
    registeredByAccountId: p.registeredByAccountId,
    isArchivedPeriod,
    sourceParticipantId: p.id,
    createdAt: `${p.tanggalDaftar}T08:00:00.000Z`,
    updatedAt: nowIso,
  };
}

export function createMasterFromParticipant(
  p: Participant,
  masterId: string,
  idInduk: string,
  createdByName: string,
  verificationStatus: VerificationStatus = 'terverifikasi'
): GarudaMaster {
  const timestamp = `${p.tanggalDaftar}T08:00:00.000Z`;
  return {
    id: masterId,
    idInduk,
    namaLengkap: p.namaLengkap,
    namaNormalized: normalizePersonName(p.namaLengkap),
    gender: p.gender,
    tempatLahir: p.tempatLahir,
    tanggalLahir: p.tanggalLahir,
    ntaKta: p.ntaKta,
    kwarranAsal: p.kwarran,
    gudepAsalNomor: p.gudepNomor,
    namaPangkalanAsal: p.namaPangkalan,
    verificationStatus,
    createdByName,
    verifiedByName: verificationStatus === 'terverifikasi' ? 'Admin Kwarcab Bojonegoro' : undefined,
    verifiedAt: verificationStatus === 'terverifikasi' ? p.tanggalDaftar : undefined,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

const BASE_MASTERS: GarudaMaster[] = INITIAL_PARTICIPANTS.map((p, idx) => {
  const num = String(idx + 1).padStart(5, '0');
  const masterId = `gm-${num}`;
  const idInduk = `GRD-IND-BJN-${num}`;
  return createMasterFromParticipant(p, masterId, idInduk, 'Migrasi Sistem Kwarcab', 'terverifikasi');
});

const SUSPECTED_DUPLICATE_MASTERS: GarudaMaster[] = [
  {
    id: 'gm-dup-001',
    idInduk: 'GRD-IND-BJN-00011',
    namaLengkap: 'Nadia K. Wardani',
    namaNormalized: normalizePersonName('Nadia K. Wardani'),
    gender: 'Putri',
    tempatLahir: 'Bojonegoro',
    tanggalLahir: '2008-11-22',
    ntaKta: '1322.24.02819.2026',
    kwarranAsal: 'Sukosewu',
    gudepAsalNomor: '24.073 / 24.074',
    namaPangkalanAsal: 'SMAN 1 Sukosewu',
    verificationStatus: 'perlu_verifikasi',
    createdByName: 'Operator Gudep SMAN 1 Sukosewu',
    createdAt: '2025-02-03T09:15:00.000Z',
    updatedAt: '2025-02-03T09:15:00.000Z',
  },
  {
    id: 'gm-dup-002',
    idInduk: 'GRD-IND-BJN-00012',
    namaLengkap: 'Siti Maulida H.',
    namaNormalized: normalizePersonName('Siti Maulida H.'),
    gender: 'Putri',
    tempatLahir: 'Bojonegoro',
    tanggalLahir: '2012-03-09',
    ntaKta: '1322.24.01908.2025',
    kwarranAsal: 'Sukosewu',
    gudepAsalNomor: '24.021 / 24.022',
    namaPangkalanAsal: 'MTsN 2 Bojonegoro',
    verificationStatus: 'perlu_verifikasi',
    createdByName: 'Admin Kwarcab Bojonegoro',
    createdAt: '2025-01-28T10:30:00.000Z',
    updatedAt: '2025-01-28T10:30:00.000Z',
  },
];

export const INITIAL_GARUDA_MASTERS: GarudaMaster[] = [
  ...BASE_MASTERS,
  ...SUSPECTED_DUPLICATE_MASTERS,
];

const ACTIVE_2026_PARTICIPATIONS: GarudaParticipation[] = INITIAL_PARTICIPANTS.map((p, idx) => {
  const num = String(idx + 1).padStart(5, '0');
  return {
    ...participantToParticipation(p, `gm-${num}`, `GRD-IND-BJN-${num}`, 2026, false, {
      id: 'batch-2026-1',
      batchCode: '2026-B1',
      batchNumber: 1,
      namaBatch: 'Batch 1 — 2026',
    }),
    id: `gp-2026-${num}`,
  };
});

const ARCHIVED_HISTORICAL_PARTICIPATIONS: GarudaParticipation[] = [
  {
    id: 'gp-2022-00002',
    masterId: 'gm-00002',
    idInduk: 'GRD-IND-BJN-00002',
    tahunSeleksi: 2022,
    periodeLabel: 'Batch 1 — 2022',
    batchId: 'batch-2022-1',
    batchCode: '2022-B1',
    batchNumber: 1,
    noRegistrasi: 'GRD-2022-0041',
    golongan: 'Siaga',
    kwarran: 'Kapas',
    gudepNomor: '10.003 / 10.004',
    namaPangkalan: 'SDN Kapas 1',
    namaPembina: 'Sutini, S.Pd.',
    noHpPembina: '081234560211',
    tanggalDaftar: '2022-01-19',
    status: 'dilantik',
    adminReviewer: 'Kak Drs. Hendro Wibowo (Pusdik)',
    adminReviewDate: '2022-02-14',
    adminSummaryNote: 'Berkas Siaga Garuda periode 2022 lengkap dan telah diarsipkan.',
    interviewReviewer: 'Kak Sri Wahyuni, S.Pd.',
    interviewReviewDate: '2022-03-10',
    interviewSummaryNote: 'Mampu menyampaikan kisah teladan dan keterampilan tali temali dasar dengan baik.',
    interviewAverage: 87,
    gelarKaryaJudul: 'Mozaik Biji-bijian Lambang Tunas Kelapa',
    nomorSk: 'SK/009/KWC-BJN/IV/2022',
    nomorSertifikat: 'SERT/GRD-S/2022/041',
    nomorIdPelantikan: 'PLT-S-2022-041',
    sesiPelantikan: 'Gelombang I — 2022',
    tanggalPelantikan: '2022-04-16',
    isArchivedPeriod: true,
    createdAt: '2022-01-19T08:00:00.000Z',
    updatedAt: '2022-04-16T15:00:00.000Z',
  },
  {
    id: 'gp-2023-00003',
    masterId: 'gm-00003',
    idInduk: 'GRD-IND-BJN-00003',
    tahunSeleksi: 2023,
    periodeLabel: 'Batch 1 — 2023',
    batchId: 'batch-2023-1',
    batchCode: '2023-B1',
    batchNumber: 1,
    noRegistrasi: 'GRD-2023-0118',
    golongan: 'Penggalang',
    kwarran: 'Sukosewu',
    gudepNomor: '24.017 / 24.018',
    namaPangkalan: 'SMPN 1 Sukosewu',
    namaPembina: 'Suryani, S.Pd.',
    noHpPembina: '081234560311',
    tanggalDaftar: '2023-01-24',
    status: 'dilantik',
    adminReviewer: 'Kak Bambang Sutrisno (Pusdik)',
    adminReviewDate: '2023-02-18',
    adminSummaryNote: 'Seluruh 25 TKK Penggalang terverifikasi lengkap (periode 2023).',
    interviewReviewer: 'Kak Rina Marlina, M.Pd.',
    interviewReviewDate: '2023-03-14',
    interviewSummaryNote: 'Kepemimpinan regu dan presentasi pionering sangat menonjol.',
    interviewAverage: 89.2,
    gelarKaryaJudul: 'Komposter Mini Limbah Daun Halaman Sekolah',
    nomorSk: 'SK/011/KWC-BJN/IV/2023',
    nomorSertifikat: 'SERT/GRD-G/2023/118',
    nomorIdPelantikan: 'PLT-G-2023-118',
    sesiPelantikan: 'Gelombang I — 2023',
    tanggalPelantikan: '2023-04-15',
    isArchivedPeriod: true,
    createdAt: '2023-01-24T08:00:00.000Z',
    updatedAt: '2023-04-15T15:00:00.000Z',
  },
  {
    id: 'gp-2023-00004',
    masterId: 'gm-00004',
    idInduk: 'GRD-IND-BJN-00004',
    tahunSeleksi: 2023,
    periodeLabel: 'Batch 1 — 2023',
    batchId: 'batch-2023-1',
    batchCode: '2023-B1',
    batchNumber: 1,
    noRegistrasi: 'GRD-2023-0205',
    golongan: 'Penegak',
    kwarran: 'Bojonegoro',
    gudepNomor: '01.101 / 01.102',
    namaPangkalan: 'SMAN 2 Bojonegoro',
    namaPembina: 'Drs. Hartono',
    noHpPembina: '081234560411',
    tanggalDaftar: '2023-01-27',
    status: 'dilantik',
    adminReviewer: 'Kak Dra. Endah Sulistyorini (Pusdik)',
    adminReviewDate: '2023-02-20',
    adminSummaryNote: 'Syarat Penegak Garuda dan 45 sertifikat TKK lengkap.',
    interviewReviewer: 'Kak Dwi Prasetyo, S.Pd.',
    interviewReviewDate: '2023-03-17',
    interviewSummaryNote: 'Penugasan proyek bakti masyarakat berjalan konsisten 3 bulan.',
    interviewAverage: 88.4,
    gelarKaryaJudul: 'Bank Sampah Digital Tingkat Dusun',
    nomorSk: 'SK/011/KWC-BJN/IV/2023',
    nomorSertifikat: 'SERT/GRD-T/2023/205',
    nomorIdPelantikan: 'PLT-T-2023-205',
    sesiPelantikan: 'Gelombang II — 2023',
    tanggalPelantikan: '2023-04-15',
    isArchivedPeriod: true,
    createdAt: '2023-01-27T08:00:00.000Z',
    updatedAt: '2023-04-15T15:00:00.000Z',
  },
  {
    id: 'gp-2022-00008',
    masterId: 'gm-00008',
    idInduk: 'GRD-IND-BJN-00008',
    tahunSeleksi: 2022,
    periodeLabel: 'Batch 1 — 2022',
    batchId: 'batch-2022-1',
    batchCode: '2022-B1',
    batchNumber: 1,
    noRegistrasi: 'GRD-2022-0164',
    golongan: 'Penegak',
    kwarran: 'Padangan',
    gudepNomor: '20.041 / 20.042',
    namaPangkalan: 'SMAN 1 Padangan',
    namaPembina: 'H. Supriyadi, S.Pd.',
    noHpPembina: '081234560811',
    tanggalDaftar: '2022-01-22',
    status: 'dilantik',
    adminReviewer: 'Kak Dra. Endah Sulistyorini (Pusdik)',
    adminReviewDate: '2022-02-15',
    adminSummaryNote: 'Persyaratan administrasi Penegak Garuda 2022 terpenuhi penuh.',
    interviewReviewer: 'Kak M. Fauzi Rahman, M.Pd.',
    interviewReviewDate: '2022-03-11',
    interviewSummaryNote: 'Komunikasi dan wawasan kebangsaan kuat.',
    interviewAverage: 86.5,
    gelarKaryaJudul: 'Pelatihan Knot & Pioneering bagi Penggalang Desa',
    nomorSk: 'SK/009/KWC-BJN/IV/2022',
    nomorSertifikat: 'SERT/GRD-T/2022/164',
    nomorIdPelantikan: 'PLT-T-2022-164',
    sesiPelantikan: 'Gelombang II — 2022',
    tanggalPelantikan: '2022-04-16',
    isArchivedPeriod: true,
    createdAt: '2022-01-22T08:00:00.000Z',
    updatedAt: '2022-04-16T15:00:00.000Z',
  },
  {
    id: 'gp-2025-00008',
    masterId: 'gm-00008',
    idInduk: 'GRD-IND-BJN-00008',
    tahunSeleksi: 2025,
    periodeLabel: 'Batch 1 — 2025',
    batchId: 'batch-2025-1',
    batchCode: '2025-B1',
    batchNumber: 1,
    noRegistrasi: 'GRD-2025-0077',
    golongan: 'Pandega',
    kwarran: 'Padangan',
    gudepNomor: '20.091 / 20.092',
    namaPangkalan: 'Racana Sunan Kalijaga Padangan',
    namaPembina: 'Dr. Imam Syafii',
    noHpPembina: '081234560808',
    tanggalDaftar: '2025-01-25',
    status: 'belum_lulus_wawancara',
    adminReviewer: 'Kak Ir. Wahyu Santoso (Pusdik)',
    adminReviewDate: '2025-02-19',
    adminSummaryNote: 'Lolos administrasi Pandega 2025.',
    interviewReviewer: 'Kak M. Fauzi Rahman, M.Pd.',
    interviewReviewDate: '2025-03-14',
    interviewSummaryNote: 'Belum memenuhi ambang nilai praktik manajemen kegiatan; disarankan mengulang di 2026.',
    interviewAverage: 68.5,
    gelarKaryaJudul: 'Draft Sistem Arsip Gudep Berbasis Spreadsheet',
    isArchivedPeriod: true,
    createdAt: '2025-01-25T08:00:00.000Z',
    updatedAt: '2025-03-15T10:00:00.000Z',
  },
  {
    id: 'gp-2025-dup01',
    masterId: 'gm-dup-001',
    idInduk: 'GRD-IND-BJN-00011',
    tahunSeleksi: 2025,
    periodeLabel: 'Batch 1 — 2025',
    batchId: 'batch-2025-1',
    batchCode: '2025-B1',
    batchNumber: 1,
    noRegistrasi: 'GRD-2025-0142',
    golongan: 'Penegak',
    kwarran: 'Sukosewu',
    gudepNomor: '24.073 / 24.074',
    namaPangkalan: 'SMAN 1 Sukosewu',
    namaPembina: 'Drs. M. Arifin',
    noHpPembina: '081234560303',
    tanggalDaftar: '2025-02-03',
    status: 'revisi_klarifikasi',
    adminReviewer: 'Kak Sri Rahayu, M.Pd. (Pusdik)',
    adminReviewDate: '2025-02-20',
    adminSummaryNote: 'Ditemukan indikasi duplikasi dengan Nadia Kusuma Wardani. Menunggu verifikasi penggabungan.',
    isArchivedPeriod: true,
    createdAt: '2025-02-03T09:15:00.000Z',
    updatedAt: '2025-02-20T11:00:00.000Z',
  },
  {
    id: 'gp-2025-dup02',
    masterId: 'gm-dup-002',
    idInduk: 'GRD-IND-BJN-00012',
    tahunSeleksi: 2025,
    periodeLabel: 'Batch 1 — 2025',
    batchId: 'batch-2025-1',
    batchCode: '2025-B1',
    batchNumber: 1,
    noRegistrasi: 'GRD-2025-0098',
    golongan: 'Penggalang',
    kwarran: 'Sukosewu',
    gudepNomor: '24.021 / 24.022',
    namaPangkalan: 'MTsN 2 Bojonegoro',
    namaPembina: 'Laila Rahmawati, S.Pd.I',
    noHpPembina: '081234560505',
    tanggalDaftar: '2025-01-28',
    status: 'terdaftar',
    adminSummaryNote: 'Entri arsip 2025 terindikasi sama dengan Siti Maulida Hasanah (2026).',
    isArchivedPeriod: true,
    createdAt: '2025-01-28T10:30:00.000Z',
    updatedAt: '2025-01-28T10:30:00.000Z',
  },
];

export const INITIAL_GARUDA_PARTICIPATIONS: GarudaParticipation[] = [
  ...ACTIVE_2026_PARTICIPATIONS,
  ...ARCHIVED_HISTORICAL_PARTICIPATIONS,
];

export const INITIAL_DUPLICATE_REPORTS: DuplicateReport[] = [
  {
    id: 'dup-001',
    primaryMasterId: 'gm-00003',
    candidateMasterId: 'gm-dup-001',
    matchScore: 96,
    matchReasons: [
      'Nomor KTA Ayo Pramuka identik (1322.24.02819.2026)',
      'Tanggal lahir identik (2008-11-22)',
      'Kwarran & Gudep sama (Sukosewu · 24.073 / 24.074)',
      'Kemiripan nama sangat tinggi',
    ],
    status: 'menunggu_verifikasi',
    createdAt: '2026-02-12T08:00:00.000Z',
    updatedAt: '2026-02-12T08:00:00.000Z',
  },
  {
    id: 'dup-002',
    primaryMasterId: 'gm-00005',
    candidateMasterId: 'gm-dup-002',
    matchScore: 84,
    matchReasons: [
      'Tanggal lahir identik (2012-03-09)',
      'Kwarran & nomor Gudep sama (Sukosewu · 24.021 / 24.022)',
      'Awalan nama serupa (Siti Maulida)',
    ],
    status: 'menunggu_verifikasi',
    createdAt: '2026-02-12T08:05:00.000Z',
    updatedAt: '2026-02-12T08:05:00.000Z',
  },
];

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'log-001',
    action: 'ARCHIVE_IMPORT',
    entityType: 'periode',
    entityId: '2022-2025',
    actorId: 'system',
    actorName: 'Sistem Database Induk',
    actorRole: 'system',
    summary: 'Arsip historis partisipasi periode 2022, 2023, dan 2025 terhubung ke profil induk permanen tanpa menimpa data.',
    timestamp: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'log-002',
    action: 'MIGRATE_ACTIVE_PERIOD',
    entityType: 'garudaMaster',
    entityId: 'periode-2026',
    actorId: 'acc-superadmin',
    actorName: 'Super Admin Kwarcab',
    actorRole: 'super_admin',
    summary: '10 peserta aktif periode 2026 terhubung dengan garudaMaster permanen (GRD-IND-BJN-00001 s.d. 00010).',
    periodYear: 2026,
    timestamp: '2026-02-11T09:30:00.000Z',
  },
  {
    id: 'log-003',
    action: 'DUPLICATE_SCAN',
    entityType: 'duplicateReport',
    entityId: 'batch-initial',
    actorId: 'system',
    actorName: 'Mesin Deteksi Duplikat',
    actorRole: 'system',
    summary: 'Pemindaian awal menemukan 2 pasangan profil terindikasi ganda untuk verifikasi manual Admin Kwarcab.',
    timestamp: '2026-02-12T08:05:00.000Z',
  },
];

// === Duplicate Detection Helpers ===

function tokenOverlapScore(a: string, b: string): number {
  const ta = normalizePersonName(a).split(' ').filter(Boolean);
  const tb = normalizePersonName(b).split(' ').filter(Boolean);
  if (ta.length === 0 || tb.length === 0) return 0;
  let hits = 0;
  for (const w of ta) {
    if (tb.some((x) => x === w || (w.length === 1 && x.startsWith(w)) || (x.length === 1 && w.startsWith(x)))) {
      hits += 1;
    }
  }
  return hits / Math.max(ta.length, tb.length);
}

function compareMasterPair(
  a: Pick<GarudaMaster, 'namaLengkap' | 'tanggalLahir' | 'gender' | 'ntaKta' | 'kwarranAsal' | 'gudepAsalNomor'>,
  b: Pick<GarudaMaster, 'namaLengkap' | 'tanggalLahir' | 'gender' | 'ntaKta' | 'kwarranAsal' | 'gudepAsalNomor'>
): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  const ktaA = normalizeToken(a.ntaKta);
  const ktaB = normalizeToken(b.ntaKta);
  if (ktaA && ktaB && ktaA === ktaB) {
    score += 45;
    reasons.push(`Nomor KTA Ayo Pramuka identik (${a.ntaKta})`);
  } else if (ktaA.length >= 10 && ktaB.length >= 10 && ktaA.slice(0, 11) === ktaB.slice(0, 11)) {
    score += 20;
    reasons.push('Pangkal nomor KTA serupa lintas tahun');
  }

  if (a.tanggalLahir && b.tanggalLahir && a.tanggalLahir === b.tanggalLahir) {
    score += 30;
    reasons.push(`Tanggal lahir identik (${a.tanggalLahir})`);
  }

  const nameA = normalizePersonName(a.namaLengkap);
  const nameB = normalizePersonName(b.namaLengkap);
  const overlap = tokenOverlapScore(nameA, nameB);
  if (nameA && nameA === nameB) {
    score += 35;
    reasons.push('Nama lengkap identik');
  } else if (overlap >= 0.75) {
    score += 25;
    reasons.push('Kemiripan nama sangat tinggi');
  } else if (overlap >= 0.5) {
    score += 15;
    reasons.push('Sebagian kata nama serupa');
  }

  if (normalizeToken(a.kwarranAsal) && normalizeToken(a.kwarranAsal) === normalizeToken(b.kwarranAsal)) {
    score += 10;
    if (normalizeToken(a.gudepAsalNomor) && normalizeToken(a.gudepAsalNomor) === normalizeToken(b.gudepAsalNomor)) {
      score += 10;
      reasons.push(`Kwarran & Gudep sama (${a.kwarranAsal} · ${a.gudepAsalNomor})`);
    } else {
      reasons.push(`Kwarran asal sama (${a.kwarranAsal})`);
    }
  }

  if (a.gender !== b.gender) {
    score = Math.max(0, score - 25);
  }

  return { score: Math.min(100, score), reasons };
}

export function findMatchingMasterForRegistration(
  candidate: {
    namaLengkap: string;
    tanggalLahir: string;
    gender: Gender;
    ntaKta: string;
    kwarranAsal: string;
    gudepAsalNomor: string;
  },
  masters: GarudaMaster[]
): { master: GarudaMaster; score: number; reasons: string[] } | null {
  let best: { master: GarudaMaster; score: number; reasons: string[] } | null = null;
  for (const m of masters) {
    if (m.verificationStatus === 'duplikat_digabung') continue;
    const { score, reasons } = compareMasterPair(m, candidate);
    if (score >= 55 && reasons.length > 0 && (!best || score > best.score)) {
      best = { master: m, score, reasons };
    }
  }
  return best;
}

export function detectPotentialDuplicates(
  masters: GarudaMaster[],
  existingReports: DuplicateReport[]
): DuplicateReport[] {
  const active = masters.filter((m) => m.verificationStatus !== 'duplikat_digabung');
  const pairKey = (id1: string, id2: string) => [id1, id2].sort().join('::');
  const knownPairs = new Set(
    existingReports.map((r) => pairKey(r.primaryMasterId, r.candidateMasterId))
  );

  const newlyFound: DuplicateReport[] = [];
  const nowIso = new Date().toISOString();

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const key = pairKey(a.id, b.id);
      if (knownPairs.has(key)) continue;

      const { score, reasons } = compareMasterPair(a, b);
      if (score >= 60 && reasons.length > 0) {
        // Prioritize verified / older master as primary
        const aScore = a.verificationStatus === 'terverifikasi' ? 1 : 0;
        const bScore = b.verificationStatus === 'terverifikasi' ? 1 : 0;
        const [primary, candidate] =
          aScore > bScore || (aScore === bScore && a.createdAt <= b.createdAt) ? [a, b] : [b, a];

        newlyFound.push({
          id: `dup-${Date.now()}-${newlyFound.length + 1}`,
          primaryMasterId: primary.id,
          candidateMasterId: candidate.id,
          matchScore: score,
          matchReasons: reasons,
          status: 'menunggu_verifikasi',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        knownPairs.add(key);
      }
    }
  }

  return newlyFound;
}

// === Strict RBAC Scoping for Database Induk ===

export function filterMasterDatabaseForUser(
  masters: GarudaMaster[],
  participations: GarudaParticipation[],
  user: UserAccount,
  activeBatchId?: string | null
): { masters: GarudaMaster[]; participations: GarudaParticipation[] } {
  if (user.role === 'super_admin' || user.role === 'admin_kwarcab') {
    return { masters, participations };
  }

  // Untuk Gudep, Kwarran, dan Pelatih Pusdik: hanya tampilkan data pada batch aktif saja
  let batchScoped = participations;
  if (activeBatchId !== undefined) {
    if (!activeBatchId) {
      return { masters: [], participations: [] };
    }
    batchScoped = participations.filter((p) => {
      if (p.isArchivedPeriod) return false;
      const pBatchId = p.batchId || `batch-${p.tahunSeleksi}-${p.batchNumber || 1}`;
      return pBatchId === activeBatchId;
    });
  }

  let visibleParticipations: GarudaParticipation[] = [];
  if (user.role === 'kwarran') {
    const userKw = normalizeToken(user.kwarran);
    visibleParticipations = batchScoped.filter((p) => normalizeToken(p.kwarran) === userKw);
  } else if (user.role === 'gudep') {
    const userKw = normalizeToken(user.kwarran);
    const userGudep = normalizeToken(user.gudepNomor);
    visibleParticipations = batchScoped.filter((p) => {
      if (p.registeredByAccountId && p.registeredByAccountId === user.id) return true;
      return (
        Boolean(userGudep) &&
        normalizeToken(p.gudepNomor) === userGudep &&
        normalizeToken(p.kwarran) === userKw
      );
    });
  } else if (user.role === 'pelatih_pusdik') {
    visibleParticipations = batchScoped.filter((p) => p.assignedAdminAssessorId === user.id);
  }

  const allowedMasterIds = new Set(visibleParticipations.map((p) => p.masterId));
  const visibleMasters = masters.filter((m) => {
    if (m.verificationStatus === 'duplikat_digabung') return false;
    return allowedMasterIds.has(m.id);
  });

  return { masters: visibleMasters, participations: visibleParticipations };
}

// === Excel Export Helpers ===

function downloadExcel(
  headers: string[],
  rows: Array<Array<string | number>>,
  sheetName: string,
  filename: string
) {
  const aoa: Array<Array<string | number>> = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = headers.map((header, colIdx) => {
    let maxLen = header.length;
    for (const row of rows) {
      const len = String(row[colIdx] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(Math.max(maxLen + 2, 12), 45) };
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const xlsxFilename = filename.toLowerCase().endsWith('.xlsx')
    ? filename
    : `${filename.replace(/\.csv$/i, '')}.xlsx`;
  XLSX.writeFile(wb, xlsxFilename);
}

export function exportMastersExcel(
  masters: GarudaMaster[],
  participations: GarudaParticipation[],
  filename = 'database_induk_garuda_master_bojonegoro.xlsx'
) {
  const headers = [
    'ID Induk Permanen',
    'Nama Lengkap',
    'Putra/Putri',
    'Tempat Lahir',
    'Tanggal Lahir',
    'NTA Ayo Pramuka',
    'Kwarran Asal',
    'Nomor Gudep Asal',
    'Pangkalan Asal',
    'Status Verifikasi',
    'Jumlah Partisipasi',
    'Tahun Seleksi',
    'Golongan Terakhir',
    'Status Terakhir',
  ];

  const rows: Array<Array<string | number>> = masters.map((m) => {
    const history = participations
      .filter((p) => p.masterId === m.id)
      .sort((a, b) => b.tahunSeleksi - a.tahunSeleksi);
    const latest = history[0];
    const years = Array.from(new Set(history.map((h) => h.tahunSeleksi)))
      .sort((a, b) => a - b)
      .join('; ');
    return [
      String(m.idInduk ?? ''),
      String(m.namaLengkap ?? ''),
      String(m.gender ?? ''),
      String(m.tempatLahir ?? ''),
      String(m.tanggalLahir ?? ''),
      String(m.ntaKta ?? ''),
      String(m.kwarranAsal ?? ''),
      String(m.gudepAsalNomor ?? ''),
      String(m.namaPangkalanAsal ?? ''),
      getVerificationStatusLabel(m.verificationStatus),
      history.length,
      years,
      latest?.golongan || '-',
      latest ? getParticipantStatusLabel(latest.status) : '-',
    ];
  });

  downloadExcel(headers, rows, 'Profil Induk', filename);
}

export function exportFullParticipationsExcel(
  participations: GarudaParticipation[],
  mastersById: Map<string, GarudaMaster>,
  filename = 'riwayat_partisipasi_garuda_lintas_periode.xlsx'
) {
  const headers = [
    'ID Partisipasi',
    'ID Induk Permanen',
    'Nama Lengkap',
    'Tahun Seleksi',
    'No Registrasi Periode',
    'Golongan',
    'Kwarran',
    'Nomor Gudep',
    'Pangkalan',
    'Tanggal Daftar',
    'Status Seleksi',
    'Nilai Wawancara',
    'Nomor SK',
    'Nomor E-Sertifikat',
    'Tanggal Pelantikan',
    'Arsip',
  ];

  const sorted = [...participations].sort(
    (a, b) => b.tahunSeleksi - a.tahunSeleksi || a.noRegistrasi.localeCompare(b.noRegistrasi)
  );

  const rows: Array<Array<string | number>> = sorted.map((p) => {
    const master = mastersById.get(p.masterId);
    return [
      String(p.id ?? ''),
      String(p.idInduk ?? ''),
      String(master?.namaLengkap || '-'),
      p.tahunSeleksi,
      String(p.noRegistrasi ?? ''),
      String(p.golongan ?? ''),
      String(p.kwarran ?? ''),
      String(p.gudepNomor ?? ''),
      String(p.namaPangkalan ?? ''),
      String(p.tanggalDaftar ?? ''),
      getParticipantStatusLabel(p.status),
      p.interviewAverage ?? '',
      String(p.nomorSk ?? ''),
      String(p.nomorSertifikat ?? ''),
      String(p.tanggalPelantikan ?? ''),
      p.isArchivedPeriod ? 'Ya' : 'Aktif',
    ];
  });

  downloadExcel(headers, rows, 'Riwayat Partisipasi', filename);
}

export const GOLONGAN_LIST: Golongan[] = ['Siaga', 'Penggalang', 'Penegak', 'Pandega'];
