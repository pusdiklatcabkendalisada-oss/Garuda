import * as XLSX from 'xlsx';
import type {
  AppSettings,
  Golongan,
  Participant,
  RoleDefinition,
  UserAccount,
  UserRole,
} from '../types';
import { GOLONGAN_ORDER } from './sopData';

export const ROLES: RoleDefinition[] = [
  {
    id: 'super_admin',
    name: 'Super Admin Kwarcab',
    shortName: 'Super Admin',
    actorExample: 'Kak Ketua / Andalan IT Kwarcab',
    scopeLabel: 'Kwartir Cabang Bojonegoro (Seluruh Kwarran)',
    primaryResponsibility:
      'Membuat akun non-Gudep (Admin Kwarcab, Pelatih Pusdik, Kwarran), menyetujui akun Gudep, mengatur jadwal 14 tahapan, menetapkan SK, dan mengesahkan pelantikan.',
    permissions: [
      'Buat akun Admin Kwarcab, Pelatih Pusdik, dan Kwarran',
      'Setujui / tolak pendaftaran akun Gudep',
      'Atur & perbarui Time Schedule 14 tahapan',
      'Akses penuh data seluruh 28 Kwarran',
      'Validasi akhir, tetapkan SK, & konfirmasi pelantikan',
      'Lihat & cetak seluruh Kartu Peserta, ID Pelantikan & E-Sertifikat',
    ],
    allowedTabs: ['beranda', 'skenario', 'akun', 'batch', 'jadwal', 'sop', 'peserta', 'database', 'rekap', 'dokumen', 'pengaturan'],
  },
  {
    id: 'admin_kwarcab',
    name: 'Admin Kwarcab',
    shortName: 'Admin Kwarcab',
    actorExample: 'Kak Staf Binamuda Kwarcab Bojonegoro',
    scopeLabel: 'Kwartir Cabang Bojonegoro',
    primaryResponsibility:
      'Menyetujui akun Gudep, mengelola wawancara golongan Penegak & Pandega (unduh/unggah Excel per golongan), memperbarui format template Excel wawancara terbaru, memvalidasi kelulusan, serta menerbitkan ID Pelantikan dan E-Sertifikat.',
    permissions: [
      'Verifikasi & setujui / tolak akun Gudep pendaftar baru',
      'Monitor & kelola pendaftaran peserta semua Kwarran',
      'Unduh form & unggah nilai wawancara Excel golongan Penegak & Pandega',
      'Unggah & perbarui template form penilaian wawancara terbaru tiap golongan',
      'Input / perbarui nilai wawancara Penegak & Pandega',
      'Validasi data peserta lulus, tetapkan sesi pelantikan & E-Sertifikat',
    ],
    allowedTabs: ['beranda', 'skenario', 'akun', 'jadwal', 'sop', 'peserta', 'database', 'rekap', 'dokumen'],
  },
  {
    id: 'pelatih_pusdik',
    name: 'Pelatih Pusdik',
    shortName: 'Pelatih Pusdik',
    actorExample: 'Kak Drs. Hendro Wibowo (Pusdiklatcab)',
    scopeLabel: 'Penilai Seleksi Administrasi',
    primaryResponsibility:
      'Memeriksa keabsahan seluruh file bukti administrasi (termasuk 20/25/45 file sertifikat TKK) sesuai SOP tiap golongan dan memberikan catatan klarifikasi/revisi.',
    permissions: [
      'Periksa checklist SOP & daftar file bukti per peserta',
      'Beri status Memenuhi / Perlu Revisi / Tidak Memenuhi per butir',
      'Tulis catatan klarifikasi & rekomendasi Lolos Administrasi',
      'Akses referensi resmi SOP 4 golongan (PDF)',
    ],
    allowedTabs: ['beranda', 'peserta', 'sop', 'jadwal', 'skenario'],
  },
  {
    id: 'kwarran',
    name: 'Kwarran',
    shortName: 'Kwarran',
    actorExample: 'Kak Andalan Ranting Sukosewu',
    scopeLabel: 'Rekap & Wawancara Siaga/Penggalang',
    primaryResponsibility:
      'Memantau peserta wilayah Kwarran serta mengelola seleksi wawancara golongan Siaga & Penggalang (unduh/unggah form Excel terpisah tiap golongan). Wawancara Penegak & Pandega dikelola Admin Kwarcab.',
    permissions: [
      'Monitor rekap jumlah peserta per Gudep & Golongan di Kwarran',
      'Unduh template Excel (.xlsx) wawancara terpisah: Siaga & Penggalang',
      'Unggah hasil penilaian wawancara manual Siaga & Penggalang per golongan',
      'Input / perbarui nilai wawancara peserta Siaga & Penggalang wilayah Kwarran',
      'Pantau daftar peserta yang memerlukan revisi / klarifikasi',
      'Lihat Time Schedule 14 tahapan & SOP',
    ],
    allowedTabs: ['beranda', 'rekap', 'peserta', 'jadwal', 'sop', 'skenario'],
  },
  {
    id: 'gudep',
    name: 'Gudep',
    shortName: 'Gudep',
    actorExample: 'Operator Gudep SMAN 1 Sukosewu (24.073/24.074)',
    scopeLabel: 'Pangkalan / Gugus Depan',
    primaryResponsibility:
      'Mendaftar akun Gudep mandiri. Setelah disetujui Admin Kwarcab, Gudep dapat mendaftarkan calon Pramuka Garuda dengan mengunggah semua berkas administrasi (1 file per bukti & sertifikat TKK), mencetak Kartu Peserta, ID Pelantikan, dan E-Sertifikat.',
    permissions: [
      'Daftarkan calon Pramuka Garuda (khusus akun Disetujui)',
      'Unggah 1 file per bukti SOP & seluruh sertifikat TKK (20/25/45)',
      'Perbaiki berkas jika berstatus Perlu Klarifikasi',
      'Cetak Kartu Peserta, ID Pelantikan, dan E-Sertifikat',
    ],
    allowedTabs: ['beranda', 'peserta', 'dokumen', 'sop', 'jadwal', 'skenario'],
  },
];

export const ROLE_MAP: Record<UserRole, RoleDefinition> = ROLES.reduce(
  (acc, r) => {
    acc[r.id] = r;
    return acc;
  },
  {} as Record<UserRole, RoleDefinition>
);

export const ASSET_BANNER = '/src/assets/images/bojonegoro_scout_banner_1798589610628.jpg';
export const ASSET_SEAL = '/src/assets/images/garuda_seal_ornament_1798589609475.jpg';
export const ASSET_PELANTIKAN = '/src/assets/images/pelantikan_hall_stage_1798589610574.jpg';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  appName: 'SIGARUDA',
  appSubtitle: 'Uji Kecakapan Pramuka Garuda',
  organizationName: 'Kwartir Cabang Gerakan Pramuka Bojonegoro',
  organizationShortName: 'Kwarcab Gerakan Pramuka Bojonegoro',
  loginHeadline: 'Portal Uji Kecakapan Pramuka Garuda',
  loginDescription:
    'Pendaftaran mandiri untuk Gugus Depan, verifikasi administrasi Pelatih Pusdik, penilaian wawancara berbasis golongan (template Excel), rekapitulasi, hingga pelantikan dan E-Sertifikat.',
  pelantikanTitle: 'Pelantikan Pramuka Garuda Bojonegoro',
  footerText: 'Kwartir Cabang Gerakan Pramuka Bojonegoro · Uji Kecakapan Pramuka Garuda',
  logoUrl: ASSET_SEAL,
  bannerUrl: ASSET_BANNER,
  pelantikanImageUrl: ASSET_PELANTIKAN,
};

// In-memory object URL cache so real files uploaded in the current browser session can be previewed
const sessionFileUrlMap = new Map<string, string>();

export function registerSessionFilePreview(key: string, file: File): string {
  const existing = sessionFileUrlMap.get(key);
  if (existing) {
    URL.revokeObjectURL(existing);
  }
  const url = URL.createObjectURL(file);
  sessionFileUrlMap.set(key, url);
  return url;
}

export function getSessionFilePreview(key: string): string | undefined {
  return sessionFileUrlMap.get(key);
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function exportParticipantsExcel(
  rows: Array<{
    noRegistrasi: string;
    namaLengkap: string;
    gender: string;
    golongan: string;
    ntaKta: string;
    kwarran: string;
    gudepNomor: string;
    namaPangkalan: string;
    status: string;
    interviewAverage?: number;
    nomorSertifikat?: string;
  }>,
  filename = 'rekap_pramuka_garuda_bojonegoro.xlsx'
) {
  const headers = [
    'No Registrasi',
    'Nama Lengkap',
    'Putra/Putri',
    'Golongan',
    'NTA Ayo Pramuka',
    'Kwarran',
    'Nomor Gudep',
    'Pangkalan',
    'Status',
    'Rata-rata Wawancara',
    'Nomor E-Sertifikat',
  ];
  const dataRows: Array<Array<string | number>> = rows.map((r) => [
    String(r.noRegistrasi ?? ''),
    String(r.namaLengkap ?? ''),
    String(r.gender ?? ''),
    String(r.golongan ?? ''),
    String(r.ntaKta ?? ''),
    String(r.kwarran ?? ''),
    String(r.gudepNomor ?? ''),
    String(r.namaPangkalan ?? ''),
    String(r.status ?? ''),
    r.interviewAverage ?? '',
    String(r.nomorSertifikat ?? ''),
  ]);
  const aoa: Array<Array<string | number>> = [headers, ...dataRows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = headers.map((header, colIdx) => {
    let maxLen = header.length;
    for (const row of dataRows) {
      const len = String(row[colIdx] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(Math.max(maxLen + 2, 12), 45) };
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data Peserta');
  const xlsxFilename = filename.toLowerCase().endsWith('.xlsx')
    ? filename
    : `${filename.replace(/\.csv$/i, '')}.xlsx`;
  XLSX.writeFile(wb, xlsxFilename);
}

function normalizeToken(value?: string): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, '');
}

/**
 * Single source of truth for participant data visibility:
 * - Super Admin & Admin Kwarcab: seluruh peserta
 * - Kwarran: hanya peserta dari Kwarran tersebut pada batch aktif
 * - Gudep: hanya peserta milik Gudep tersebut pada batch aktif
 * - Pelatih Pusdik (penilai administrasi): hanya peserta yang ditugaskan Admin Kwarcab pada batch aktif
 */
export function filterParticipantsForUser(
  participants: Participant[],
  user: UserAccount,
  activeBatchId?: string | null
): Participant[] {
  if (user.role === 'super_admin' || user.role === 'admin_kwarcab') {
    return participants;
  }

  // Untuk Gudep, Kwarran, dan Pelatih Pusdik: wajib hanya batch yang aktif saja
  let batchScoped = participants;
  if (activeBatchId !== undefined) {
    if (!activeBatchId) return [];
    batchScoped = participants.filter((p) => p.batchId === activeBatchId);
  }

  if (user.role === 'kwarran') {
    const userKw = normalizeToken(user.kwarran);
    return batchScoped.filter((p) => normalizeToken(p.kwarran) === userKw);
  }
  if (user.role === 'gudep') {
    const userKw = normalizeToken(user.kwarran);
    const userGudep = normalizeToken(user.gudepNomor);
    return batchScoped.filter((p) => {
      if (p.registeredByAccountId && p.registeredByAccountId === user.id) {
        return true;
      }
      return (
        Boolean(userGudep) &&
        normalizeToken(p.gudepNomor) === userGudep &&
        normalizeToken(p.kwarran) === userKw
      );
    });
  }
  if (user.role === 'pelatih_pusdik') {
    return batchScoped.filter((p) => p.assignedAdminAssessorId === user.id);
  }
  return [];
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Kunci identitas Gugus Depan untuk mengelompokkan peserta dari Gudep yang sama.
 */
function getParticipantGudepKey(p: Pick<Participant, 'registeredByAccountId' | 'kwarran' | 'gudepNomor' | 'namaPangkalan'>): string {
  if (p.registeredByAccountId) {
    return `acc:${p.registeredByAccountId}`;
  }
  const kw = normalizeToken(p.kwarran);
  const nomor = normalizeToken(p.gudepNomor);
  if (nomor) {
    return `gd:${kw}:${nomor}`;
  }
  return `pk:${kw}:${normalizeToken(p.namaPangkalan)}`;
}

/**
 * Mengembalikan hanya Pelatih Pusdik aktif yang khusus menilai golongan tersebut.
 * Menjamin aturan tegas: satu pelatih hanya menilai satu golongan yang sama.
 */
export function getEligibleAdminAssessors(
  golongan: Golongan,
  accounts: UserAccount[]
): UserAccount[] {
  return accounts.filter(
    (a) =>
      a.role === 'pelatih_pusdik' &&
      a.status === 'disetujui' &&
      a.golonganPenilai === golongan
  );
}

/**
 * Memilih Pelatih Pusdik untuk peserta baru:
 * 1) Hanya pelatih dari golongan yang sama.
 * 2) Jika sudah ada peserta dari Gudep & golongan yang sama, prioritaskan pelatih yang sama.
 * 3) Jika belum ada, pilih acak di antara pelatih dengan beban paling sedikit.
 */
export function pickBalancedAdminAssessorForGolongan(
  golongan: Golongan,
  participants: Participant[],
  accounts: UserAccount[],
  newParticipant?: Pick<Participant, 'registeredByAccountId' | 'kwarran' | 'gudepNomor' | 'namaPangkalan'>
): string | undefined {
  const eligible = getEligibleAdminAssessors(golongan, accounts);
  if (eligible.length === 0) return undefined;

  const eligibleIds = new Set(eligible.map((a) => a.id));
  const counts = new Map<string, number>();
  for (const assessor of eligible) {
    counts.set(assessor.id, 0);
  }

  const sameGudepCounts = new Map<string, number>();
  const newGudepKey = newParticipant ? getParticipantGudepKey(newParticipant) : null;

  for (const p of participants) {
    if (p.golongan === golongan && p.assignedAdminAssessorId && eligibleIds.has(p.assignedAdminAssessorId)) {
      counts.set(p.assignedAdminAssessorId, (counts.get(p.assignedAdminAssessorId) || 0) + 1);
      if (newGudepKey && getParticipantGudepKey(p) === newGudepKey) {
        sameGudepCounts.set(
          p.assignedAdminAssessorId,
          (sameGudepCounts.get(p.assignedAdminAssessorId) || 0) + 1
        );
      }
    }
  }

  // Prioritas: peserta dari Gudep yang sama sebisa mungkin dinilai oleh pelatih yang sama
  if (sameGudepCounts.size > 0) {
    let maxSame = 0;
    for (const c of sameGudepCounts.values()) {
      if (c > maxSame) maxSame = c;
    }
    const preferred = eligible.filter((a) => (sameGudepCounts.get(a.id) || 0) === maxSame);
    let minPreferredLoad = Infinity;
    for (const a of preferred) {
      const load = counts.get(a.id) || 0;
      if (load < minPreferredLoad) minPreferredLoad = load;
    }
    const bestPreferred = preferred.filter((a) => (counts.get(a.id) || 0) === minPreferredLoad);
    return bestPreferred[Math.floor(Math.random() * bestPreferred.length)]?.id;
  }

  let minLoad = Infinity;
  for (const count of counts.values()) {
    if (count < minLoad) minLoad = count;
  }
  const leastLoaded = eligible.filter((a) => (counts.get(a.id) || 0) === minLoad);
  const picked = leastLoaded[Math.floor(Math.random() * leastLoaded.length)];
  return picked?.id;
}

export interface AdminDistributionSummary {
  updatedParticipants: Participant[];
  assignedCount: number;
  skippedGolongans: Golongan[];
  splitGudepCount: number;
  byGolongan: Array<{
    golongan: Golongan;
    totalParticipants: number;
    gudepCount: number;
    assessors: Array<{ id: string; nama: string; count: number; gudepCount: number }>;
  }>;
}

/**
 * Membagi tugas penilaian administrasi secara acak & seimbang antar Pelatih Pusdik:
 * 1) Satu pelatih hanya menilai satu golongan yang sama (aturan wajib).
 * 2) Peserta dari Gudep yang sama dikelompokkan agar sebisa mungkin dinilai oleh pelatih yang sama.
 * 3) Pengelompokan menggunakan LPT (Largest Processing Time) dengan urutan acak untuk hasil seimbang.
 *    Sebuah Gudep hanya dibagi jika jumlah Gudep di golongan tsb lebih sedikit dari jumlah pelatih.
 */
export function distributeAdminAssessorsRandomly(
  participants: Participant[],
  accounts: UserAccount[],
  mode: 'hanya_belum' | 'acak_ulang'
): AdminDistributionSummary {
  const nextById = new Map<string, Participant>(
    participants.map((p) => [p.id, { ...p }])
  );
  const skippedGolongans: Golongan[] = [];
  const byGolongan: AdminDistributionSummary['byGolongan'] = [];
  let assignedCount = 0;
  let splitGudepCount = 0;

  for (const golongan of GOLONGAN_ORDER) {
    const groupParticipants = participants.filter((p) => p.golongan === golongan);
    const eligible = shuffleArray(getEligibleAdminAssessors(golongan, accounts));
    const eligibleIds = new Set(eligible.map((a) => a.id));

    const allGudepKeys = new Set(groupParticipants.map((p) => getParticipantGudepKey(p)));

    if (eligible.length === 0) {
      if (groupParticipants.length > 0) {
        skippedGolongans.push(golongan);
      }
      byGolongan.push({
        golongan,
        totalParticipants: groupParticipants.length,
        gudepCount: allGudepKeys.size,
        assessors: [],
      });
      continue;
    }

    const loadMap = new Map<string, number>();
    for (const a of eligible) {
      loadMap.set(a.id, 0);
    }

    const pickLeastLoaded = () => {
      let chosen = eligible[0];
      let minLoad = loadMap.get(chosen.id) || 0;
      for (let i = 1; i < eligible.length; i++) {
        const candidate = eligible[i];
        const candidateLoad = loadMap.get(candidate.id) || 0;
        if (candidateLoad < minLoad) {
          chosen = candidate;
          minLoad = candidateLoad;
        }
      }
      return chosen;
    };

    if (mode === 'acak_ulang') {
      // Kelompokkan peserta per Gudep
      const clustersMap = new Map<string, Participant[]>();
      for (const p of groupParticipants) {
        const key = getParticipantGudepKey(p);
        const list = clustersMap.get(key) || [];
        list.push(p);
        clustersMap.set(key, list);
      }

      // Urutkan acak dulu untuk tie-breaking adil, lalu terbesar-dulu (LPT) agar beban paling seimbang
      const clusters = shuffleArray(
        Array.from(clustersMap.entries()).map(([key, members]) => ({
          key,
          members: shuffleArray(members),
        }))
      ).sort((a, b) => b.members.length - a.members.length);

      // Jika jumlah Gudep lebih sedikit dari jumlah pelatih dan peserta cukup, bagi cluster terbesar agar tidak ada pelatih kosong
      if (clusters.length > 0 && clusters.length < eligible.length && groupParticipants.length >= eligible.length) {
        const splitKeys = new Set<string>();
        while (clusters.length < eligible.length) {
          let largestIdx = -1;
          let largestLen = 1;
          for (let i = 0; i < clusters.length; i++) {
            if (clusters[i].members.length > largestLen) {
              largestLen = clusters[i].members.length;
              largestIdx = i;
            }
          }
          if (largestIdx === -1) break;
          const target = clusters[largestIdx];
          const half = Math.ceil(target.members.length / 2);
          const secondHalf = target.members.splice(half);
          clusters.push({ key: `${target.key}#split`, members: secondHalf });
          splitKeys.add(target.key);
        }
        splitGudepCount += splitKeys.size;
        clusters.sort((a, b) => b.members.length - a.members.length);
      }

      for (const cluster of clusters) {
        const chosen = pickLeastLoaded();
        for (const p of cluster.members) {
          const nextP = nextById.get(p.id);
          if (nextP) {
            nextP.assignedAdminAssessorId = chosen.id;
          }
          loadMap.set(chosen.id, (loadMap.get(chosen.id) || 0) + 1);
          assignedCount += 1;
        }
      }
    } else {
      // Mode 'hanya_belum': pertahankan penugasan yang valid & ikuti pelatih yang sama untuk Gudep yang sudah ada
      const gudepAssessorCounts = new Map<string, Map<string, number>>();
      const unassignedClustersMap = new Map<string, Participant[]>();

      for (const p of groupParticipants) {
        const key = getParticipantGudepKey(p);
        const currentId = p.assignedAdminAssessorId;
        if (currentId && eligibleIds.has(currentId)) {
          loadMap.set(currentId, (loadMap.get(currentId) || 0) + 1);
          const inner = gudepAssessorCounts.get(key) || new Map<string, number>();
          inner.set(currentId, (inner.get(currentId) || 0) + 1);
          gudepAssessorCounts.set(key, inner);
        } else {
          const list = unassignedClustersMap.get(key) || [];
          list.push(p);
          unassignedClustersMap.set(key, list);
        }
      }

      const unassignedClusters = shuffleArray(
        Array.from(unassignedClustersMap.entries()).map(([key, members]) => ({
          key,
          members: shuffleArray(members),
        }))
      ).sort((a, b) => b.members.length - a.members.length);

      for (const cluster of unassignedClusters) {
        const existingForGudep = gudepAssessorCounts.get(cluster.key);
        let chosen: UserAccount;
        if (existingForGudep && existingForGudep.size > 0) {
          // Gunakan pelatih yang sudah menilai peserta lain dari Gudep yang sama
          let maxCount = 0;
          for (const c of existingForGudep.values()) {
            if (c > maxCount) maxCount = c;
          }
          const preferred = eligible.filter((a) => (existingForGudep.get(a.id) || 0) === maxCount);
          chosen = preferred[0];
          let minLoad = loadMap.get(chosen.id) || 0;
          for (let i = 1; i < preferred.length; i++) {
            const l = loadMap.get(preferred[i].id) || 0;
            if (l < minLoad) {
              chosen = preferred[i];
              minLoad = l;
            }
          }
        } else {
          chosen = pickLeastLoaded();
        }

        for (const p of cluster.members) {
          const nextP = nextById.get(p.id);
          if (nextP) {
            nextP.assignedAdminAssessorId = chosen.id;
          }
          loadMap.set(chosen.id, (loadMap.get(chosen.id) || 0) + 1);
          assignedCount += 1;
        }
      }
    }

    // Hitung beban akhir dan jumlah Gudep per pelatih
    const finalGudepByAssessor = new Map<string, Set<string>>();
    for (const a of eligible) {
      finalGudepByAssessor.set(a.id, new Set());
    }
    for (const p of groupParticipants) {
      const nextP = nextById.get(p.id);
      const aid = nextP?.assignedAdminAssessorId;
      if (aid && finalGudepByAssessor.has(aid)) {
        finalGudepByAssessor.get(aid)!.add(getParticipantGudepKey(p));
      }
    }

    byGolongan.push({
      golongan,
      totalParticipants: groupParticipants.length,
      gudepCount: allGudepKeys.size,
      assessors: eligible
        .map((a) => ({
          id: a.id,
          nama: a.nama,
          count: loadMap.get(a.id) || 0,
          gudepCount: finalGudepByAssessor.get(a.id)?.size || 0,
        }))
        .sort((a, b) => a.nama.localeCompare(b.nama)),
    });
  }

  return {
    updatedParticipants: participants.map((p) => nextById.get(p.id) || p),
    assignedCount,
    skippedGolongans,
    splitGudepCount,
    byGolongan,
  };
}

/**
 * Kewenangan seleksi wawancara berdasarkan golongan:
 * - Siaga & Penggalang: dikelola akun Kwarran
 * - Penegak & Pandega: dikelola akun Admin Kwarcab
 * - Super Admin: akses penuh seluruh golongan
 */
export const KWARRAN_INTERVIEW_GOLONGAN: Golongan[] = ['Siaga', 'Penggalang'];
export const KWARCAB_INTERVIEW_GOLONGAN: Golongan[] = ['Penegak', 'Pandega'];

export function getInterviewAuthorityForGolongan(
  golongan: Golongan
): 'kwarran' | 'admin_kwarcab' {
  return KWARRAN_INTERVIEW_GOLONGAN.includes(golongan) ? 'kwarran' : 'admin_kwarcab';
}

export function getInterviewAuthorityLabel(golongan: Golongan): string {
  return getInterviewAuthorityForGolongan(golongan) === 'kwarran'
    ? 'Akun Kwarran'
    : 'Akun Admin Kwarcab';
}

export function canRoleScoreInterviewGolongan(role: UserRole, golongan: Golongan): boolean {
  if (role === 'super_admin') return true;
  return role === getInterviewAuthorityForGolongan(golongan);
}

export function getAllowedInterviewGolongansForRole(role: UserRole): Golongan[] {
  if (role === 'super_admin') return [...GOLONGAN_ORDER];
  if (role === 'admin_kwarcab') return [...KWARCAB_INTERVIEW_GOLONGAN];
  if (role === 'kwarran') return [...KWARRAN_INTERVIEW_GOLONGAN];
  return [];
}
