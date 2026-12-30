import type {
  Golongan,
  GolonganSop,
  ParticipantStatus,
  ScheduleStage,
  TkkRequirementConfig,
} from '../types';

export const PDF_SOP_URL = '/assets/aistudio/SOP_SGTD_c65e33af.pdf';

export const KWARRAN_BOJONEGORO: string[] = [
  'Balen',
  'Baureno',
  'Bojonegoro',
  'Bubulan',
  'Dander',
  'Gayam',
  'Gondang',
  'Kalitidu',
  'Kanor',
  'Kapas',
  'Kasiman',
  'Kedewan',
  'Kedungadem',
  'Kepohbaru',
  'Malo',
  'Margomulyo',
  'Ngambon',
  'Ngasem',
  'Ngraho',
  'Padangan',
  'Purwosari',
  'Sekar',
  'Sugihwaras',
  'Sukosewu',
  'Sumberejo',
  'Tambakrejo',
  'Temayang',
  'Trucuk',
];

export const GOLONGAN_ORDER: Golongan[] = ['Siaga', 'Penggalang', 'Penegak', 'Pandega'];

export const MAX_AGE_BY_GOLONGAN: Record<Golongan, number> = {
  Siaga: 11,
  Penggalang: 16,
  Penegak: 21,
  Pandega: 26,
};

export interface AgeEligibilityResult {
  valid: boolean;
  years: number;
  months: number;
  days: number;
  maxAge: number;
  minAllowedBirthDate: string;
  message: string;
}

export function checkAgeEligibility(
  birthDateStr: string,
  pelantikanDateStr: string,
  golongan: Golongan
): AgeEligibilityResult | null {
  if (!birthDateStr || !pelantikanDateStr) return null;
  const bParts = birthDateStr.split('-').map(Number);
  const pParts = pelantikanDateStr.split('-').map(Number);
  if (bParts.length !== 3 || pParts.length !== 3) return null;
  if (bParts.some(Number.isNaN) || pParts.some(Number.isNaN)) return null;

  const [bY, bM, bD] = bParts;
  const [pY, pM, pD] = pParts;

  const maxAge = MAX_AGE_BY_GOLONGAN[golongan];

  // Exact earliest eligible birth date: (pelantikanYear - maxAge, pelantikanMonth, pelantikanDay) + 1 day
  const cutoffDate = new Date(Date.UTC(pY - maxAge, pM - 1, pD + 1));
  const minAllowedBirthDate = cutoffDate.toISOString().slice(0, 10);

  let years = pY - bY;
  let months = pM - bM;
  let days = pD - bD;

  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(Date.UTC(pY, pM - 1, 0)).getUTCDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const valid = years < maxAge;
  const isFutureBirth = years < 0;

  if (isFutureBirth) {
    return {
      valid: false,
      years: 0,
      months: 0,
      days: 0,
      maxAge,
      minAllowedBirthDate,
      message: 'Tanggal lahir tidak boleh melebihi tanggal pelantikan.',
    };
  }

  return {
    valid,
    years,
    months,
    days,
    maxAge,
    minAllowedBirthDate,
    message: valid
      ? `Memenuhi syarat ${golongan} (belum berulang tahun ke-${maxAge} pada tanggal pelantikan).`
      : `Melebihi batas usia ${golongan}! Peserta sudah berulang tahun ke-${maxAge} pada atau sebelum tanggal pelantikan.`,
  };
}

export function formatTanggalIdPanjang(dateStr: string): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function buildTkkConfig(
  prefix: string,
  utama: number,
  madya: number,
  purwa: number,
  perBidangMin: number,
  pandegaMixedPurwa = false
): TkkRequirementConfig {
  const slots: TkkRequirementConfig['slots'] = [];
  let num = 1;
  for (let i = 1; i <= utama; i++) {
    slots.push({
      slotId: `${prefix}-tkk-${num}`,
      number: num,
      label: `Sertifikat TKK #${String(num).padStart(2, '0')} (Utama)`,
      tingkat: 'Utama',
    });
    num++;
  }
  for (let i = 1; i <= madya; i++) {
    slots.push({
      slotId: `${prefix}-tkk-${num}`,
      number: num,
      label: `Sertifikat TKK #${String(num).padStart(2, '0')} (Madya)`,
      tingkat: 'Madya',
    });
    num++;
  }
  for (let i = 1; i <= purwa; i++) {
    const labelTingkat =
      utama === 0 && madya === 0
        ? ''
        : pandegaMixedPurwa
          ? ' (Purwa/Madya/Utama)'
          : ' (Purwa)';
    slots.push({
      slotId: `${prefix}-tkk-${num}`,
      number: num,
      label: `Sertifikat TKK #${String(num).padStart(2, '0')}${labelTingkat}`,
      tingkat:
        utama === 0 && madya === 0
          ? undefined
          : pandegaMixedPurwa
            ? 'Purwa/Madya/Utama'
            : 'Purwa',
    });
    num++;
  }
  return {
    total: utama + madya + purwa,
    utama,
    madya,
    purwa,
    perBidangMin,
    slots,
  };
}

export const SOP_DATA: Record<Golongan, GolonganSop> = {
  Siaga: {
    golongan: 'Siaga',
    headerColor: '#15803D',
    softBg: '#F0FDF4',
    textColor: '#14532D',
    skuRequirement: 'SKU Siaga Tata + aktif berlatih min. 2 bulan setelah dilantik',
    tkkSummary: 'Min. 4 macam tiap bidang (total min. 20 TKK)',
    tkkConfig: buildTkkConfig('sg', 0, 0, 20, 4),
    pdfPageRange: 'Halaman 1–3',
    administrasi: [
      {
        id: 'sg-adm-1',
        no: 1,
        syarat: 'KTA Ayo Pramuka',
        materi: 'KTA',
        uraian: 'Telah memiliki KTA Ayo Pramuka yang aktif.',
        buktiFisik: 'Scan KTA Ayo Pramuka.',
        evidenceSlots: [{ id: 'sg-adm-1-f1', label: 'Scan KTA Ayo Pramuka' }],
      },
      {
        id: 'sg-adm-2',
        no: 2,
        syarat: 'Aktif di Gugus depan',
        materi: 'Keaktifan',
        uraian: 'Aktif mengikuti kegiatan Pramuka di Gugus depan.',
        buktiFisik: 'Scan Surat Keterangan Keaktifan.',
        evidenceSlots: [{ id: 'sg-adm-2-f1', label: 'Scan Surat Keterangan Keaktifan' }],
      },
      {
        id: 'sg-adm-3',
        no: 3,
        syarat:
          'Telah menyelesaikan SKU tingkat Siaga Tata dan berlatih sekurang-kurangnya 2 bulan setelah dilantik',
        materi: 'SKU',
        uraian:
          '1. Telah menyelesaikan SKU Tingkat Siaga Tata dan dapat menunjukkan Buku SKU yang dimilikinya.\n2. Dapat menunjukkan Sertifikat Pelantikan sebagai Siaga Tata.',
        buktiFisik:
          '1. Scan Buku SKU Siaga.\n2. Scan Sertifikat Pelantikan Siaga Tata.\n3. Scan Daftar Hadir Latihan Rutin dalam dua bulan terakhir setelah dilantik sebagai Siaga Tata.',
        evidenceSlots: [
          { id: 'sg-adm-3-f1', label: 'Scan Buku SKU Siaga' },
          { id: 'sg-adm-3-f2', label: 'Scan Sertifikat Pelantikan Siaga Tata' },
          { id: 'sg-adm-3-f3', label: 'Scan Daftar Hadir Latihan Rutin (2 bulan)' },
        ],
      },
      {
        id: 'sg-adm-4',
        no: 4,
        syarat:
          'Telah memiliki Tanda Kecakapan Khusus (TKK) Pramuka Siaga sekurang-kurangnya 4 macam dari masing-masing bidang SKK',
        materi: 'SKK',
        uraian:
          '1. Memiliki minimal 4 macam dari masing-masing bidang SKK berikut:\n   a. Agama, mental, moral, spiritual, pembentukan pribadi dan watak\n   b. Patriotisme dan seni budaya\n   c. Keterampilan dan teknik pembangunan\n   d. Ketangkasan dan kesehatan\n   e. Sosial, perikemanusiaan, gotong royong, ketertiban masyarakat\n2. Dapat menunjukkan Surat Keterangan Lulus dari masing-masing TKK yang dimilikinya.',
        buktiFisik:
          '1. Scan Buku SKK.\n2. Scan Sertifikat / Surat Keterangan Lulus TKK (20 file terpisah, 1 file per TKK).',
        catatanKhusus:
          'Khusus Putri: karena terbatasnya Bidang I (Agama, mental, moral dan watak), TKK Bidang I boleh hanya 3 TKK, sedangkan kekurangan dapat digantikan dari TKK bidang lainnya untuk memenuhi ketentuan minimal 20 TKK.',
        evidenceSlots: [{ id: 'sg-adm-4-f1', label: 'Scan Buku SKK Siaga' }],
        isTkkGroup: true,
      },
      {
        id: 'sg-adm-5',
        no: 5,
        syarat: 'Bukti visual kepemilikan 20 jenis TKK Siaga',
        materi: 'TKK',
        uraian: 'Dapat membuktikan kepemilikan 20 jenis TKK yang terpasang pada seragam.',
        buktiFisik:
          'Foto peserta dengan mengenakan 20 TKK tampak depan, samping kanan, dan samping kiri.',
        evidenceSlots: [
          { id: 'sg-adm-5-f1', label: 'Foto Mengenakan 20 TKK Tampak Depan' },
          { id: 'sg-adm-5-f2', label: 'Foto Mengenakan 20 TKK Tampak Samping Kanan' },
          { id: 'sg-adm-5-f3', label: 'Foto Mengenakan 20 TKK Tampak Samping Kiri' },
        ],
      },
      {
        id: 'sg-adm-6',
        no: 6,
        syarat: 'Pernah mengikuti pertemuan Pramuka Siaga di kwartirnya',
        materi: 'Kecakapan Diri',
        uraian:
          'Dapat menunjukkan bukti keikutsertaannya pada pertemuan Siaga di tingkat Kwartir.',
        buktiFisik:
          'Scan sertifikat keikutsertaannya pada pertemuan Siaga di tingkat Kwartir.',
        evidenceSlots: [{ id: 'sg-adm-6-f1', label: 'Scan Sertifikat Pertemuan Siaga Kwartir' }],
      },
      {
        id: 'sg-adm-7',
        no: 7,
        syarat: 'Pernah mengikuti Perkemahan Satu Hari (Persari)',
        materi: 'Life Skill',
        uraian:
          'Dapat menunjukkan bukti keikutsertaannya pada perkemahan satu hari di Gugus depannya / Kwartir.',
        buktiFisik: 'Scan piagam penghargaan kegiatan Persari.',
        evidenceSlots: [{ id: 'sg-adm-7-f1', label: 'Scan Piagam Penghargaan Persari' }],
      },
    ],
    wawancara: [
      {
        id: 'sg-waw-1',
        no: 1,
        syarat: 'Dapat menunjukkan hasil hasta karyanya sekurang-kurangnya 3 macam',
        materi: 'Hasta Karya',
        uraian:
          '1. Dapat menunjukkan hasil Hasta Karyanya dari 3 macam bahan dasar yang berbeda.\n2. Peserta dapat mempresentasikan salah satu hasta karya yang dipilih secara acak oleh tim penguji serta menjelaskan bahan dan langkah pembuatannya secara runtut dan jelas.',
        buktiFisik: 'Hasil Hasta Karya yang dibuat (3 macam).',
      },
      {
        id: 'sg-waw-2',
        no: 2,
        syarat: 'Uji Petik SKK',
        materi: 'SKK',
        uraian:
          'Peserta dapat menyebutkan secara acak 5 dari 20 TKK yang dipilih oleh tim penguji serta menjelaskan cara dan proses penempuhannya secara jelas dan runtut.',
        buktiFisik: 'Wawancara langsung.',
      },
      {
        id: 'sg-waw-3',
        no: 3,
        syarat: 'Dapat menggunakan perangkat komputer',
        materi: 'Teknologi',
        uraian:
          '1. Mempraktikkan pembuatan sebuah paragraf di Ms Word yang disiapkan tim penguji.\n2. Membuat paragraf bebas minimal 25 kata.\n3. Durasi waktu maksimal 5 menit.',
        buktiFisik: 'Praktik langsung di komputer.',
      },
    ],
  },
  Penggalang: {
    golongan: 'Penggalang',
    headerColor: '#B91C1C',
    softBg: '#FEF2F2',
    textColor: '#7F1D1D',
    skuRequirement: 'SKU Penggalang Terap + aktif berlatih min. 3 bulan setelah dilantik',
    tkkSummary: 'Min. 5 macam tiap bidang (total min. 25 TKK: 10 Utama, 15 Madya)',
    tkkConfig: buildTkkConfig('pg', 10, 15, 0, 5),
    pdfPageRange: 'Halaman 4–7',
    administrasi: [
      {
        id: 'pg-adm-1',
        no: 1,
        syarat: 'KTA Ayo Pramuka',
        materi: 'KTA',
        uraian: 'Telah memiliki KTA Ayo Pramuka yang aktif.',
        buktiFisik: 'Scan KTA Ayo Pramuka.',
        evidenceSlots: [{ id: 'pg-adm-1-f1', label: 'Scan KTA Ayo Pramuka' }],
      },
      {
        id: 'pg-adm-2',
        no: 2,
        syarat:
          'Telah menyelesaikan SKU tingkat Penggalang Terap dan berlatih sekurang-kurangnya 3 bulan setelah dilantik',
        materi: 'SKU',
        uraian:
          '1. Telah menyelesaikan SKU Penggalang Tingkat Terap dan dapat menunjukkan Buku SKU yang dimilikinya.\n2. Dapat menunjukkan Sertifikat Pelantikan sebagai Penggalang Tingkat Terap.',
        buktiFisik:
          '1. Scan Buku SKU Penggalang Tingkat Terap.\n2. Scan Sertifikat Pelantikan Penggalang Tingkat Terap.\n3. Scan Daftar Hadir Latihan Rutin tiga bulan terakhir setelah dilantik sebagai Penggalang Tingkat Terap.',
        evidenceSlots: [
          { id: 'pg-adm-2-f1', label: 'Scan Buku SKU Penggalang Terap' },
          { id: 'pg-adm-2-f2', label: 'Scan Sertifikat Pelantikan Penggalang Terap' },
          { id: 'pg-adm-2-f3', label: 'Scan Daftar Hadir Latihan Rutin (3 bulan)' },
        ],
      },
      {
        id: 'pg-adm-3',
        no: 3,
        syarat:
          'Menjadi contoh yang baik dalam gugus depan, rumah maupun sekolah sesuai Trisatya dan Dasa Darma',
        materi: 'Kepribadian',
        uraian:
          'Dapat menunjukkan Surat Pernyataan Berkelakuan Baik yang dibuat oleh Kepala Sekolah/Madrasah.',
        buktiFisik: 'Scan Surat Pernyataan Berkelakuan Baik dari Kepala Sekolah/Madrasah.',
        evidenceSlots: [
          { id: 'pg-adm-3-f1', label: 'Scan Surat Pernyataan Berkelakuan Baik' },
        ],
      },
      {
        id: 'pg-adm-4',
        no: 4,
        syarat:
          'Telah memiliki TKK Penggalang sekurang-kurangnya 5 macam dari masing-masing bidang (min. 2 Utama dan 3 Madya)',
        materi: 'SKK',
        uraian:
          '1. Memiliki minimal 5 macam dari masing-masing bidang SKK (agama/mental/moral, patriotisme & seni budaya, keterampilan & teknik pembangunan, ketangkasan & kesehatan, sosial & perikemanusiaan).\n2. Sekurang-kurangnya terdiri dari 2 macam Tingkat Utama dan 3 macam Tingkat Madya dari bidang yang berbeda.',
        buktiFisik:
          '1. Scan Buku SKK.\n2. Scan Sertifikat / Surat Pernyataan Lulus TKK (25 file terpisah: 10 Utama, 15 Madya).',
        catatanKhusus:
          'Khusus Putri: karena terbatasnya Bidang I (Agama, mental, moral dan watak), TKK Bidang I boleh hanya 3 TKK, sedangkan 2 TKK dapat digantikan dari bidang lainnya untuk memenuhi ketentuan minimal (10 TKK Utama & 15 TKK Madya).',
        evidenceSlots: [{ id: 'pg-adm-4-f1', label: 'Scan Buku SKK Penggalang' }],
        isTkkGroup: true,
      },
      {
        id: 'pg-adm-5',
        no: 5,
        syarat: 'Bukti visual TKU Penggalang Terap dan 25 jenis TKK',
        materi: 'TKU dan TKK',
        uraian: 'Dapat membuktikan kepemilikan TKU Tingkat Terap dan 25 jenis TKK.',
        buktiFisik:
          'Foto peserta tampak wajah dengan mengenakan 25 TKK tampak depan, samping kanan, dan samping kiri (bukti TKU).',
        evidenceSlots: [
          { id: 'pg-adm-5-f1', label: 'Foto Wajah + TKU & 25 TKK Tampak Depan' },
          { id: 'pg-adm-5-f2', label: 'Foto Mengenakan 25 TKK Tampak Samping Kanan' },
          { id: 'pg-adm-5-f3', label: 'Foto Mengenakan 25 TKK Tampak Samping Kiri' },
        ],
      },
      {
        id: 'pg-adm-6',
        no: 6,
        syarat: 'Pernah mengikuti pertemuan Pramuka Penggalang di tingkat Kwartir',
        materi: 'Kecakapan Diri',
        uraian:
          'Dapat menunjukkan bukti keikutsertaan pada pertemuan Penggalang di tingkat Kwartir.',
        buktiFisik:
          'Scan sertifikat keikutsertaan pada pertemuan Penggalang di tingkat Kwartir.',
        evidenceSlots: [
          { id: 'pg-adm-6-f1', label: 'Scan Sertifikat Pertemuan Penggalang Kwartir' },
        ],
      },
      {
        id: 'pg-adm-7',
        no: 7,
        syarat: 'Sebagai penabung yang rajin dan teratur',
        materi: 'Peduli Diri',
        uraian: 'Dapat menunjukkan bukti sebagai penabung yang rajin dan teratur.',
        buktiFisik: 'Scan Buku Tabungan atau sejenisnya.',
        evidenceSlots: [{ id: 'pg-adm-7-f1', label: 'Scan Buku Tabungan / Sejenisnya' }],
      },
    ],
    wawancara: [
      {
        id: 'pg-waw-1',
        no: 1,
        syarat: 'Menyajikan enam hasta karya dengan bahan dasar yang berbeda',
        materi: 'Keterampilan',
        uraian:
          'Peserta dapat mempresentasikan satu dari enam hasta karya secara acak yang dipilih penguji (menjelaskan bahan, langkah pembuatan, serta nilai ekonomi secara runtut dan jelas).',
        buktiFisik: '6 Hasta Karya fisik.',
      },
      {
        id: 'pg-waw-2',
        no: 2,
        syarat: 'Uji petik SKK',
        materi: 'SKK',
        uraian:
          'Dapat secara acak menyebutkan 5 jenis atau nama TKK yang dipilih tim penguji serta menjelaskan cara dan proses penempuhannya secara jelas dan runtut.',
        buktiFisik: 'Wawancara langsung.',
      },
      {
        id: 'pg-waw-3',
        no: 3,
        syarat:
          'Dapat mengoperasikan komputer dan memanfaatkan teknologi informasi internet',
        materi: 'Teknologi',
        uraian:
          'Membuat presentasi menggunakan PPT/Canva/sejenisnya, minimal 3 slide dengan memperhatikan tata letak, kesesuaian teks & gambar, animasi objek, dan transisi slide show.',
        buktiFisik: 'File presentasi (min. 3 slide).',
      },
      {
        id: 'pg-waw-4',
        no: 4,
        syarat: 'Secara aktif menggunakan salah satu bahasa internasional',
        materi: 'Bahasa Internasional',
        uraian:
          'Menyampaikan cerita secara lisan menggunakan salah satu bahasa internasional (Inggris/Arab/Mandarin/Rusia/Spanyol/Prancis) secara jelas, runtut, dan komunikatif.',
        buktiFisik: 'Wawancara / praktik lisan.',
      },
    ],
  },
  Penegak: {
    golongan: 'Penegak',
    headerColor: '#A16207',
    softBg: '#FEFCE8',
    textColor: '#713F12',
    skuRequirement: 'SKU Penegak Laksana + aktif berlatih min. 3 bulan setelah dilantik',
    tkkSummary: 'Min. 9 macam tiap bidang (total min. 45 TKK: 10 Utama, 15 Madya, 20 Purwa)',
    tkkConfig: buildTkkConfig('pt', 10, 15, 20, 9),
    pdfPageRange: 'Halaman 8–12',
    administrasi: [
      {
        id: 'pt-adm-1',
        no: 1,
        syarat: 'KTA Ayo Pramuka',
        materi: 'KTA',
        uraian: 'Telah memiliki KTA Ayo Pramuka yang aktif.',
        buktiFisik: 'Scan KTA Ayo Pramuka.',
        evidenceSlots: [{ id: 'pt-adm-1-f1', label: 'Scan KTA Ayo Pramuka' }],
      },
      {
        id: 'pt-adm-2',
        no: 2,
        syarat:
          'Telah menyelesaikan SKU tingkat Penegak Laksana dan berlatih sekurang-kurangnya 3 bulan setelah dilantik',
        materi: 'SKU',
        uraian:
          '1. Menyelesaikan SKU Tingkat Penegak Laksana dan menunjukkan Buku SKU.\n2. Menunjukkan Sertifikat Pelantikan sebagai Penegak Laksana.\n3. Aktif latihan di gugus depan selama 3 bulan setelah dilantik.',
        buktiFisik:
          '1. Scan Buku SKU Penegak.\n2. Scan Sertifikat Pelantikan Penegak Laksana.\n3. Scan Daftar Hadir Latihan Rutin tiga bulan terakhir.',
        evidenceSlots: [
          { id: 'pt-adm-2-f1', label: 'Scan Buku SKU Penegak Laksana' },
          { id: 'pt-adm-2-f2', label: 'Scan Sertifikat Pelantikan Penegak Laksana' },
          { id: 'pt-adm-2-f3', label: 'Scan Daftar Hadir Latihan Rutin (3 bulan)' },
        ],
      },
      {
        id: 'pt-adm-3',
        no: 3,
        syarat:
          'Menjadi contoh yang baik di gugus depan, rumah, sekolah/perguruan tinggi, tempat kerja, dan masyarakat',
        materi: 'Kepribadian',
        uraian:
          'Dapat menunjukkan Surat Pernyataan Berkelakuan Baik dari Kepala Sekolah/Madrasah.',
        buktiFisik: 'Scan Surat Pernyataan Berkelakuan Baik dari Kepala Sekolah/Madrasah.',
        evidenceSlots: [
          { id: 'pt-adm-3-f1', label: 'Scan Surat Pernyataan Berkelakuan Baik' },
        ],
      },
      {
        id: 'pt-adm-4',
        no: 4,
        syarat:
          'Telah memiliki TKK Penegak sekurang-kurangnya 9 macam dari masing-masing bidang (min. 2 Utama & 3 Madya)',
        materi: 'SKK',
        uraian:
          '1. Minimal 9 macam dari masing-masing 5 bidang SKK.\n2. Minimal 2 Tingkat Utama dan 3 Tingkat Madya dari bidang berbeda.\n3. Dapat ditambah dengan TKK dari Satuan Karya Pramuka (SAKA) yang diikuti.',
        buktiFisik:
          '1. Scan Buku SKK.\n2. Scan Sertifikat / Surat Pernyataan Lulus TKK (45 file terpisah: 10 Utama, 15 Madya, 20 Purwa).',
        catatanKhusus:
          'Khusus Putri: karena terbatasnya Bidang I (Agama, mental, moral dan watak), TKK Bidang I boleh hanya 3 TKK, sedangkan kekurangan dapat digantikan dari bidang lainnya untuk memenuhi minimal 45 TKK.',
        evidenceSlots: [{ id: 'pt-adm-4-f1', label: 'Scan Buku SKK Penegak' }],
        isTkkGroup: true,
      },
      {
        id: 'pt-adm-5',
        no: 5,
        syarat: 'Bukti visual kepemilikan 45 jenis TKK',
        materi: 'TKK',
        uraian: 'Dapat membuktikan kepemilikan 45 jenis TKK.',
        buktiFisik:
          'Foto peserta dengan mengenakan 45 TKK tampak depan, samping kanan, dan samping kiri.',
        evidenceSlots: [
          { id: 'pt-adm-5-f1', label: 'Foto Mengenakan 45 TKK Tampak Depan' },
          { id: 'pt-adm-5-f2', label: 'Foto Mengenakan 45 TKK Tampak Samping Kanan' },
          { id: 'pt-adm-5-f3', label: 'Foto Mengenakan 45 TKK Tampak Samping Kiri' },
        ],
      },
      {
        id: 'pt-adm-6',
        no: 6,
        syarat:
          'Pernah mengikuti pertemuan Pramuka Penegak tingkat Ranting, Cabang, atau Daerah',
        materi: 'Kepenegakan',
        uraian:
          'Dapat menunjukkan bukti keikutsertaan pada pertemuan Penegak di tingkat Kwartir.',
        buktiFisik:
          'Scan sertifikat keikutsertaan pada pertemuan Penegak di tingkat Kwartir.',
        evidenceSlots: [
          { id: 'pt-adm-6-f1', label: 'Scan Sertifikat Pertemuan Penegak Kwartir' },
        ],
      },
      {
        id: 'pt-adm-7',
        no: 7,
        syarat:
          'Tergabung dalam salah satu Satuan Karya dan mampu mengaplikasikan keterampilannya',
        materi: 'Ke-SAKA-an',
        uraian: 'Dapat menunjukkan bukti keaktifan sebagai anggota SAKA.',
        buktiFisik: 'Scan Surat keterangan terdaftar anggota SAKA atau KTA SAKA.',
        evidenceSlots: [{ id: 'pt-adm-7-f1', label: 'Scan Surat Keterangan / KTA SAKA' }],
      },
      {
        id: 'pt-adm-8',
        no: 8,
        syarat: 'Aktif membantu Pembina di Gugus Depan',
        materi: 'Bakti Diri',
        uraian: 'Dapat menunjukkan bukti sebagai pembantu pembina di Gugus Depan.',
        buktiFisik:
          '1. Scan Surat keterangan aktif membantu Pembina di Gugus Depan.\n2. Foto saat membantu Pembina.',
        evidenceSlots: [
          { id: 'pt-adm-8-f1', label: 'Scan Surat Keterangan Membantu Pembina' },
          { id: 'pt-adm-8-f2', label: 'Foto Dokumentasi Membantu Pembina' },
        ],
      },
      {
        id: 'pt-adm-9',
        no: 9,
        syarat:
          'Dapat menyelenggarakan suatu proyek produktif perseorangan atau bersama di lingkungan',
        materi: 'Wirausaha',
        uraian:
          'Menunjukkan surat keterangan dari kepala desa terkait proyek produktif yang dimiliki.',
        buktiFisik: 'Scan Surat keterangan Wirausaha dari kepala desa.',
        evidenceSlots: [{ id: 'pt-adm-9-f1', label: 'Scan Surat Keterangan Wirausaha Kades' }],
      },
      {
        id: 'pt-adm-10',
        no: 10,
        syarat: 'Sebagai penabung yang rajin dan teratur',
        materi: 'Peduli Diri',
        uraian: 'Dapat menunjukkan bukti sebagai penabung yang rajin dan teratur.',
        buktiFisik: 'Scan Buku Tabungan atau sejenisnya.',
        evidenceSlots: [{ id: 'pt-adm-10-f1', label: 'Scan Buku Tabungan / Sejenisnya' }],
      },
    ],
    wawancara: [
      {
        id: 'pt-waw-1',
        no: 1,
        syarat: 'Memahami UUD RI 1945 & UU RI Nomor 12 Tahun 2010 tentang Gerakan Pramuka',
        materi: 'UUD 1945 & UU GP',
        uraian:
          'Menyelesaikan soal Google Form tentang UUD 1945 dan UU No. 12 Tahun 2010 tentang Gerakan Pramuka (Pilihan Ganda 50 soal).',
        buktiFisik: 'Nilai Tes Online.',
      },
      {
        id: 'pt-waw-2',
        no: 2,
        syarat:
          'Dapat mengoperasikan komputer dan memanfaatkan teknologi informasi internet',
        materi: 'Teknologi',
        uraian: 'Memiliki media sosial dan aktif menggunakannya untuk kegiatan positif.',
        buktiFisik: 'Wawancara & verifikasi akun.',
      },
      {
        id: 'pt-waw-3',
        no: 3,
        syarat: 'Secara aktif menggunakan salah satu bahasa internasional',
        materi: 'Bahasa Internasional',
        uraian:
          'Pidato menggunakan salah satu bahasa internasional (Inggris, Arab, Mandarin, Rusia, Spanyol, atau Prancis) secara jelas dan runtut.',
        buktiFisik: 'Wawancara / pidato.',
      },
      {
        id: 'pt-waw-4',
        no: 4,
        syarat:
          'Mampu menampilkan kecakapan di bidang seni budaya, olahraga, ilmu pengetahuan, dan teknologi',
        materi: 'Seni Budaya',
        uraian: 'Menampilkan kecakapan di bidang Seni Budaya, Olahraga, atau IPTEK.',
        buktiFisik: 'Perform salah satu bidang.',
      },
      {
        id: 'pt-waw-5',
        no: 5,
        syarat: 'Uji petik SKK',
        materi: 'SKK',
        uraian:
          'Menjelaskan cara serta proses penempuhan 5 jenis atau nama TKK dari 45 jenis yang dipilih acak oleh tim penguji secara jelas dan runtut.',
        buktiFisik: 'Wawancara langsung.',
      },
    ],
  },
  Pandega: {
    golongan: 'Pandega',
    headerColor: '#7C2D12',
    softBg: '#FFF7ED',
    textColor: '#431407',
    skuRequirement: 'SKU Tingkat Pandega + Sertifikat Pelantikan Pandega',
    tkkSummary: 'Min. 9 macam tiap bidang (total min. 45 TKK: 10 Utama, 15 Madya, 20 Purwa/Madya/Utama)',
    tkkConfig: buildTkkConfig('pd', 10, 15, 20, 9, true),
    pdfPageRange: 'Halaman 13–17',
    administrasi: [
      {
        id: 'pd-adm-1',
        no: 1,
        syarat: 'KTA Ayo Pramuka',
        materi: 'KTA',
        uraian: 'Telah memiliki KTA Ayo Pramuka yang aktif.',
        buktiFisik: 'Scan KTA Ayo Pramuka.',
        evidenceSlots: [{ id: 'pd-adm-1-f1', label: 'Scan KTA Ayo Pramuka' }],
      },
      {
        id: 'pd-adm-2',
        no: 2,
        syarat: 'Telah menyelesaikan SKU tingkat Pandega',
        materi: 'SKU',
        uraian:
          '1. Telah menyelesaikan SKU Tingkat Pandega dan menunjukkan Buku SKU.\n2. Menunjukkan Sertifikat Pelantikan sebagai Pandega.',
        buktiFisik:
          '1. Scan Buku SKU Tingkat Pandega.\n2. Scan Sertifikat pelantikan.',
        evidenceSlots: [
          { id: 'pd-adm-2-f1', label: 'Scan Buku SKU Tingkat Pandega' },
          { id: 'pd-adm-2-f2', label: 'Scan Sertifikat Pelantikan Pandega' },
        ],
      },
      {
        id: 'pd-adm-3',
        no: 3,
        syarat:
          'Telah memiliki TKK Penegak/Pandega sekurang-kurangnya 9 macam dari masing-masing bidang (min. 2 Utama & 3 Madya)',
        materi: 'SKK',
        uraian:
          '1. Minimal 9 macam dari masing-masing 5 bidang SKK.\n2. Minimal 2 Tingkat Utama dan 3 Tingkat Madya dari bidang berbeda.\n3. Dapat ditambah dengan TKK dari Satuan Karya Pramuka (SAKA).',
        buktiFisik:
          '1. Scan Buku SKK.\n2. Scan Sertifikat / Surat Pernyataan Lulus TKK (45 file terpisah: 10 Utama, 15 Madya, 20 Purwa/Madya/Utama).',
        catatanKhusus:
          'Khusus Putri: karena terbatasnya Bidang I (Agama, mental, moral dan watak), TKK Bidang I boleh hanya 3 TKK, sedangkan kekurangan dapat digantikan dari bidang lainnya untuk memenuhi ketentuan minimal.',
        evidenceSlots: [{ id: 'pd-adm-3-f1', label: 'Scan Buku SKK Pandega' }],
        isTkkGroup: true,
      },
      {
        id: 'pd-adm-4',
        no: 4,
        syarat:
          'Menjadi contoh yang baik dalam Gerakan Pramuka, rumah, sekolah/perguruan tinggi, tempat kerja, dan masyarakat',
        materi: 'Bina Masyarakat',
        uraian: 'Menunjukkan Surat Keterangan Berkelakuan Baik dari Kepala Desa/Lurah.',
        buktiFisik: 'Scan Surat Keterangan dari Kepala Desa/Lurah.',
        evidenceSlots: [{ id: 'pd-adm-4-f1', label: 'Scan Surat Keterangan Kepala Desa/Lurah' }],
      },
      {
        id: 'pd-adm-5',
        no: 5,
        syarat:
          'Sekurang-kurangnya telah mengikuti tiga kali acara pengembangan diri yang dipilihnya',
        materi: 'Bina Diri',
        uraian:
          '1. Pertemuan Penegak/Pandega (Ranting, Cabang, Daerah, Nasional, atau Internasional).\n2. Perkemahan Wirakarya, Saka, atau bakti min. tingkat cabang.\n3. Kegiatan integrasi masyarakat atau proyek-proyek kegiatan.',
        buktiFisik:
          '1. Scan Piagam Kegiatan / Surat keterangan mengikuti kegiatan.\n2. Foto mengikuti kegiatan.',
        evidenceSlots: [
          { id: 'pd-adm-5-f1', label: 'Scan Piagam Kegiatan Pengembangan Diri #1' },
          { id: 'pd-adm-5-f2', label: 'Scan Piagam Kegiatan Pengembangan Diri #2' },
          { id: 'pd-adm-5-f3', label: 'Scan Piagam Kegiatan Pengembangan Diri #3' },
          { id: 'pd-adm-5-f4', label: 'Foto Dokumentasi Mengikuti Kegiatan' },
        ],
      },
      {
        id: 'pd-adm-6',
        no: 6,
        syarat:
          'Pernah membuat perencanaan, persiapan, pelaksanaan, pengawasan, dan penilaian kegiatan Siaga, Penggalang, dan Penegak',
        materi: 'Manajerial',
        uraian:
          '1. Membuat laporan/proposal tentang perencanaan, persiapan, pengawasan, dan penilaian kegiatan Pramuka Siaga, Penggalang, dan Penegak.\n2. Menjelaskan laporan/proposal kepada tim penilai.',
        buktiFisik:
          '1. Scan Proposal yang pernah dibuat.\n2. Scan Laporan Kegiatan yang pernah dilaksanakan.\n3. Foto kegiatan.',
        evidenceSlots: [
          { id: 'pd-adm-6-f1', label: 'Scan Proposal Kegiatan' },
          { id: 'pd-adm-6-f2', label: 'Scan Laporan Kegiatan' },
          { id: 'pd-adm-6-f3', label: 'Foto Pelaksanaan Kegiatan' },
        ],
      },
      {
        id: 'pd-adm-7',
        no: 7,
        syarat: 'Aktif membantu Pembina di gugus depan',
        materi: 'Bina Satuan',
        uraian: 'Dapat menunjukkan bukti sebagai pembantu pembina di Gugus Depan.',
        buktiFisik:
          '1. Surat Keterangan dari ketua Gudep.\n2. Video membantu membina peserta didik.',
        evidenceSlots: [
          { id: 'pd-adm-7-f1', label: 'Scan Surat Keterangan Ketua Gudep' },
          { id: 'pd-adm-7-f2', label: 'File/Bukti Video Membantu Membina' },
        ],
      },
    ],
    wawancara: [
      {
        id: 'pd-waw-1',
        no: 1,
        syarat: 'Memahami dan dapat menjelaskan dengan baik UUD RI 1945',
        materi: 'UUD 1945',
        uraian:
          '1. Menyelesaikan tes kognitif tentang UUD 1945.\n2. Menjawab pertanyaan lisan tentang UUD 1945.',
        buktiFisik: '1. Hasil tes kognitif.\n2. Hasil tanya jawab/wawancara.',
      },
      {
        id: 'pd-waw-2',
        no: 2,
        syarat: 'Dapat mengoperasikan komputer (Pengolah Kata, Angka, Presentasi)',
        materi: 'Komputer',
        uraian:
          'Praktik laptop:\n1. Membuat Undangan (Pengolah Kata).\n2. Membuat RAB kegiatan dengan rumus sederhana (Pengolah Angka).\n3. Membuat slide presentasi minimal 5 slide.\n4. Ketiga file disimpan dalam folder "nama peserta-ujikomputer".',
        buktiFisik: '1. Hasil Kerja (3 file).\n2. Hasil tanya jawab/wawancara.',
      },
      {
        id: 'pd-waw-3',
        no: 3,
        syarat: 'Memanfaatkan teknologi informasi internet & media sosial positif',
        materi: 'Teknologi Informasi',
        uraian:
          '1. Memiliki akun media sosial (IG, TikTok, FB, atau sejenisnya).\n2. Aktif publikasi kegiatan positif di media sosial.',
        buktiFisik: '1. Link akun medsos.\n2. Wawancara dengan calon Pandega Garuda.',
      },
      {
        id: 'pd-waw-4',
        no: 4,
        syarat: 'Secara aktif menggunakan salah satu bahasa internasional',
        materi: 'Bahasa Internasional',
        uraian:
          '1. Pidato menggunakan salah satu bahasa internasional (Inggris, Arab, Mandarin, Rusia, Spanyol, atau Prancis).\n2. Pidato disampaikan secara jelas dan runtut.',
        buktiFisik: 'Unjuk performance / pidato.',
      },
    ],
  },
};

export const INITIAL_SCHEDULE_STAGES: ScheduleStage[] = [
  {
    number: 1,
    title: 'Penyampaian Edaran Uji Kecakapan Pramuka Garuda',
    macroPhase: 'Pendaftaran',
    startDate: '2026-01-05',
    endDate: '2026-01-12',
    mode: 'Online',
    picRoles: ['super_admin', 'admin_kwarcab'],
    deliverable: 'Surat Edaran Resmi & Lampiran SOP',
    description:
      'Penerbitan surat edaran resmi Kwarcab Bojonegoro beserta SOP Siaga, Penggalang, Penegak, dan Pandega ke seluruh Kwarran dan Gugus Depan.',
    status: 'selesai',
  },
  {
    number: 2,
    title: 'Sosialisasi Uji Kecakapan Pramuka Garuda (Online)',
    macroPhase: 'Pendaftaran',
    startDate: '2026-01-15',
    endDate: '2026-01-16',
    mode: 'Online',
    picRoles: ['super_admin', 'admin_kwarcab', 'pelatih_pusdik'],
    deliverable: 'Materi Sosialisasi, Notula & Daftar Hadir',
    description:
      'Penjelasan teknis pendaftaran akun Gudep, persetujuan Admin Kwarcab, unggah berkas per bukti & sertifikat TKK, serta kriteria penilaian.',
    status: 'selesai',
  },
  {
    number: 3,
    title: 'Pendaftaran Uji Kecakapan Pramuka Garuda',
    macroPhase: 'Pendaftaran',
    startDate: '2026-01-19',
    endDate: '2026-02-14',
    mode: 'Online',
    picRoles: ['gudep', 'kwarran'],
    deliverable: 'Data Peserta Terdaftar & Kartu Peserta',
    description:
      'Gudep yang telah disetujui mendaftarkan calon Pramuka Garuda dengan mengunggah seluruh berkas administrasi (1 file per bukti & sertifikat TKK sesuai golongan).',
    status: 'selesai',
  },
  {
    number: 4,
    title: 'Uji Kecakapan Administrasi',
    macroPhase: 'Proses',
    startDate: '2026-02-16',
    endDate: '2026-02-28',
    mode: 'Online',
    picRoles: ['pelatih_pusdik', 'admin_kwarcab'],
    deliverable: 'Lembar Verifikasi Administrasi per Peserta',
    description:
      'Tim Pelatih Pusdik memeriksa keabsahan seluruh file bukti SKU, sertifikat TKK (20/25/45 file), KTA Ayo Pramuka, dan dokumen pendukung sesuai SOP golongan.',
    status: 'berjalan',
  },
  {
    number: 5,
    title: 'Pengumuman Hasil Uji Kecakapan Administrasi',
    macroPhase: 'Proses',
    startDate: '2026-03-02',
    endDate: '2026-03-02',
    mode: 'Online',
    picRoles: ['admin_kwarcab', 'super_admin'],
    deliverable: 'Berita Acara & Rekap Hasil Administrasi',
    description:
      'Publikasi status awal hasil verifikasi administrasi kepada seluruh Kwarran dan Gugus Depan (Memenuhi Syarat / Perlu Klarifikasi / Belum Memenuhi).',
    status: 'terjadwal',
  },
  {
    number: 6,
    title: 'Klarifikasi dan Validasi',
    macroPhase: 'Proses',
    startDate: '2026-03-03',
    endDate: '2026-03-07',
    mode: 'Hybrid',
    picRoles: ['gudep', 'pelatih_pusdik', 'admin_kwarcab'],
    deliverable: 'Perbaikan Berkas & Berita Acara Klarifikasi',
    description:
      'Masa sanggah, perbaikan scan berkas kurang jelas, dan validasi ulang bukti fisik oleh Gudep bersama Pelatih Pusdik.',
    status: 'terjadwal',
  },
  {
    number: 7,
    title: 'Pengumuman Lolos Tahap Wawancara',
    macroPhase: 'Proses',
    startDate: '2026-03-09',
    endDate: '2026-03-09',
    mode: 'Online',
    picRoles: ['admin_kwarcab', 'super_admin'],
    deliverable: 'SK Daftar Peserta Tahap Wawancara',
    description:
      'Penetapan resmi peserta yang lolos seleksi administrasi dan berhak mengikuti Uji Kecakapan Wawancara beserta pembagian jadwal ruang uji.',
    status: 'terjadwal',
  },
  {
    number: 8,
    title: 'Rakor Persiapan Uji Kecakapan Wawancara (Online)',
    macroPhase: 'Proses',
    startDate: '2026-03-11',
    endDate: '2026-03-11',
    mode: 'Online',
    picRoles: ['super_admin', 'admin_kwarcab', 'kwarran', 'pelatih_pusdik'],
    deliverable: 'Rubrik Penilaian & Pembagian Tim Penguji',
    description:
      'Koordinasi teknis penyamaan persepsi rubrik penilaian wawancara, uji petik SKK, praktik komputer, bahasa internasional, dan penjadwalan.',
    status: 'terjadwal',
  },
  {
    number: 9,
    title: 'Uji Kecakapan Wawancara',
    macroPhase: 'Proses',
    startDate: '2026-03-14',
    endDate: '2026-03-22',
    mode: 'Offline',
    picRoles: ['kwarran', 'pelatih_pusdik'],
    deliverable: 'Nilai Wawancara & Rekomendasi Penguji',
    description:
      'Pelaksanaan uji wawancara, presentasi hasta karya, uji petik SKK, praktik teknologi/komputer, tes UUD 1945/UU GP, dan bahasa internasional.',
    status: 'terjadwal',
  },
  {
    number: 10,
    title: 'Pengumuman Hasil Uji Kecakapan Wawancara',
    macroPhase: 'Kelulusan',
    startDate: '2026-03-25',
    endDate: '2026-03-25',
    mode: 'Online',
    picRoles: ['super_admin', 'admin_kwarcab'],
    deliverable: 'Daftar Calon Pramuka Garuda Memenuhi Syarat',
    description:
      'Penetapan dan publikasi hasil akhir uji kecakapan wawancara bagi seluruh peserta dari empat golongan.',
    status: 'terjadwal',
  },
  {
    number: 11,
    title: 'Validasi Data Peserta yang Dinyatakan Memenuhi Syarat',
    macroPhase: 'Kelulusan',
    startDate: '2026-03-26',
    endDate: '2026-03-31',
    mode: 'Online',
    picRoles: ['gudep', 'kwarran', 'admin_kwarcab'],
    deliverable: 'Data Final SK, ID Pelantikan & E-Sertifikat',
    description:
      'Pengecekan ejaan nama lengkap, TTL, pangkalan, nomor gudep, dan KTA Ayo Pramuka sebelum pencetakan SK, ID Peserta Pelantikan, dan E-Sertifikat.',
    status: 'terjadwal',
  },
  {
    number: 12,
    title: 'Gelar Karya Pramuka Garuda Produktif dan Membanggakan',
    macroPhase: 'Kelulusan',
    startDate: '2026-04-04',
    endDate: '2026-04-05',
    mode: 'Offline',
    picRoles: ['super_admin', 'admin_kwarcab', 'kwarran', 'gudep'],
    deliverable: 'Dokumentasi Pameran & Apresiasi Karya',
    description:
      'Ajang pameran hasta karya, proyek wirausaha produktif, dan unjuk bakat seni budaya/IPTEK calon Pramuka Garuda Bojonegoro.',
    status: 'terjadwal',
  },
  {
    number: 13,
    title: 'Rakor Persiapan Pelantikan (Offline)',
    macroPhase: 'Pelantikan',
    startDate: '2026-04-09',
    endDate: '2026-04-09',
    mode: 'Offline',
    picRoles: ['super_admin', 'admin_kwarcab', 'kwarran'],
    deliverable: 'Denah Sesi, Rundown & ID Peserta Pelantikan',
    description:
      'Rapat koordinasi tatap muka untuk finalisasi rundown upacara pelantikan, pengaturan kursi/gelombang, dan distribusi ID peserta.',
    status: 'terjadwal',
  },
  {
    number: 14,
    title: 'Pelantikan Pramuka Garuda',
    macroPhase: 'Pelantikan',
    startDate: '2026-04-18',
    endDate: '2026-04-18',
    mode: 'Offline',
    picRoles: ['super_admin', 'admin_kwarcab', 'gudep', 'kwarran'],
    deliverable: 'SK Pelantikan, Lencana Garuda & E-Sertifikat',
    description:
      'Pengucapan ulang janji dan pengukuhan resmi Pramuka Garuda oleh Ketua Kwarcab Bojonegoro serta penerbitan E-Sertifikat resmi yang dapat diunduh Gudep.',
    status: 'terjadwal',
  },
];

export const STATUS_META: Record<
  ParticipantStatus,
  {
    label: string;
    macroPhase: 'Pendaftaran' | 'Proses' | 'Kelulusan' | 'Pelantikan';
    textClass: string;
    bgClass: string;
  }
> = {
  terdaftar: {
    label: 'Terdaftar',
    macroPhase: 'Pendaftaran',
    textClass: 'text-stone-700',
    bgClass: 'bg-stone-100',
  },
  revisi_klarifikasi: {
    label: 'Perlu Klarifikasi',
    macroPhase: 'Proses',
    textClass: 'text-amber-800',
    bgClass: 'bg-amber-50',
  },
  lolos_administrasi: {
    label: 'Lolos Administrasi',
    macroPhase: 'Proses',
    textClass: 'text-sky-800',
    bgClass: 'bg-sky-50',
  },
  tidak_lolos_admin: {
    label: 'Belum Lolos Admin',
    macroPhase: 'Proses',
    textClass: 'text-red-800',
    bgClass: 'bg-red-50',
  },
  lulus_garuda: {
    label: 'Lulus Wawancara',
    macroPhase: 'Kelulusan',
    textClass: 'text-emerald-800',
    bgClass: 'bg-emerald-50',
  },
  belum_lulus_wawancara: {
    label: 'Belum Lulus Wawancara',
    macroPhase: 'Proses',
    textClass: 'text-red-800',
    bgClass: 'bg-red-50',
  },
  tervalidasi_pelantikan: {
    label: 'Tervalidasi Pelantikan',
    macroPhase: 'Pelantikan',
    textClass: 'text-indigo-800',
    bgClass: 'bg-indigo-50',
  },
  dilantik: {
    label: 'Resmi Dilantik',
    macroPhase: 'Pelantikan',
    textClass: 'text-amber-900',
    bgClass: 'bg-amber-100/80',
  },
};
