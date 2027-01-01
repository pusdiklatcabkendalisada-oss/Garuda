export type UserRole =
  | 'super_admin'
  | 'admin_kwarcab'
  | 'pelatih_pusdik'
  | 'kwarran'
  | 'gudep';

export type Golongan = 'Siaga' | 'Penggalang' | 'Penegak' | 'Pandega';

export type Gender = 'Putra' | 'Putri';

export type MacroPhase = 'Pendaftaran' | 'Proses' | 'Kelulusan' | 'Pelantikan';

export type ParticipantStatus =
  | 'terdaftar'
  | 'revisi_klarifikasi'
  | 'lolos_administrasi'
  | 'tidak_lolos_admin'
  | 'lulus_garuda'
  | 'belum_lulus_wawancara'
  | 'tervalidasi_pelantikan'
  | 'dilantik';

export type AdminItemResult = 'belum' | 'memenuhi' | 'revisi' | 'tidak_memenuhi';

export type AccountStatus = 'menunggu' | 'disetujui' | 'ditolak';

export interface UserAccount {
  id: string;
  nama: string;
  username: string;
  email: string;
  password: string;
  role: UserRole;
  status: AccountStatus;
  kwarran?: string;
  gudepNomor?: string;
  namaPangkalan?: string;
  golonganPenilai?: Golongan;
  noHp?: string;
  createdBy: 'self_register' | 'super_admin';
  createdAt: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionNote?: string;
}

export interface UploadedEvidenceFile {
  slotId: string;
  label: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  uploadedAt: string;
  tkkBidang?: string;
  tkkTingkat?: 'Purwa' | 'Madya' | 'Utama';
  storageFileId?: string;
  storedInCloud?: boolean;
  fileUrl?: string;
}

export interface EvidenceSubSlot {
  id: string;
  label: string;
}

export interface SopItem {
  id: string;
  no: number;
  syarat: string;
  materi: string;
  uraian: string;
  buktiFisik: string;
  catatanKhusus?: string;
  evidenceSlots?: EvidenceSubSlot[];
  isTkkGroup?: boolean;
}

export interface TkkRequirementConfig {
  total: number;
  utama: number;
  madya: number;
  purwa: number;
  perBidangMin: number;
  slots: Array<{
    slotId: string;
    number: number;
    label: string;
    tingkat?: 'Utama' | 'Madya' | 'Purwa' | 'Purwa/Madya/Utama';
  }>;
}

export interface GolonganSop {
  golongan: Golongan;
  headerColor: string;
  softBg: string;
  textColor: string;
  skuRequirement: string;
  tkkSummary: string;
  tkkConfig: TkkRequirementConfig;
  administrasi: SopItem[];
  wawancara: SopItem[];
  pdfPageRange: string;
}

export interface AdminEvaluation {
  status: AdminItemResult;
  catatan: string;
  fileUploaded: boolean;
  fileName?: string;
  uploadedFiles?: UploadedEvidenceFile[];
}

export interface InterviewEvaluation {
  score: number | null;
  catatan: string;
}

export interface Participant {
  id: string;
  masterId?: string;
  idInduk?: string;
  batchId?: string;
  batchCode?: string;
  batchNumber?: 1 | 2;
  noRegistrasi: string;
  namaLengkap: string;
  gender: Gender;
  tempatLahir: string;
  tanggalLahir: string;
  golongan: Golongan;
  ntaKta: string;
  kwarran: string;
  gudepNomor: string;
  namaPangkalan: string;
  namaPembina: string;
  noHpPembina: string;
  tanggalDaftar: string;
  registeredByAccountId?: string;
  assignedAdminAssessorId?: string;
  status: ParticipantStatus;
  adminEvaluations: Record<string, AdminEvaluation>;
  adminReviewer?: string;
  adminReviewDate?: string;
  adminSummaryNote?: string;
  interviewEvaluations: Record<string, InterviewEvaluation>;
  interviewReviewer?: string;
  interviewReviewDate?: string;
  interviewSummaryNote?: string;
  interviewAverage?: number;
  klarifikasiNote?: string;
  gelarKaryaJudul?: string;
  nomorSk?: string;
  nomorSertifikat?: string;
  nomorIdPelantikan?: string;
  sesiPelantikan?: string;
  tanggalPelantikan?: string;
}

export type StageStatus = 'selesai' | 'berjalan' | 'terjadwal';

export interface ScheduleStage {
  number: number;
  title: string;
  macroPhase: MacroPhase;
  startDate: string;
  endDate: string;
  mode: 'Online' | 'Offline' | 'Hybrid';
  picRoles: UserRole[];
  deliverable: string;
  description: string;
  status: StageStatus;
}

export type NavTab =
  | 'beranda'
  | 'skenario'
  | 'jadwal'
  | 'sop'
  | 'peserta'
  | 'database'
  | 'batch'
  | 'rekap'
  | 'dokumen'
  | 'akun'
  | 'pengaturan';

export interface RoleDefinition {
  id: UserRole;
  name: string;
  shortName: string;
  actorExample: string;
  scopeLabel: string;
  primaryResponsibility: string;
  permissions: string[];
  allowedTabs: NavTab[];
}

export interface RegistrationLockState {
  registrationClosed: boolean;
  dataFinalized: boolean;
  validationClosed?: boolean;
  validationClosedAt?: string;
  validationClosedBy?: string;
  closedAt?: string;
  finalizedAt?: string;
  finalizedBy?: string;
}

export interface GudepBaValidasiSnapshotItem {
  noRegistrasi: string;
  namaLengkap: string;
  gender: Gender;
  golongan: Golongan;
  ntaKta: string;
  tempatLahir: string;
  tanggalLahir: string;
  namaPembina: string;
  noHpPembina: string;
}

export interface GudepBaValidasiRecord {
  id: string;
  ownerUid: string;
  accountId: string;
  batchCode?: string;
  kwarran: string;
  gudepNomor: string;
  namaPangkalan: string;
  nomorBa: string;
  locked: boolean;
  printedByName: string;
  printedAt: string;
  participantCount: number;
  participantIds: string[];
  participantsSnapshot: GudepBaValidasiSnapshotItem[];
}

export type VerificationStatus =
  | 'terverifikasi'
  | 'perlu_verifikasi'
  | 'duplikat_digabung';

export type DuplicateStatus =
  | 'menunggu_verifikasi'
  | 'digabung'
  | 'individu_berbeda'
  | 'diabaikan';

export interface GarudaMaster {
  id: string;
  idInduk: string; // Permanen, bukan nomor registrasi
  namaLengkap: string;
  namaNormalized: string;
  gender: Gender;
  tempatLahir: string;
  tanggalLahir: string;
  ntaKta: string;
  kwarranAsal: string;
  gudepAsalNomor: string;
  namaPangkalanAsal: string;
  verificationStatus: VerificationStatus;
  mergedIntoMasterId?: string;
  createdByName: string;
  verifiedByName?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GarudaParticipation {
  id: string;
  masterId: string;
  idInduk: string;
  batchId?: string;
  batchCode?: string;
  batchNumber?: 1 | 2;
  tahunSeleksi: number;
  periodeLabel: string;
  noRegistrasi: string;
  golongan: Golongan;
  kwarran: string;
  gudepNomor: string;
  namaPangkalan: string;
  namaPembina: string;
  noHpPembina?: string;
  tanggalDaftar: string;
  status: ParticipantStatus;
  adminReviewer?: string;
  adminReviewDate?: string;
  adminSummaryNote?: string;
  interviewReviewer?: string;
  interviewReviewDate?: string;
  interviewSummaryNote?: string;
  interviewAverage?: number;
  gelarKaryaJudul?: string;
  nomorSk?: string;
  nomorSertifikat?: string;
  nomorIdPelantikan?: string;
  sesiPelantikan?: string;
  tanggalPelantikan?: string;
  assignedAdminAssessorId?: string;
  registeredByAccountId?: string;
  isArchivedPeriod: boolean;
  sourceParticipantId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DuplicateReport {
  id: string;
  primaryMasterId: string;
  candidateMasterId: string;
  matchScore: number; // 0-100
  matchReasons: string[];
  status: DuplicateStatus;
  resolutionNote?: string;
  resolvedByName?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type AuditEntityType =
  | 'garudaMaster'
  | 'garudaParticipation'
  | 'duplicateReport'
  | 'periode'
  | 'export'
  | 'system';

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType: AuditEntityType;
  entityId: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  summary: string;
  periodYear?: number;
  timestamp: string;
}

export type BatchStatus = 'draft' | 'aktif' | 'ditutup' | 'arsip';

export interface SelectionBatch {
  id: string;
  batchCode: string;
  tahun: number;
  batchNumber: 1 | 2;
  namaBatch: string;
  tanggalMulaiDaftar: string;
  tanggalTutupDaftar: string;
  tanggalPelantikan: string;
  skNomorPrefix?: string;
  catatan?: string;
  status: BatchStatus;
  registrationClosed: boolean;
  dataFinalized: boolean;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomInterviewTemplate {
  golongan: Golongan;
  fileName: string;
  fileSize: number;
  base64Data: string;
  sheetName: string;
  detectedHeaders: string[];
  hasNoRegColumn: boolean;
  detectedScoreColumns: number;
  headerRowIndex: number;
  note?: string;
  uploadedBy: string;
  uploadedAt: string;
}

export type CustomInterviewTemplatesMap = Partial<Record<Golongan, CustomInterviewTemplate>>;

export interface AppSettings {
  appName: string;
  appSubtitle: string;
  organizationName: string;
  organizationShortName: string;
  loginHeadline: string;
  loginDescription: string;
  pelantikanTitle: string;
  footerText: string;
  logoUrl: string;
  bannerUrl: string;
  pelantikanImageUrl: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface StaffInvite {
  id: string;
  email: string;
  nama: string;
  role: Exclude<UserRole, 'gudep'>;
  kwarran?: string;
  golonganPenilai?: Golongan;
  noHp?: string;
  claimed: boolean;
  claimedByUid?: string;
  claimedAt?: string;
  invitedByName: string;
  invitedByUid: string;
  createdAt: string;
  updatedAt: string;
}
