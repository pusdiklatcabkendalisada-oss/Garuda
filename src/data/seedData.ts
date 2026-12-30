import type {
  AdminEvaluation,
  Golongan,
  InterviewEvaluation,
  Participant,
  UploadedEvidenceFile,
} from '../types';
import { SOP_DATA } from './sopData';

function makeSeedFiles(golongan: Golongan, itemId: string, tanggal: string): UploadedEvidenceFile[] {
  const sop = SOP_DATA[golongan];
  const item = sop.administrasi.find((i) => i.id === itemId);
  if (!item) return [];

  const files: UploadedEvidenceFile[] = [];
  for (const slot of item.evidenceSlots || []) {
    files.push({
      slotId: slot.id,
      label: slot.label,
      fileName: `${slot.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pdf`,
      fileSize: 185000 + Math.floor(slot.label.length * 4200),
      fileType: slot.label.toLowerCase().includes('foto') ? 'image/jpeg' : 'application/pdf',
      uploadedAt: tanggal,
    });
  }

  if (item.isTkkGroup) {
    for (const tkk of sop.tkkConfig.slots) {
      files.push({
        slotId: tkk.slotId,
        label: tkk.label,
        fileName: `sertifikat_tkk_${String(tkk.number).padStart(2, '0')}.pdf`,
        fileSize: 142000 + tkk.number * 2100,
        fileType: 'application/pdf',
        uploadedAt: tanggal,
        tkkTingkat:
          tkk.tingkat === 'Utama' || tkk.tingkat === 'Madya' || tkk.tingkat === 'Purwa'
            ? tkk.tingkat
            : undefined,
      });
    }
  }
  return files;
}

function makeAdminEval(
  golongan: Golongan,
  mode: 'all_ok' | 'pending' | 'revisi',
  tanggalDaftar: string,
  revisiKey?: string,
  revisiNote?: string
): Record<string, AdminEvaluation> {
  const result: Record<string, AdminEvaluation> = {};
  for (const item of SOP_DATA[golongan].administrasi) {
    const uploadedFiles = makeSeedFiles(golongan, item.id, tanggalDaftar);
    if (mode === 'all_ok') {
      result[item.id] = {
        status: 'memenuhi',
        catatan: 'Seluruh file bukti lengkap dan sesuai SOP Kwarcab Bojonegoro.',
        fileUploaded: true,
        fileName: `${uploadedFiles.length} file terlampir`,
        uploadedFiles,
      };
    } else if (mode === 'revisi' && item.id === revisiKey) {
      result[item.id] = {
        status: 'revisi',
        catatan: revisiNote || 'Mohon unggah ulang scan yang lebih jelas.',
        fileUploaded: true,
        fileName: `${uploadedFiles.length} file terlampir`,
        uploadedFiles,
      };
    } else if (mode === 'revisi') {
      result[item.id] = {
        status: 'memenuhi',
        catatan: 'Terverifikasi baik.',
        fileUploaded: true,
        fileName: `${uploadedFiles.length} file terlampir`,
        uploadedFiles,
      };
    } else {
      result[item.id] = {
        status: 'belum',
        catatan: '',
        fileUploaded: true,
        fileName: `${uploadedFiles.length} file terlampir`,
        uploadedFiles,
      };
    }
  }
  return result;
}

function makeInterviewEval(
  golongan: Golongan,
  scores?: Record<string, number>,
  defaultNote = 'Tampil percaya diri, runtut, dan komunikatif.'
): Record<string, InterviewEvaluation> {
  const result: Record<string, InterviewEvaluation> = {};
  for (const item of SOP_DATA[golongan].wawancara) {
    result[item.id] = {
      score: scores ? (scores[item.id] ?? 86) : null,
      catatan: scores ? defaultNote : '',
    };
  }
  return result;
}

const RAW_INITIAL_PARTICIPANTS: Participant[] = [
  {
    id: 'p-001',
    noRegistrasi: 'GRD-2026-0001',
    namaLengkap: 'Aulia Zahra Ramadhani',
    gender: 'Putri',
    tempatLahir: 'Bojonegoro',
    tanggalLahir: '2016-05-14',
    golongan: 'Siaga',
    ntaKta: '1322.01.00412.2026',
    kwarran: 'Bojonegoro',
    gudepNomor: '01.045 / 01.046',
    namaPangkalan: 'SDN Kadipaten 1 Bojonegoro',
    namaPembina: 'Sri Wahyuni, S.Pd.',
    noHpPembina: '081234560101',
    tanggalDaftar: '2026-01-21',
    assignedAdminAssessorId: 'acc-pusdik-1',
    status: 'dilantik',
    adminEvaluations: makeAdminEval('Siaga', 'all_ok', '2026-01-21'),
    adminReviewer: 'Kak Drs. Hendro Wibowo (Pusdik)',
    adminReviewDate: '2026-02-18',
    adminSummaryNote:
      'Seluruh 7 butir administrasi beserta 20 file sertifikat TKK Siaga lengkap. Ketentuan khusus putri Bidang I terpenuhi.',
    interviewEvaluations: makeInterviewEval('Siaga', {
      'sg-waw-1': 92,
      'sg-waw-2': 88,
      'sg-waw-3': 90,
    }),
    interviewReviewer: 'Kak Nurul Hidayati, S.Pd.',
    interviewReviewDate: '2026-03-15',
    interviewSummaryNote:
      'Hasta karya dari anyaman bambu, kain perca, dan kertas daur ulang sangat rapi. Mengetik 38 kata dalam 4 menit.',
    interviewAverage: 90,
    gelarKaryaJudul: 'Kerajinan Kotak Pensil Anyaman Bambu Bojonegoro',
    nomorSk: 'SK/014/KWC-BJN/IV/2026',
    nomorSertifikat: 'SERT/GRD-S/2026/001',
    nomorIdPelantikan: 'PLT-S-001',
    sesiPelantikan: 'Gelombang I — Kursi A-01',
    tanggalPelantikan: '2026-04-18',
  },
  {
    id: 'p-002',
    noRegistrasi: 'GRD-2026-0002',
    namaLengkap: 'Raka Aditya Pratama',
    gender: 'Putra',
    tempatLahir: 'Bojonegoro',
    tanggalLahir: '2012-08-03',
    golongan: 'Penggalang',
    ntaKta: '1322.10.01124.2026',
    kwarran: 'Kapas',
    gudepNomor: '10.011 / 10.012',
    namaPangkalan: 'SMPN 1 Kapas',
    namaPembina: 'Agus Setiawan, S.Pd.',
    noHpPembina: '081234560202',
    tanggalDaftar: '2026-01-23',
    assignedAdminAssessorId: 'acc-pusdik-2',
    status: 'tervalidasi_pelantikan',
    adminEvaluations: makeAdminEval('Penggalang', 'all_ok', '2026-01-23'),
    adminReviewer: 'Kak Bambang Sutrisno (Pusdik)',
    adminReviewDate: '2026-02-20',
    adminSummaryNote:
      'Buku SKU Terap, daftar hadir 3 bulan, dan 25 file sertifikat TKK (10 Utama, 15 Madya) valid.',
    interviewEvaluations: makeInterviewEval('Penggalang', {
      'pg-waw-1': 89,
      'pg-waw-2': 85,
      'pg-waw-3': 91,
      'pg-waw-4': 87,
    }),
    interviewReviewer: 'Kak Rina Marlina, M.Pd.',
    interviewReviewDate: '2026-03-16',
    interviewSummaryNote: 'Presentasi Canva 5 slide rapi dan storytelling Bahasa Inggris sangat komunikatif.',
    interviewAverage: 88,
    gelarKaryaJudul: 'Miniatur Lampu Meja Limbah Kayu Jati',
    nomorSk: 'SK/014/KWC-BJN/IV/2026',
    nomorIdPelantikan: 'PLT-G-014',
    sesiPelantikan: 'Gelombang I — Kursi B-14',
    tanggalPelantikan: '2026-04-18',
  },
  {
    id: 'p-003',
    noRegistrasi: 'GRD-2026-0003',
    namaLengkap: 'Nadia Kusuma Wardani',
    gender: 'Putri',
    tempatLahir: 'Bojonegoro',
    tanggalLahir: '2008-11-22',
    golongan: 'Penegak',
    ntaKta: '1322.24.02819.2026',
    kwarran: 'Sukosewu',
    gudepNomor: '24.073 / 24.074',
    namaPangkalan: 'SMAN 1 Sukosewu',
    namaPembina: 'Drs. M. Arifin',
    noHpPembina: '081234560303',
    tanggalDaftar: '2026-01-25',
    registeredByAccountId: 'acc-gudep-1',
    assignedAdminAssessorId: 'acc-pusdik-3',
    status: 'lulus_garuda',
    adminEvaluations: makeAdminEval('Penegak', 'all_ok', '2026-01-25'),
    adminReviewer: 'Kak Dra. Endah Sulistyorini (Pusdik)',
    adminReviewDate: '2026-02-21',
    adminSummaryNote:
      'Semua 10 butir administrasi dan 45 file sertifikat TKK Penegak lengkap termasuk surat wirausaha kepala desa dan keaktifan Saka Bakti Husada.',
    interviewEvaluations: makeInterviewEval('Penegak', {
      'pt-waw-1': 94,
      'pt-waw-2': 88,
      'pt-waw-3': 92,
      'pt-waw-4': 90,
      'pt-waw-5': 89,
    }),
    interviewReviewer: 'Kak Dwi Prasetyo, S.Pd.',
    interviewReviewDate: '2026-03-18',
    interviewSummaryNote: 'Skor tes UUD 1945 & UU GP 94. Pidato bahasa Inggris lancar dan memukau.',
    interviewAverage: 90.6,
    gelarKaryaJudul: 'Batik Ecoprint Daun Jati & Kewirausahaan Remaja',
  },
  {
    id: 'p-004',
    noRegistrasi: 'GRD-2026-0004',
    namaLengkap: 'Dimas Wahyu Nugroho',
    gender: 'Putra',
    tempatLahir: 'Bojonegoro',
    tanggalLahir: '2004-02-17',
    golongan: 'Pandega',
    ntaKta: '1322.01.05310.2026',
    kwarran: 'Bojonegoro',
    gudepNomor: '01.181 / 01.182',
    namaPangkalan: 'Racana Universitas Bojonegoro',
    namaPembina: 'M. Fauzi Rahman, M.Pd.',
    noHpPembina: '081234560404',
    tanggalDaftar: '2026-01-26',
    assignedAdminAssessorId: 'acc-pusdik-4',
    status: 'lolos_administrasi',
    adminEvaluations: makeAdminEval('Pandega', 'all_ok', '2026-01-26'),
    adminReviewer: 'Kak Ir. Wahyu Santoso (Pusdik)',
    adminReviewDate: '2026-02-22',
    adminSummaryNote:
      'Proposal manajerial kegiatan S/G/T, video bina satuan, dan 45 file sertifikat TKK terverifikasi lengkap. Siap mengikuti wawancara.',
    interviewEvaluations: makeInterviewEval('Pandega'),
  },
  {
    id: 'p-005',
    noRegistrasi: 'GRD-2026-0005',
    namaLengkap: 'Siti Maulida Hasanah',
    gender: 'Putri',
    tempatLahir: 'Bojonegoro',
    tanggalLahir: '2012-03-09',
    golongan: 'Penggalang',
    ntaKta: '1322.24.01908.2026',
    kwarran: 'Sukosewu',
    gudepNomor: '24.021 / 24.022',
    namaPangkalan: 'MTsN 2 Bojonegoro (Sukosewu)',
    namaPembina: 'Laila Rahmawati, S.Pd.I',
    noHpPembina: '081234560505',
    tanggalDaftar: '2026-01-29',
    assignedAdminAssessorId: 'acc-pusdik-6',
    status: 'revisi_klarifikasi',
    adminEvaluations: makeAdminEval(
      'Penggalang',
      'revisi',
      '2026-01-29',
      'pg-adm-5',
      'Foto tampak samping kiri kurang jelas sehingga TKK lengan belum terbaca utuh. Mohon unggah ulang saat tahap Klarifikasi.'
    ),
    adminReviewer: 'Kak Drs. Teguh Prasetyo (Pusdik)',
    adminReviewDate: '2026-02-24',
    adminSummaryNote: 'Menunggu perbaikan foto TKK tampak samping kiri pada tahap Klarifikasi & Validasi.',
    interviewEvaluations: makeInterviewEval('Penggalang'),
  },
  {
    id: 'p-006',
    noRegistrasi: 'GRD-2026-0006',
    namaLengkap: 'Fajar Rizki Kurniawan',
    gender: 'Putra',
    tempatLahir: 'Bojonegoro',
    tanggalLahir: '2015-09-28',
    golongan: 'Siaga',
    ntaKta: '1322.05.00871.2026',
    kwarran: 'Dander',
    gudepNomor: '05.033 / 05.034',
    namaPangkalan: 'SDN Sumberarum 1 Dander',
    namaPembina: 'Suharto, S.Pd.',
    noHpPembina: '081234560606',
    tanggalDaftar: '2026-02-02',
    assignedAdminAssessorId: 'acc-pusdik-5',
    status: 'terdaftar',
    adminEvaluations: makeAdminEval('Siaga', 'pending', '2026-02-02'),
    interviewEvaluations: makeInterviewEval('Siaga'),
  },
  {
    id: 'p-007',
    noRegistrasi: 'GRD-2026-0007',
    namaLengkap: 'Putri Ayuningtyas',
    gender: 'Putri',
    tempatLahir: 'Bojonegoro',
    tanggalLahir: '2009-01-12',
    golongan: 'Penegak',
    ntaKta: '1322.08.03421.2026',
    kwarran: 'Kalitidu',
    gudepNomor: '08.055 / 08.056',
    namaPangkalan: 'SMAN 1 Kalitidu',
    namaPembina: 'Suyanto, S.Pd.',
    noHpPembina: '081234560707',
    tanggalDaftar: '2026-02-04',
    status: 'terdaftar',
    adminEvaluations: makeAdminEval('Penegak', 'pending', '2026-02-04'),
    interviewEvaluations: makeInterviewEval('Penegak'),
  },
  {
    id: 'p-008',
    noRegistrasi: 'GRD-2026-0008',
    namaLengkap: 'Bagus Saputra Wijaya',
    gender: 'Putra',
    tempatLahir: 'Bojonegoro',
    tanggalLahir: '2003-07-05',
    golongan: 'Pandega',
    ntaKta: '1322.20.04992.2026',
    kwarran: 'Padangan',
    gudepNomor: '20.091 / 20.092',
    namaPangkalan: 'Racana Sunan Kalijaga Padangan',
    namaPembina: 'Dr. Imam Syafii',
    noHpPembina: '081234560808',
    tanggalDaftar: '2026-02-06',
    assignedAdminAssessorId: 'acc-pusdik-8',
    status: 'dilantik',
    adminEvaluations: makeAdminEval('Pandega', 'all_ok', '2026-02-06'),
    adminReviewer: 'Kak M. Fauzi Rahman, M.Pd. (Pusdik)',
    adminReviewDate: '2026-02-19',
    adminSummaryNote: 'Seluruh dokumen Pandega beserta 45 file sertifikat TKK memenuhi standar Kwarcab.',
    interviewEvaluations: makeInterviewEval('Pandega', {
      'pd-waw-1': 90,
      'pd-waw-2': 93,
      'pd-waw-3': 89,
      'pd-waw-4': 88,
    }),
    interviewReviewer: 'Kak M. Fauzi Rahman, M.Pd.',
    interviewReviewDate: '2026-03-19',
    interviewSummaryNote: 'RAB Excel, Undangan Word, dan slide presentasi sangat profesional.',
    interviewAverage: 90,
    gelarKaryaJudul: 'Aplikasi Digitalisasi Administrasi Gugus Depan Desa',
    nomorSk: 'SK/014/KWC-BJN/IV/2026',
    nomorSertifikat: 'SERT/GRD-D/2026/008',
    nomorIdPelantikan: 'PLT-D-008',
    sesiPelantikan: 'Gelombang I — Kursi D-08',
    tanggalPelantikan: '2026-04-18',
  },
  {
    id: 'p-009',
    noRegistrasi: 'GRD-2026-0009',
    namaLengkap: 'Khoirul Anam',
    gender: 'Putra',
    tempatLahir: 'Bojonegoro',
    tanggalLahir: '2008-06-18',
    golongan: 'Penegak',
    ntaKta: '1322.02.02654.2026',
    kwarran: 'Baureno',
    gudepNomor: '02.061 / 02.062',
    namaPangkalan: 'MAN 4 Bojonegoro (Baureno)',
    namaPembina: 'H. Abdul Karim, S.Ag.',
    noHpPembina: '081234560909',
    tanggalDaftar: '2026-02-07',
    assignedAdminAssessorId: 'acc-pusdik-7',
    status: 'lolos_administrasi',
    adminEvaluations: makeAdminEval('Penegak', 'all_ok', '2026-02-07'),
    adminReviewer: 'Kak Sri Rahayu, M.Pd. (Pusdik)',
    adminReviewDate: '2026-02-23',
    adminSummaryNote: 'Lengkap dan siap dijadwalkan wawancara tahap berikutnya.',
    interviewEvaluations: makeInterviewEval('Penegak'),
  },
  {
    id: 'p-010',
    noRegistrasi: 'GRD-2026-0010',
    namaLengkap: 'Intan Permata Sari',
    gender: 'Putri',
    tempatLahir: 'Bojonegoro',
    tanggalLahir: '2016-10-01',
    golongan: 'Siaga',
    ntaKta: '1322.25.00588.2026',
    kwarran: 'Sumberejo',
    gudepNomor: '25.019 / 25.020',
    namaPangkalan: 'SDN Sumberejo 2',
    namaPembina: 'Endang Sulistyowati, S.Pd.',
    noHpPembina: '081234561010',
    tanggalDaftar: '2026-02-10',
    status: 'lulus_garuda',
    adminEvaluations: makeAdminEval('Siaga', 'all_ok', '2026-02-10'),
    adminReviewer: 'Kak Bambang Sutrisno (Pusdik)',
    adminReviewDate: '2026-02-25',
    adminSummaryNote: 'Lengkap, Persari dan 20 file sertifikat TKK terlampir jelas.',
    interviewEvaluations: makeInterviewEval('Siaga', {
      'sg-waw-1': 86,
      'sg-waw-2': 84,
      'sg-waw-3': 88,
    }),
    interviewReviewer: 'Kak Sri Wahyuni, S.Pd.',
    interviewReviewDate: '2026-03-17',
    interviewSummaryNote: 'Ceria, santun, mampu menjelaskan 5 TKK secara runtut.',
    interviewAverage: 86,
    gelarKaryaJudul: 'Celengan Karakter dari Botol Daur Ulang',
  },
];

export const INITIAL_PARTICIPANTS: Participant[] = RAW_INITIAL_PARTICIPANTS.map((p) => ({
  ...p,
  batchId: p.batchId || 'batch-2026-1',
  batchCode: p.batchCode || '2026-B1',
  batchNumber: p.batchNumber || 1,
}));
