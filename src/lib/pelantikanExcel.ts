import * as XLSX from 'xlsx';
import { GOLONGAN_ORDER, STATUS_META } from '../data/sopData';
import type { Golongan, Participant } from '../types';

export interface PelantikanImportRow {
  participant: Participant;
  sheet: string;
  rowNumber: number;
  prevCode: string;
  nextCode: string;
  changed: boolean;
}

export interface PelantikanSkippedRow {
  sheet: string;
  rowNumber: number;
  noRegistrasi: string;
  nama: string;
  reason: string;
}

export interface PelantikanImportResult {
  matchedRows: PelantikanImportRow[];
  skippedRows: PelantikanSkippedRow[];
  errors: string[];
}

const HEADERS = [
  'No.',
  'No. Registrasi',
  'Nama Lengkap',
  'Putra/Putri',
  'Golongan',
  'NTA Ayo Pramuka',
  'Kwarran',
  'Nomor Gudep',
  'Pangkalan',
  'Status',
  'ID Pelantikan (Banjar-Saf)',
];

const COL_WIDTHS = [
  { wch: 5 },
  { wch: 20 },
  { wch: 28 },
  { wch: 12 },
  { wch: 13 },
  { wch: 22 },
  { wch: 18 },
  { wch: 14 },
  { wch: 26 },
  { wch: 22 },
  { wch: 24 },
];

const BANJAR_SAF_RE = /^\d{1,3}\s*[-]?\s*[A-Z]$/i;

function normalizeHeader(raw: unknown): string {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function normalizeLookupKey(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

function sanitizeFilePart(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normalizeBanjarSafCode(raw: string): string {
  const trimmed = raw.trim().slice(0, 64);
  if (BANJAR_SAF_RE.test(trimmed)) {
    return trimmed.replace(/\s+/g, '').toUpperCase();
  }
  return trimmed;
}

function getParticipantCurrentPelantikanCode(p: Participant): string {
  const seat = (p.sesiPelantikan || '').trim();
  if (seat) return seat;
  const legacyId = (p.nomorIdPelantikan || '').trim();
  if (legacyId && BANJAR_SAF_RE.test(legacyId)) return legacyId.replace(/\s+/g, '').toUpperCase();
  return '';
}

function buildSheetForGolongan(list: Participant[]): XLSX.WorkSheet {
  const sorted = [...list].sort((a, b) =>
    a.noRegistrasi.localeCompare(b.noRegistrasi, 'id', { numeric: true, sensitivity: 'base' })
  );

  const rows: Array<Array<string | number>> = [HEADERS];
  sorted.forEach((p, idx) => {
    rows.push([
      idx + 1,
      p.noRegistrasi,
      p.namaLengkap,
      p.gender,
      p.golongan,
      p.ntaKta,
      p.kwarran,
      p.gudepNomor,
      p.namaPangkalan,
      STATUS_META[p.status]?.label || p.status,
      getParticipantCurrentPelantikanCode(p),
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = COL_WIDTHS;
  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  return ws;
}

/**
 * Mengunduh file Excel (.xlsx) daftar peserta per golongan (atau semua golongan dalam 4 sheet)
 * siap diisi kolom "ID Pelantikan (Banjar-Saf)" contoh: 25A (25 = Banjar, A = Saf).
 */
export function exportPelantikanExcelByGolongan(
  golongan: Golongan | 'Semua',
  participants: Participant[],
  batchCodeLabel?: string
): { fileName: string; totalExported: number } {
  const wb = XLSX.utils.book_new();
  const targets: Golongan[] = golongan === 'Semua' ? [...GOLONGAN_ORDER] : [golongan];
  let totalExported = 0;

  for (const g of targets) {
    const group = participants.filter((p) => p.golongan === g);
    totalExported += group.length;
    const ws = buildSheetForGolongan(group);
    XLSX.utils.book_append_sheet(wb, ws, g);
  }

  const labelPart =
    golongan === 'Semua' ? 'semua_golongan' : sanitizeFilePart(golongan);
  const batchPart = batchCodeLabel ? `_${sanitizeFilePart(batchCodeLabel)}` : '';
  const fileName = `id_pelantikan_${labelPart}${batchPart}.xlsx`;

  XLSX.writeFile(wb, fileName);
  return { fileName, totalExported };
}

function findHeaderRow(matrix: unknown[][]): {
  rowIndex: number;
  regCol: number;
  ntaCol: number;
  namaCol: number;
  codeCol: number;
} | null {
  const maxScan = Math.min(matrix.length, 15);
  for (let r = 0; r < maxScan; r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;
    let regCol = -1;
    let ntaCol = -1;
    let namaCol = -1;
    let codeCol = -1;

    row.forEach((cell, c) => {
      const h = normalizeHeader(cell);
      if (!h) return;
      if (
        regCol === -1 &&
        (h === 'noregistrasi' || h === 'noreg' || h === 'nomorregistrasi' || h === 'registrasi')
      ) {
        regCol = c;
      } else if (
        ntaCol === -1 &&
        (h === 'ntaayopramuka' || h === 'ntakta' || h === 'nta' || h === 'kta')
      ) {
        ntaCol = c;
      } else if (
        namaCol === -1 &&
        (h === 'namalengkap' || h === 'namapeserta' || h === 'nama')
      ) {
        namaCol = c;
      } else if (
        codeCol === -1 &&
        (h === 'idpelantikanbanjarsaf' ||
          h === 'noidpelantikanbanjarsaf' ||
          h === 'noidpelantikan' ||
          h === 'nomoridpelantikan' ||
          h === 'idpelantikan' ||
          h === 'kodepelantikan' ||
          h === 'kodeidpelantikan' ||
          h === 'nokursibanjarsaf' ||
          h === 'nokursi' ||
          h === 'nomorkursi' ||
          h === 'kursi' ||
          h === 'banjarsaf' ||
          h === 'sesipelantikan')
      ) {
        codeCol = c;
      }
    });

    if ((regCol !== -1 || ntaCol !== -1) && codeCol !== -1) {
      return { rowIndex: r, regCol, ntaCol, namaCol, codeCol };
    }
  }
  return null;
}

/**
 * Membaca file Excel (.xlsx/.xls/.csv) hasil pengisian kode ID Pelantikan (Banjar-Saf, contoh 25A)
 * dari Admin Kwarcab, mencocokkan berdasarkan No. Registrasi (cadangan NTA jika unik).
 */
export async function parsePelantikanExcelFile(
  file: File,
  participants: Participant[],
  targetGolongan: Golongan | 'Semua'
): Promise<PelantikanImportResult> {
  const matchedRows: PelantikanImportRow[] = [];
  const skippedRows: PelantikanSkippedRow[] = [];
  const errors: string[] = [];

  let wb: XLSX.WorkBook;
  try {
    const buffer = await file.arrayBuffer();
    wb = XLSX.read(buffer, { type: 'array' });
  } catch {
    return {
      matchedRows: [],
      skippedRows: [],
      errors: ['File tidak dapat dibaca. Pastikan format file adalah .xlsx, .xls, atau .csv yang valid.'],
    };
  }

  const byReg = new Map<string, Participant>();
  const byNta = new Map<string, Participant[]>();
  for (const p of participants) {
    const regKey = normalizeLookupKey(p.noRegistrasi);
    if (regKey) byReg.set(regKey, p);
    const ntaKey = normalizeLookupKey(p.ntaKta);
    if (ntaKey && ntaKey !== '-' && ntaKey !== '0') {
      const list = byNta.get(ntaKey) || [];
      list.push(p);
      byNta.set(ntaKey, list);
    }
  }

  const seenParticipantIds = new Set<string>();
  let foundAnyHeader = false;

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    if (matrix.length === 0) continue;

    const header = findHeaderRow(matrix);
    if (!header) continue;
    foundAnyHeader = true;

    for (let r = header.rowIndex + 1; r < matrix.length; r++) {
      const row = matrix[r];
      if (!Array.isArray(row)) continue;

      const regRaw = header.regCol !== -1 ? String(row[header.regCol] ?? '').trim() : '';
      const ntaRaw = header.ntaCol !== -1 ? String(row[header.ntaCol] ?? '').trim() : '';
      const namaRaw = header.namaCol !== -1 ? String(row[header.namaCol] ?? '').trim() : '';
      const codeRaw = String(row[header.codeCol] ?? '').trim();

      if (!regRaw && !ntaRaw && !namaRaw && !codeRaw) continue;
      if (!codeRaw) continue; // jangan hapus nilai lama jika sel kosong

      let participant: Participant | undefined;
      if (regRaw) {
        participant = byReg.get(normalizeLookupKey(regRaw));
      }
      if (!participant && ntaRaw) {
        const ntaMatches = byNta.get(normalizeLookupKey(ntaRaw)) || [];
        if (ntaMatches.length === 1) {
          participant = ntaMatches[0];
        }
      }

      if (!participant) {
        skippedRows.push({
          sheet: sheetName,
          rowNumber: r + 1,
          noRegistrasi: regRaw || ntaRaw || '-',
          nama: namaRaw || '-',
          reason: 'Peserta tidak ditemukan berdasarkan No. Registrasi atau NTA.',
        });
        continue;
      }

      if (targetGolongan !== 'Semua' && participant.golongan !== targetGolongan) {
        skippedRows.push({
          sheet: sheetName,
          rowNumber: r + 1,
          noRegistrasi: participant.noRegistrasi,
          nama: participant.namaLengkap,
          reason: `Golongan peserta (${participant.golongan}) tidak sesuai filter impor (${targetGolongan}).`,
        });
        continue;
      }

      if (seenParticipantIds.has(participant.id)) {
        skippedRows.push({
          sheet: sheetName,
          rowNumber: r + 1,
          noRegistrasi: participant.noRegistrasi,
          nama: participant.namaLengkap,
          reason: 'Duplikat peserta pada baris sebelumnya di file Excel ini.',
        });
        continue;
      }
      seenParticipantIds.add(participant.id);

      const prevCode = getParticipantCurrentPelantikanCode(participant);
      const nextCode = normalizeBanjarSafCode(codeRaw);
      const changed = nextCode !== prevCode;

      matchedRows.push({
        participant,
        sheet: sheetName,
        rowNumber: r + 1,
        prevCode,
        nextCode,
        changed,
      });
    }
  }

  if (!foundAnyHeader) {
    errors.push(
      'Header kolom tidak dikenali. Gunakan file Excel yang diunduh dari tombol "Unduh Excel Data Peserta" (minimal memiliki kolom "No. Registrasi" dan "ID Pelantikan (Banjar-Saf)").'
    );
  } else if (matchedRows.length === 0 && skippedRows.length === 0) {
    errors.push(
      'Tidak ditemukan nilai pada kolom "ID Pelantikan (Banjar-Saf)". Isi contoh kode seperti 25A pada minimal satu baris lalu unggah kembali.'
    );
  }

  return {
    matchedRows,
    skippedRows,
    errors,
  };
}
