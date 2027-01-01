import type { Gender, Golongan, Participant, ParticipantStatus } from '../types';

export interface CertificateTheme {
  golongan: Golongan;
  colorName: string;
  /** Main border, title & accent color matching reference certificate PNGs */
  primary: string;
  /** Darker tone for high-contrast text labels where needed (especially Penegak yellow) */
  textAccent: string;
  /** Soft tint background for badges */
  softBg: string;
  /** Soft border color for badges */
  softBorder: string;
  /** Subtitle directly below the word "SERTIFIKAT" */
  subtitle: string;
  /** Code prefix for auto-generated certificate number */
  codePrefix: string;
  /** Subtle watermark ink color */
  watermarkColor: string;
}

export const CERTIFICATE_THEMES: Record<Golongan, CertificateTheme> = {
  Siaga: {
    golongan: 'Siaga',
    colorName: 'Hijau',
    primary: '#0B6B1D',
    textAccent: '#0B6B1D',
    softBg: '#F0FDF4',
    softBorder: '#86EFAC',
    subtitle: 'PRAMUKA SIAGA GARUDA',
    codePrefix: 'S',
    watermarkColor: 'rgba(11, 107, 29, 0.085)',
  },
  Penggalang: {
    golongan: 'Penggalang',
    colorName: 'Merah',
    primary: '#A40000',
    textAccent: '#A40000',
    softBg: '#FEF2F2',
    softBorder: '#FCA5A5',
    subtitle: 'PRAMUKA PENGGALANG GARUDA',
    codePrefix: 'G',
    watermarkColor: 'rgba(164, 0, 0, 0.08)',
  },
  Penegak: {
    golongan: 'Penegak',
    colorName: 'Kuning',
    primary: '#D4A000',
    textAccent: '#9A6F00',
    softBg: '#FEFCE8',
    softBorder: '#FDE047',
    subtitle: 'PRAMUKA PENEGAK GARUDA',
    codePrefix: 'T',
    watermarkColor: 'rgba(180, 130, 0, 0.095)',
  },
  Pandega: {
    golongan: 'Pandega',
    colorName: 'Coklat Tua',
    primary: '#4E2A14',
    textAccent: '#4E2A14',
    softBg: '#FAF5F0',
    softBorder: '#C7A994',
    subtitle: 'PRAMUKA PANDEGA GARUDA',
    codePrefix: 'D',
    watermarkColor: 'rgba(78, 42, 20, 0.085)',
  },
};

export interface CertificateVerificationRecord {
  verifyKey: string;
  noRegistrasi: string;
  namaLengkap: string;
  golongan: Golongan;
  gender: Gender;
  namaPangkalan: string;
  gudepNomor: string;
  kwarran: string;
  status: ParticipantStatus;
  nomorSertifikat: string;
  nomorSk?: string;
  tanggalPelantikan?: string;
  isOfficial: boolean;
  updatedAt: string;
}

export function normalizeCertificateVerifyKey(raw: string): string {
  return (raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

export function formatDefaultCertificateNumber(p: Participant): string {
  if (p.nomorSertifikat && p.nomorSertifikat.trim()) {
    return p.nomorSertifikat.trim();
  }
  const seqMatch = p.noRegistrasi.match(/(\d{1,4})$/);
  const seq = seqMatch ? seqMatch[1].padStart(3, '0') : '001';
  const year = p.tanggalPelantikan?.slice(0, 4) || new Date().getFullYear().toString();
  return `${seq}/PG/${year}`;
}

export function isCertificateEligibleStatus(status: ParticipantStatus): boolean {
  return status === 'lulus_garuda' || status === 'tervalidasi_pelantikan' || status === 'dilantik';
}

export function buildCertificateVerifyUrl(noRegistrasi: string): string {
  const key = normalizeCertificateVerifyKey(noRegistrasi);
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://garuda-jjjl.vercel.app';
  return `${origin}/?verify=${encodeURIComponent(key)}`;
}

/**
 * Extracts the normalized verification key from any QR scan text, full URL,
 * legacy pipe-delimited string ("SERT/...|GRD.27-B1.S-001"), or raw registration number.
 */
export function extractVerifyCodeFromScan(rawInput: string): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return '';

  // 1. Check URL query parameter ?verify=...
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const parsedUrl = new URL(trimmed);
      const q = parsedUrl.searchParams.get('verify');
      if (q) return normalizeCertificateVerifyKey(q);
    }
  } catch {
    // Fallback below
  }

  // 2. Check legacy query substring
  const queryMatch = trimmed.match(/[?&]verify=([^&#\s]+)/i);
  if (queryMatch) {
    try {
      return normalizeCertificateVerifyKey(decodeURIComponent(queryMatch[1]));
    } catch {
      return normalizeCertificateVerifyKey(queryMatch[1]);
    }
  }

  // 3. Check pipe-delimited format (e.g. "SERT/GRD-S/2026/001|GRD.27-B1.S-001")
  if (trimmed.includes('|')) {
    const parts = trimmed.split('|').map((s) => s.trim()).filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return normalizeCertificateVerifyKey(last);
  }

  return normalizeCertificateVerifyKey(trimmed);
}

export function buildVerificationRecordFromParticipant(
  p: Participant
): CertificateVerificationRecord {
  const noRegistrasi = p.noRegistrasi.trim();
  return {
    verifyKey: normalizeCertificateVerifyKey(noRegistrasi),
    noRegistrasi,
    namaLengkap: p.namaLengkap.trim(),
    golongan: p.golongan,
    gender: p.gender === 'Putri' ? 'Putri' : 'Putra',
    namaPangkalan: p.namaPangkalan.trim() || '-',
    gudepNomor: p.gudepNomor.trim() || '-',
    kwarran: p.kwarran.trim() || '-',
    status: p.status,
    nomorSertifikat: formatDefaultCertificateNumber(p),
    ...(p.nomorSk ? { nomorSk: p.nomorSk.trim() } : {}),
    ...(p.tanggalPelantikan ? { tanggalPelantikan: p.tanggalPelantikan.trim() } : {}),
    isOfficial: p.status === 'dilantik',
    updatedAt: new Date().toISOString(),
  };
}
