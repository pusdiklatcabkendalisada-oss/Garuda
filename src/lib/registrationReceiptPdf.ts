import { jsPDF } from 'jspdf';
import { formatTanggalIdPanjang, SOP_DATA } from '../data/sopData';
import type { AppSettings, Golongan, Participant } from '../types';

const GOLONGAN_RGB: Record<Golongan, [number, number, number]> = {
  Siaga: [21, 128, 61],
  Penggalang: [185, 28, 28],
  Penegak: [180, 130, 0],
  Pandega: [92, 58, 33],
};

function countTotalUploadedFiles(p: Participant): number {
  let count = 0;
  for (const ev of Object.values(p.adminEvaluations || {})) {
    if (ev?.uploadedFiles && ev.uploadedFiles.length > 0) {
      count += ev.uploadedFiles.length;
    } else if (ev?.fileUploaded) {
      count += 1;
    }
  }
  return count;
}

function loadImageAsPngDataUrl(src: string): Promise<string | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: string | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), 1500);
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 240;
        const scale = img.width > size ? size / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        finish(canvas.toDataURL('image/png'));
      } catch {
        finish(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    img.src = src;
  });
}

function sanitizeFileNamePart(input: string): string {
  return (input || 'peserta')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

export async function downloadRegistrationReceiptPdf(
  participant: Participant,
  appSettings: AppSettings
): Promise<string> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const marginX = 16;
  const contentW = pageW - marginX * 2;
  const [gR, gG, gB] = GOLONGAN_RGB[participant.golongan] || [35, 26, 22];

  // Top Header Band
  doc.setFillColor(35, 26, 22);
  doc.rect(0, 0, pageW, 38, 'F');
  // Gold accent strip
  doc.setFillColor(180, 122, 34);
  doc.rect(0, 38, pageW, 2.2, 'F');

  // Optional Logo
  const logoData = await loadImageAsPngDataUrl(appSettings.logoUrl);
  let headerTextX = marginX;
  if (logoData) {
    try {
      doc.setFillColor(250, 246, 235);
      doc.roundedRect(marginX, 7.5, 23, 23, 3, 3, 'F');
      doc.addImage(logoData, 'PNG', marginX + 1.5, 9, 20, 20);
      headerTextX = marginX + 29;
    } catch {
      headerTextX = marginX;
    }
  }

  doc.setTextColor(254, 243, 199);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(appSettings.organizationName.toUpperCase(), headerTextX, 13.5, {
    maxWidth: pageW - marginX - headerTextX,
  });

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('BUKTI PENDAFTARAN PESERTA', headerTextX, 22);

  doc.setTextColor(231, 229, 228);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `${appSettings.appSubtitle} · ${appSettings.appName}`,
    headerTextX,
    29
  );

  let y = 50;

  // Registration Highlight Box
  doc.setFillColor(250, 248, 245);
  doc.setDrawColor(214, 211, 209);
  doc.setLineWidth(0.4);
  doc.roundedRect(marginX, y, contentW, 26, 2.5, 2.5, 'FD');

  // Golongan color bar on left edge of highlight box
  doc.setFillColor(gR, gG, gB);
  doc.roundedRect(marginX, y, 3.2, 26, 1.5, 1.5, 'F');

  doc.setTextColor(120, 113, 108);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('NOMOR REGISTRASI PESERTA', marginX + 8, y + 7.5);

  doc.setTextColor(28, 25, 23);
  doc.setFont('courier', 'bold');
  doc.setFontSize(17);
  doc.text(participant.noRegistrasi || '-', marginX + 8, y + 16.5);

  doc.setTextColor(120, 113, 108);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    `ID Induk: ${participant.idInduk || '-'}  ·  Batch: ${participant.batchCode || '-'}`,
    marginX + 8,
    y + 22
  );

  // Right side Golongan & Status
  const badgeW = 48;
  const badgeX = pageW - marginX - badgeW - 5;
  doc.setFillColor(gR, gG, gB);
  doc.roundedRect(badgeX, y + 5.5, badgeW, 9, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`GOLONGAN ${participant.golongan.toUpperCase()}`, badgeX + badgeW / 2, y + 11.2, {
    align: 'center',
  });

  doc.setTextColor(87, 83, 78);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    `Tanggal Daftar: ${formatTanggalIdPanjang(participant.tanggalDaftar)}`,
    pageW - marginX - 5,
    y + 20.5,
    { align: 'right' }
  );

  y += 35;

  // Section 1: Identitas Peserta & Pangkalan
  const drawSectionHeading = (title: string, posY: number) => {
    doc.setFillColor(245, 245, 244);
    doc.rect(marginX, posY, contentW, 8, 'F');
    doc.setDrawColor(214, 211, 209);
    doc.line(marginX, posY + 8, pageW - marginX, posY + 8);
    doc.setTextColor(35, 26, 22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(title, marginX + 3, posY + 5.5);
    return posY + 12;
  };

  y = drawSectionHeading('A. DATA PRIBADI & PANGKALAN PESERTA', y);

  const totalFiles = countTotalUploadedFiles(participant);
  const sopTotalItems = SOP_DATA[participant.golongan]?.administrasi.length || 0;
  const rows: Array<[string, string]> = [
    ['Nama Lengkap', participant.namaLengkap || '-'],
    ['Jenis Kelamin', participant.gender === 'Putri' ? 'Putri (P)' : 'Putra (L)'],
    [
      'Tempat, Tanggal Lahir',
      `${participant.tempatLahir || '-'}, ${
        participant.tanggalLahir ? formatTanggalIdPanjang(participant.tanggalLahir) : '-'
      }`,
    ],
    ['Golongan Uji', `Pramuka ${participant.golongan} Garuda`],
    ['Nomor NTA / KTA', participant.ntaKta || '-'],
    ['Nama Pangkalan / Sekolah', participant.namaPangkalan || '-'],
    ['Nomor Gugus Depan', participant.gudepNomor || '-'],
    ['Kwartir Ranting (Kwarran)', participant.kwarran || '-'],
    ['Nama Pembina Gudep', participant.namaPembina || '-'],
    ['No. HP / WhatsApp Pembina', participant.noHpPembina || '-'],
    ['Berkas Persyaratan Terunggah', `${totalFiles} file terlampir (${sopTotalItems} butir SOP)`],
  ];

  const labelColW = 58;
  for (let i = 0; i < rows.length; i++) {
    const [label, value] = rows[i];
    const wrappedVal = doc.splitTextToSize(value, contentW - labelColW - 8);
    const rowH = Math.max(7.2, wrappedVal.length * 4.5 + 3);

    if (i % 2 === 1) {
      doc.setFillColor(250, 250, 249);
      doc.rect(marginX, y - 4, contentW, rowH, 'F');
    }

    doc.setTextColor(87, 83, 78);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.text(label, marginX + 3, y + 0.6);

    doc.setTextColor(28, 25, 23);
    doc.setFont('helvetica', i === 0 || i === 4 ? 'bold' : 'normal');
    doc.setFontSize(9.2);
    doc.text(':', marginX + labelColW, y + 0.6);
    doc.text(wrappedVal, marginX + labelColW + 3.5, y + 0.6);

    doc.setDrawColor(231, 229, 228);
    doc.setLineWidth(0.2);
    doc.line(marginX, y + rowH - 4, pageW - marginX, y + rowH - 4);
    y += rowH;
  }

  y += 6;

  // Section 2: Ringkasan Berkas Persyaratan Administrasi
  y = drawSectionHeading('B. RINGKASAN KELENGKAPAN BERKAS ADMINISTRASI', y);

  const admItems = SOP_DATA[participant.golongan]?.administrasi || [];
  const evals = participant.adminEvaluations || {};
  const filledCount = admItems.filter((item) => {
    const ev = evals[item.id];
    return Boolean(ev?.fileUploaded || (ev?.uploadedFiles && ev.uploadedFiles.length > 0));
  }).length;

  doc.setTextColor(68, 64, 60);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(
    `Total ${filledCount} dari ${admItems.length} butir administrasi telah dilengkapi berkas (${totalFiles} file).`,
    marginX + 3,
    y + 1
  );
  y += 6;

  // Compact two-column checklist summary
  const half = Math.ceil(admItems.length / 2);
  const colW = (contentW - 6) / 2;
  const startListY = y;
  let maxListY = y;

  for (let i = 0; i < admItems.length; i++) {
    const item = admItems[i];
    const col = i < half ? 0 : 1;
    const rowIdx = col === 0 ? i : i - half;
    const cx = marginX + 2 + col * (colW + 6);
    const cy = startListY + rowIdx * 5.8;
    const ev = evals[item.id];
    const count = ev?.uploadedFiles?.length || (ev?.fileUploaded ? 1 : 0);

    if (count > 0) {
      doc.setTextColor(21, 128, 61);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('[OK]', cx, cy);
    } else {
      doc.setTextColor(168, 162, 158);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text('[  - ]', cx, cy);
    }

    doc.setTextColor(41, 37, 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const shortMateri = `${item.no}. ${item.materi}${count > 0 ? ` (${count} file)` : ''}`;
    doc.text(doc.splitTextToSize(shortMateri, colW - 10)[0] || shortMateri, cx + 9, cy);
    if (cy > maxListY) maxListY = cy;
  }

  y = maxListY + 11;

  // Verification Notice Box
  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(252, 211, 77);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, y, contentW, 20, 2, 2, 'FD');

  doc.setTextColor(120, 53, 15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Catatan Penting Pendaftaran Online:', marginX + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const noticeText =
    'Simpan dokumen PDF ini sebagai bukti sah pendaftaran peserta Uji Kecakapan Pramuka Garuda. Nomor Registrasi dibuat otomatis oleh sistem dan bersifat permanen. Apabila terdapat revisi berkas, pantau status peserta melalui akun Gugus Depan pada aplikasi ' +
    appSettings.appName +
    '.';
  doc.text(doc.splitTextToSize(noticeText, contentW - 8), marginX + 4, y + 11);

  y += 30;

  // Signature area — Andalan Cabang Bidang Pramuka Garuda
  const sigY = Math.max(y, 230);
  const sigCenterX = pageW - marginX - 42;

  doc.setTextColor(28, 25, 23);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Bojonegoro, ${formatTanggalIdPanjang(participant.tanggalDaftar)}`,
    sigCenterX,
    sigY,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Andalan Cabang', sigCenterX, sigY + 6, { align: 'center' });
  doc.text('Bidang Pramuka Garuda', sigCenterX, sigY + 11, { align: 'center' });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(120, 113, 108);
  doc.text('ttd', sigCenterX, sigY + 23, { align: 'center' });

  doc.setDrawColor(68, 64, 60);
  doc.setLineWidth(0.35);
  doc.line(sigCenterX - 28, sigY + 32, sigCenterX + 28, sigY + 32);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(120, 113, 108);
  doc.text(appSettings.organizationShortName || 'Kwarcab Bojonegoro', sigCenterX, sigY + 36.5, {
    align: 'center',
  });

  // Footer
  doc.setDrawColor(214, 211, 209);
  doc.setLineWidth(0.3);
  doc.line(marginX, 281, pageW - marginX, 281);

  doc.setFontSize(7.5);
  doc.setTextColor(120, 113, 108);
  const printedNow = new Date().toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  doc.text(
    `Dokumen elektronik sah · ${appSettings.appName} · ${appSettings.organizationName}`,
    marginX,
    286
  );
  doc.text(`Diunduh: ${printedNow}`, pageW - marginX, 286, { align: 'right' });

  const fileName = `Bukti_Pendaftaran_${sanitizeFileNamePart(
    participant.noRegistrasi
  )}_${sanitizeFileNamePart(participant.namaLengkap)}.pdf`;
  doc.save(fileName);
  return fileName;
}
