import * as XLSX from 'xlsx';
import { getInterviewAuthorityLabel } from '../data/roleConfig';
import { SOP_DATA, STATUS_META } from '../data/sopData';
import type {
  CustomInterviewTemplate,
  Golongan,
  InterviewEvaluation,
  Participant,
  ParticipantStatus,
} from '../types';

export interface ParsedInterviewRow {
  participant: Participant;
  updatedEvaluations: Record<string, InterviewEvaluation>;
  average: number | undefined;
  filledCount: number;
  totalItems: number;
  reviewer: string;
  summaryNote: string;
  gelarKaryaJudul: string;
  nextStatus: ParticipantStatus;
  rekomendasiRaw: string;
}

export interface InterviewImportResult {
  golongan: Golongan;
  matchedRows: ParsedInterviewRow[];
  skippedRows: Array<{ sheet: string; rowNumber: number; noRegistrasi: string; reason: string }>;
  errors: string[];
  usedCustomTemplate: boolean;
}

const MAX_TEMPLATE_SIZE_BYTES = 1.5 * 1024 * 1024; // 1.5 MB agar aman di localStorage & realtime sync

function makeScoreColumnHeader(itemId: string, no: number, materi: string): string {
  return `[${itemId}] ${no}. ${materi} (0-100)`;
}

function extractItemIdFromHeader(header: string): string | null {
  const m = header.trim().match(/^\[([a-z0-9-]+)\]/i);
  return m ? m[1] : null;
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function parseScoreCell(raw: unknown): number | null {
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const cleaned = String(raw).replace(',', '.').trim();
  const num = Number(cleaned);
  if (Number.isNaN(num)) return null;
  return Math.max(0, Math.min(100, Number(num.toFixed(1))));
}

function mapRecommendationToStatus(
  raw: string,
  currentStatus: ParticipantStatus
): ParticipantStatus {
  const norm = raw.trim().toLowerCase();
  if (!norm) return currentStatus;
  if (norm.includes('belum') || norm.includes('tidak')) {
    if (currentStatus === 'dilantik' || currentStatus === 'tervalidasi_pelantikan') {
      return currentStatus;
    }
    return 'belum_lulus_wawancara';
  }
  if (norm.includes('lulus') || norm.includes('memenuhi')) {
    if (currentStatus === 'dilantik' || currentStatus === 'tervalidasi_pelantikan') {
      return currentStatus;
    }
    return 'lulus_garuda';
  }
  return currentStatus;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

/**
 * Mencari sheet data paling sesuai untuk golongan tertentu (memprioritaskan nama sheet golongan).
 */
function pickDataSheetName(wb: XLSX.WorkBook, golongan: Golongan): string | null {
  const candidates = wb.SheetNames.filter(
    (name) => name.trim().toUpperCase() !== 'PETUNJUK'
  );
  if (candidates.length === 0) return null;
  const exact = candidates.find(
    (name) => normalizeText(name) === normalizeText(golongan)
  );
  if (exact) return exact;
  const partial = candidates.find((name) =>
    normalizeText(name).includes(normalizeText(golongan))
  );
  return partial || candidates[0];
}

/**
 * Memindai 12 baris pertama untuk menemukan baris header tabel penilaian secara fleksibel
 * (mendukung template custom terbaru dengan blok kop/judul di atas tabel).
 */
function detectHeaderRow(
  ws: XLSX.WorkSheet
): { headerRowIndex: number; headers: string[]; hasNoRegColumn: boolean } {
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  let bestRow = 0;
  let bestScore = -1;
  let bestHeaders: string[] = [];

  const maxScan = Math.min(aoa.length, 12);
  for (let r = 0; r < maxScan; r += 1) {
    const row = aoa[r] || [];
    const cells = row.map((c) => String(c ?? '').trim());
    const nonEmpty = cells.filter(Boolean);
    if (nonEmpty.length < 2) continue;

    let score = 0;
    for (const c of cells) {
      const norm = normalizeText(c);
      if (norm.includes('noregistrasi') || norm === 'noreg' || norm.includes('registrasi')) {
        score += 10;
      } else if (norm.includes('namalengkap') || norm === 'nama' || norm.includes('namapeserta')) {
        score += 6;
      } else if (extractItemIdFromHeader(c)) {
        score += 5;
      } else if (
        norm.includes('rekomendasi') ||
        norm.includes('penguji') ||
        norm.includes('catatan') ||
        norm.includes('nilai') ||
        norm.includes('skor') ||
        norm.includes('pangkalan') ||
        norm.includes('gudep')
      ) {
        score += 2;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestRow = r;
      bestHeaders = cells;
    }
  }

  if (bestHeaders.length === 0 && aoa.length > 0) {
    bestHeaders = (aoa[0] || []).map((c) => String(c ?? '').trim());
  }

  const hasNoRegColumn = bestHeaders.some((h) => {
    const n = normalizeText(h);
    return n.includes('noregistrasi') || n === 'noreg' || n.includes('registrasi');
  });

  return { headerRowIndex: bestRow, headers: bestHeaders, hasNoRegColumn };
}

function matchCriterionColumnIndex(headers: string[], golongan: Golongan): Array<{ colIdx: number; header: string; itemId: string }> {
  const sop = SOP_DATA[golongan];
  const validIds = new Set(sop.wawancara.map((i) => i.id));
  const matched: Array<{ colIdx: number; header: string; itemId: string }> = [];
  const usedCols = new Set<number>();
  const usedIds = new Set<string>();

  // 1) Prioritas utama: kode tegas [sg-waw-1], [pg-waw-2], dll.
  headers.forEach((h, colIdx) => {
    const id = extractItemIdFromHeader(h);
    if (id && validIds.has(id) && !usedIds.has(id)) {
      matched.push({ colIdx, header: h, itemId: id });
      usedCols.add(colIdx);
      usedIds.add(id);
    }
  });

  // 2) Fallback: pencocokan nama materi SOP atau nomor butir untuk template format terbaru custom
  for (const item of sop.wawancara) {
    if (usedIds.has(item.id)) continue;
    const targetNorm = normalizeText(item.materi);
    const words = item.materi
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4);

    let bestCol = -1;
    let bestHits = 0;

    headers.forEach((h, colIdx) => {
      if (usedCols.has(colIdx)) return;
      const trimmed = h.trim();
      if (!trimmed) return;
      const hNorm = normalizeText(trimmed);
      if (
        hNorm.includes('noregistrasi') ||
        hNorm.includes('namalengkap') ||
        hNorm.includes('idinduk') ||
        hNorm.includes('pangkalan') ||
        hNorm.includes('gudep') ||
        hNorm.includes('kwarran') ||
        hNorm.includes('status') ||
        hNorm.includes('gelarkarya') ||
        hNorm.includes('penguji') ||
        hNorm.includes('catatan') ||
        hNorm.includes('rekomendasi') ||
        hNorm.includes('ratarata') ||
        hNorm.includes('nilaiakhir')
      ) {
        return;
      }

      if (targetNorm.length >= 6 && (hNorm.includes(targetNorm) || targetNorm.includes(hNorm))) {
        if (100 > bestHits) {
          bestHits = 100;
          bestCol = colIdx;
        }
        return;
      }

      const lower = trimmed.toLowerCase();
      let hits = 0;
      for (const w of words) {
        if (lower.includes(w)) hits += 1;
      }
      if (new RegExp(`^${item.no}[.)\\s-]`).test(trimmed)) {
        hits += 2;
      }
      if (hits > bestHits && hits >= 2) {
        bestHits = hits;
        bestCol = colIdx;
      }
    });

    if (bestCol !== -1) {
      matched.push({ colIdx: bestCol, header: headers[bestCol], itemId: item.id });
      usedCols.add(bestCol);
      usedIds.add(item.id);
    }
  }

  return matched;
}

/**
 * Memvalidasi & membaca file template Excel format terbaru yang diunggah Admin Kwarcab
 * untuk golongan tertentu.
 */
export async function parseUploadedInterviewTemplateFile(
  file: File,
  golongan: Golongan,
  uploadedBy: string
): Promise<{ template?: CustomInterviewTemplate; error?: string }> {
  const lowerName = file.name.toLowerCase();
  if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls')) {
    return { error: 'Template harus berformat .xlsx atau .xls.' };
  }
  if (file.size > MAX_TEMPLATE_SIZE_BYTES) {
    return {
      error: 'Ukuran file template terlalu besar (maksimal 1,5 MB agar tersinkronisasi realtime dengan lancar).',
    };
  }

  try {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });
    const sheetName = pickDataSheetName(wb, golongan);
    if (!sheetName) {
      return { error: 'File Excel tidak memiliki sheet data penilaian yang valid.' };
    }
    const ws = wb.Sheets[sheetName];
    const { headerRowIndex, headers, hasNoRegColumn } = detectHeaderRow(ws);
    const detectedHeaders = headers.filter((h) => h.trim().length > 0);
    if (detectedHeaders.length === 0) {
      return { error: `Sheet "${sheetName}" kosong atau tidak memiliki baris judul kolom.` };
    }

    const scoreCols = matchCriterionColumnIndex(headers, golongan);
    const base64Data = arrayBufferToBase64(buffer);

    return {
      template: {
        golongan,
        fileName: file.name,
        fileSize: file.size,
        base64Data,
        sheetName,
        detectedHeaders,
        hasNoRegColumn,
        detectedScoreColumns: scoreCols.length,
        headerRowIndex,
        uploadedBy,
        uploadedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? `Gagal membaca template Excel: ${err.message}`
          : 'File Excel tidak dapat dibaca.',
    };
  }
}

/**
 * Mengunduh file asli template custom yang diunggah Admin Kwarcab tanpa modifikasi.
 */
export function downloadRawCustomTemplate(template: CustomInterviewTemplate): void {
  const bytes = base64ToUint8Array(template.base64Data);
  const blob = new Blob([bytes as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = template.fileName;
  a.click();
  URL.revokeObjectURL(url);
}

function buildParticipantValueForHeader(
  header: string,
  p: Participant,
  golongan: Golongan
): string | number {
  const itemId = extractItemIdFromHeader(header);
  if (itemId) {
    const val = p.interviewEvaluations[itemId]?.score;
    return typeof val === 'number' ? val : '';
  }

  const norm = normalizeText(header);
  if (norm.includes('noregistrasi') || norm === 'noreg') return p.noRegistrasi;
  if (norm.includes('idinduk')) return p.idInduk || '-';
  if (norm.includes('namalengkap') || norm === 'nama' || norm.includes('namapeserta')) {
    return p.namaLengkap;
  }
  if (norm.includes('jeniskelamin') || norm === 'lp' || norm.includes('putraputri')) {
    return p.gender === 'Putra' ? 'L' : 'P';
  }
  if (norm.includes('pangkalan')) return p.namaPangkalan;
  if (norm.includes('gudep')) return p.gudepNomor;
  if (norm.includes('kwarran')) return p.kwarran;
  if (norm.includes('status')) return STATUS_META[p.status].label;
  if (norm.includes('gelarkarya')) return p.gelarKaryaJudul || '';
  if (norm.includes('penguji')) return p.interviewReviewer || '';
  if (norm.includes('catatan')) return p.interviewSummaryNote || '';
  if (norm.includes('ratarata') || norm.includes('nilaiakhir')) {
    return typeof p.interviewAverage === 'number' ? p.interviewAverage : '';
  }
  if (norm.includes('rekomendasi') || norm.includes('keputusan') || norm === 'hasil') {
    if (
      p.status === 'lulus_garuda' ||
      p.status === 'tervalidasi_pelantikan' ||
      p.status === 'dilantik'
    ) {
      return 'Lulus';
    }
    if (p.status === 'belum_lulus_wawancara') return 'Belum Lulus';
    return '';
  }

  // Fallback jika nama kolom cocok dengan materi SOP (tanpa kode [id])
  const sop = SOP_DATA[golongan];
  for (const item of sop.wawancara) {
    const mNorm = normalizeText(item.materi);
    if (mNorm.length >= 6 && (norm.includes(mNorm) || mNorm.includes(norm))) {
      const val = p.interviewEvaluations[item.id]?.score;
      return typeof val === 'number' ? val : '';
    }
  }
  return '';
}

/**
 * Mengunduh file Excel (.xlsx) form penilaian wawancara KHUSUS SATU GOLONGAN (tiap golongan beda file).
 * Jika Admin Kwarcab telah mengunggah template format terbaru untuk golongan tersebut,
 * sistem otomatis menggunakan file template terbaru itu dan menyisipkan daftar peserta golongan terkait.
 */
export function exportInterviewExcelTemplateByGolongan(
  golongan: Golongan,
  participants: Participant[],
  scopeLabel: string,
  customTemplate?: CustomInterviewTemplate
): { usedCustom: boolean; filename: string } {
  const groupParticipants = participants.filter((p) => p.golongan === golongan);
  const safeScope = slugify(scopeLabel || 'kwarcab') || 'kwarcab';
  const safeGol = slugify(golongan);
  const filename = `form_nilai_wawancara_${safeGol}_${safeScope}.xlsx`;

  if (customTemplate) {
    const bytes = base64ToUint8Array(customTemplate.base64Data);
    const wb = XLSX.read(bytes, { type: 'array' });
    const targetSheet = wb.Sheets[customTemplate.sheetName] ? customTemplate.sheetName : pickDataSheetName(wb, golongan);

    if (targetSheet && customTemplate.hasNoRegColumn && groupParticipants.length > 0) {
      const ws = wb.Sheets[targetSheet];
      const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
      const headerRowIdx = Math.min(customTemplate.headerRowIndex, Math.max(0, aoa.length - 1));
      const headers = (aoa[headerRowIdx] || []).map((c) => String(c ?? ''));

      const populatedRows = groupParticipants.map((p) =>
        headers.map((h) => buildParticipantValueForHeader(h, p, golongan))
      );

      // Pertahankan seluruh baris kop/judul di atas & header row, lalu isi daftar peserta
      const prefixRows = aoa.slice(0, headerRowIdx + 1);
      const nextWs = XLSX.utils.aoa_to_sheet([...prefixRows, ...populatedRows]);
      if (ws['!cols']) nextWs['!cols'] = ws['!cols'];
      if (ws['!merges']) nextWs['!merges'] = ws['!merges'];
      wb.Sheets[targetSheet] = nextWs;
    }

    XLSX.writeFile(wb, filename);
    return { usedCustom: true, filename };
  }

  // Template Standar SOP Resmi (1 file khusus 1 golongan)
  const wb = XLSX.utils.book_new();
  const sop = SOP_DATA[golongan];
  const authority = getInterviewAuthorityLabel(golongan);

  const guideRows = [
    [`FORM PENILAIAN WAWANCARA PRAMUKA GARUDA — GOLONGAN ${golongan.toUpperCase()}`],
    ['Unit Pelaksana', authority],
    ['Cakupan', scopeLabel],
    ['Format', 'Template Standar SOP Kwarcab Bojonegoro'],
    ['Jumlah Peserta', String(groupParticipants.length)],
    ['Tanggal Unduh', new Date().toISOString().slice(0, 10)],
    [''],
    ['PETUNJUK PENGISIAN:'],
    [`1. File ini khusus untuk peserta golongan ${golongan}. Jangan mencampur dengan golongan lain.`],
    ['2. JANGAN mengubah nilai kolom "No Registrasi" maupun kode bertanda [kode-butir] pada judul kolom.'],
    ['3. Isi nilai angka 0 sampai 100 pada setiap kolom butir penilaian wawancara SOP.'],
    ['4. Isi kolom "Rekomendasi" dengan: Lulus atau Belum Lulus (kosongkan jika masih draf).'],
    ['5. Isi kolom "Nama Penguji", "Judul Gelar Karya", dan "Catatan Wawancara" sesuai berita acara.'],
    [`6. Simpan file (.xlsx) lalu unggah kembali pada kartu golongan ${golongan} di ${authority}.`],
  ];
  const guideWs = XLSX.utils.aoa_to_sheet(guideRows);
  guideWs['!cols'] = [{ wch: 24 }, { wch: 76 }];
  XLSX.utils.book_append_sheet(wb, guideWs, 'PETUNJUK');

  const scoreHeaders = sop.wawancara.map((item) =>
    makeScoreColumnHeader(item.id, item.no, item.materi)
  );
  const headers = [
    'No Registrasi',
    'ID Induk',
    'Nama Lengkap',
    'L/P',
    'Pangkalan',
    'Gudep',
    'Kwarran',
    'Status Saat Ini',
    ...scoreHeaders,
    'Rata-rata',
    'Judul Gelar Karya',
    'Nama Penguji',
    'Catatan Wawancara',
    'Rekomendasi (Lulus/Belum Lulus)',
  ];

  const rows = groupParticipants.map((p) => {
    const scores = sop.wawancara.map((item) => {
      const val = p.interviewEvaluations[item.id]?.score;
      return typeof val === 'number' ? val : '';
    });
    const rec =
      p.status === 'lulus_garuda' ||
      p.status === 'tervalidasi_pelantikan' ||
      p.status === 'dilantik'
        ? 'Lulus'
        : p.status === 'belum_lulus_wawancara'
          ? 'Belum Lulus'
          : '';
    return [
      p.noRegistrasi,
      p.idInduk || '-',
      p.namaLengkap,
      p.gender === 'Putra' ? 'L' : 'P',
      p.namaPangkalan,
      p.gudepNomor,
      p.kwarran,
      STATUS_META[p.status].label,
      ...scores,
      typeof p.interviewAverage === 'number' ? p.interviewAverage : '',
      p.gelarKaryaJudul || '',
      p.interviewReviewer || '',
      p.interviewSummaryNote || '',
      rec,
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = [
    { wch: 16 },
    { wch: 18 },
    { wch: 26 },
    { wch: 6 },
    { wch: 26 },
    { wch: 15 },
    { wch: 14 },
    { wch: 18 },
    ...scoreHeaders.map(() => ({ wch: 25 })),
    { wch: 11 },
    { wch: 28 },
    { wch: 24 },
    { wch: 32 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, golongan);

  XLSX.writeFile(wb, filename);
  return { usedCustom: false, filename };
}

/**
 * Membaca dan memvalidasi file Excel/CSV hasil penilaian wawancara KHUSUS SATU GOLONGAN.
 * Mendukung template standar SOP maupun template format terbaru yang diunggah Admin Kwarcab.
 */
export async function parseInterviewExcelFileByGolongan(
  file: File,
  golongan: Golongan,
  allowedParticipants: Participant[],
  allScopedParticipants: Participant[],
  scopeLabel: string,
  hasCustomTemplate = false
): Promise<InterviewImportResult> {
  const matchedRows: ParsedInterviewRow[] = [];
  const skippedRows: InterviewImportResult['skippedRows'] = [];
  const errors: string[] = [];

  try {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });

    const participantByReg = new Map<string, Participant>();
    for (const p of allowedParticipants) {
      if (p.golongan === golongan) {
        participantByReg.set(p.noRegistrasi.trim().toLowerCase(), p);
      }
    }

    const otherGolonganByReg = new Map<string, Participant>();
    for (const p of allScopedParticipants) {
      if (p.golongan !== golongan) {
        otherGolonganByReg.set(p.noRegistrasi.trim().toLowerCase(), p);
      }
    }

    const seenRegs = new Set<string>();
    const preferredSheet = pickDataSheetName(workbook, golongan);
    const sheetsToScan = preferredSheet
      ? [
          preferredSheet,
          ...workbook.SheetNames.filter(
            (n) => n !== preferredSheet && n.trim().toUpperCase() !== 'PETUNJUK'
          ),
        ]
      : [];

    for (const sheetName of sheetsToScan) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;

      const { headerRowIndex, headers, hasNoRegColumn } = detectHeaderRow(sheet);
      if (!hasNoRegColumn) continue;

      const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
      const dataRows = aoa.slice(headerRowIndex + 1);
      if (dataRows.length === 0) continue;

      const regColIdx = headers.findIndex((h) => {
        const n = normalizeText(h);
        return n.includes('noregistrasi') || n === 'noreg' || n.includes('registrasi');
      });
      if (regColIdx === -1) continue;

      const gelColIdx = headers.findIndex((h) => normalizeText(h).includes('gelarkarya'));
      const reviewerColIdx = headers.findIndex((h) => normalizeText(h).includes('penguji'));
      const noteColIdx = headers.findIndex((h) => normalizeText(h).includes('catatan'));
      const recColIdx = headers.findIndex((h) => {
        const n = normalizeText(h);
        return n.includes('rekomendasi') || n.includes('keputusan') || n === 'hasil';
      });
      const avgColIdx = headers.findIndex((h) => {
        const n = normalizeText(h);
        return n.includes('ratarata') || n.includes('nilaiakhir') || n.includes('skorakhir');
      });

      const scoreColumns = matchCriterionColumnIndex(headers, golongan);
      const sop = SOP_DATA[golongan];

      dataRows.forEach((rowArr, idx) => {
        const rowNum = headerRowIndex + idx + 2;
        const noRegRaw = String(rowArr[regColIdx] ?? '').trim();
        if (!noRegRaw) return;

        const key = noRegRaw.toLowerCase();
        const otherMatch = otherGolonganByReg.get(key);
        if (otherMatch && !participantByReg.has(key)) {
          skippedRows.push({
            sheet: sheetName,
            rowNumber: rowNum,
            noRegistrasi: noRegRaw,
            reason: `Peserta golongan ${otherMatch.golongan}, bukan ${golongan}. Unggah pada form golongan ${otherMatch.golongan}.`,
          });
          return;
        }

        const participant = participantByReg.get(key);
        if (!participant) {
          skippedRows.push({
            sheet: sheetName,
            rowNumber: rowNum,
            noRegistrasi: noRegRaw,
            reason: `Tidak ditemukan pada peserta golongan ${golongan} (${scopeLabel}).`,
          });
          return;
        }

        if (seenRegs.has(key)) {
          skippedRows.push({
            sheet: sheetName,
            rowNumber: rowNum,
            noRegistrasi: noRegRaw,
            reason: 'Duplikat baris No. Registrasi di dalam file Excel.',
          });
          return;
        }

        const nextEvals: Record<string, InterviewEvaluation> = {
          ...participant.interviewEvaluations,
        };

        let filledCount = 0;
        for (const col of scoreColumns) {
          const parsed = parseScoreCell(rowArr[col.colIdx]);
          if (parsed !== null) {
            nextEvals[col.itemId] = {
              score: parsed,
              catatan: nextEvals[col.itemId]?.catatan || '',
            };
            filledCount += 1;
          }
        }

        const existingScores = sop.wawancara
          .map((i) => nextEvals[i.id]?.score)
          .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));

        const parsedAvgCol = avgColIdx !== -1 ? parseScoreCell(rowArr[avgColIdx]) : null;
        const avg =
          existingScores.length > 0
            ? Number(
                (existingScores.reduce((a, b) => a + b, 0) / existingScores.length).toFixed(1)
              )
            : parsedAvgCol !== null
              ? parsedAvgCol
              : participant.interviewAverage;

        const rekomendasiRaw =
          recColIdx !== -1 ? String(rowArr[recColIdx] ?? '').trim() : '';
        const nextStatus = mapRecommendationToStatus(rekomendasiRaw, participant.status);
        const defaultReviewer =
          golongan === 'Siaga' || golongan === 'Penggalang'
            ? `Tim Penguji Kwarran ${participant.kwarran}`
            : 'Tim Penguji Kwarcab Bojonegoro';
        const reviewer =
          (reviewerColIdx !== -1 ? String(rowArr[reviewerColIdx] ?? '').trim() : '') ||
          participant.interviewReviewer ||
          defaultReviewer;
        const summaryNote =
          (noteColIdx !== -1 ? String(rowArr[noteColIdx] ?? '').trim() : '') ||
          participant.interviewSummaryNote ||
          '';
        const gelarKaryaJudul =
          (gelColIdx !== -1 ? String(rowArr[gelColIdx] ?? '').trim() : '') ||
          participant.gelarKaryaJudul ||
          '';

        if (
          filledCount === 0 &&
          parsedAvgCol === null &&
          !rekomendasiRaw &&
          !summaryNote
        ) {
          skippedRows.push({
            sheet: sheetName,
            rowNumber: rowNum,
            noRegistrasi: noRegRaw,
            reason: 'Belum ada nilai wawancara maupun rekomendasi yang diisi.',
          });
          return;
        }

        seenRegs.add(key);
        matchedRows.push({
          participant,
          updatedEvaluations: nextEvals,
          average: avg,
          filledCount,
          totalItems: sop.wawancara.length,
          reviewer,
          summaryNote,
          gelarKaryaJudul,
          nextStatus,
          rekomendasiRaw,
        });
      });
    }

    if (matchedRows.length === 0 && skippedRows.length === 0) {
      errors.push(
        `File Excel tidak memuat baris peserta golongan ${golongan} yang valid. Pastikan menggunakan kolom "No Registrasi" dan format template terbaru.`
      );
    }
  } catch (err) {
    errors.push(
      err instanceof Error
        ? `Gagal membaca file Excel: ${err.message}`
        : 'Format file tidak didukung. Gunakan file .xlsx, .xls, atau .csv.'
    );
  }

  return {
    golongan,
    matchedRows,
    skippedRows,
    errors,
    usedCustomTemplate: hasCustomTemplate,
  };
}
