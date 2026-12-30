import { useState } from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import { GOLONGAN_ORDER, PDF_SOP_URL, SOP_DATA } from '../data/sopData';
import type { Golongan } from '../types';

export function SopView() {
  const [activeGolongan, setActiveGolongan] = useState<Golongan>('Siaga');
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  const sop = SOP_DATA[activeGolongan];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-stone-500">
            Referensi Resmi · Kwartir Cabang Gerakan Pramuka Bojonegoro
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 mt-1">
            SOP Uji Kecakapan Pramuka Garuda
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Standar Operasional Prosedur seleksi administrasi dan seleksi wawancara untuk golongan
            Siaga, Penggalang, Penegak, dan Pandega.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowPdfPreview((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            {showPdfPreview ? 'Tutup Pratinjau PDF' : 'Pratinjau Dokumen PDF'}
          </button>
          <a
            href={PDF_SOP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] whitespace-nowrap shrink-0"
          >
            Buka PDF Asli
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Inline PDF Preview */}
      {showPdfPreview && (
        <section className="border border-stone-200 bg-white overflow-hidden">
          <div className="px-5 py-3 border-b border-stone-200 bg-stone-50 flex items-center justify-between text-xs text-stone-600">
            <span>Dokumen sumber: SOP Uji Kecakapan Siaga, Penggalang, Penegak, dan Pandega</span>
            <span className="font-mono tabular-nums">{sop.pdfPageRange}</span>
          </div>
          <iframe
            src={PDF_SOP_URL}
            title="Dokumen SOP Uji Kecakapan Pramuka Garuda Bojonegoro"
            className="w-full h-[540px] bg-stone-100"
          />
        </section>
      )}

      {/* Segmented Golongan Tabs */}
      <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-md w-fit overflow-x-auto max-w-full">
        {GOLONGAN_ORDER.map((g) => {
          const active = activeGolongan === g;
          return (
            <button
              key={g}
              onClick={() => setActiveGolongan(g)}
              className={`px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {g} Garuda
            </button>
          );
        })}
      </div>

      {/* Summary Banner matching official PDF header color */}
      <section className="border border-stone-200 bg-white overflow-hidden">
        <div
          className="px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          style={{ backgroundColor: sop.headerColor }}
        >
          <div>
            <h2 className="text-lg font-bold">
              Standar Operasional Prosedur — Pramuka {sop.golongan} Garuda
            </h2>
            <p className="text-xs text-white/90 mt-0.5">
              Kwartir Cabang Gerakan Pramuka Bojonegoro · Sumber {sop.pdfPageRange}
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-white/90 whitespace-nowrap">
            {sop.administrasi.length} Administrasi · {sop.wawancara.length} Wawancara
          </div>
        </div>
        <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-2 gap-4 bg-stone-50/70 border-b border-stone-200 text-xs">
          <div>
            <div className="text-stone-500 font-medium">Persyaratan SKU</div>
            <div className="text-stone-900 font-semibold mt-0.5">{sop.skuRequirement}</div>
          </div>
          <div>
            <div className="text-stone-500 font-medium">Ketentuan Minimal SKK / TKK</div>
            <div className="text-stone-900 font-semibold mt-0.5">{sop.tkkSummary}</div>
          </div>
        </div>

        {/* Table A: Seleksi Administrasi */}
        <div className="p-6 space-y-3">
          <h3 className="text-sm font-bold text-stone-900">
            A. Tahap Seleksi Administrasi (Penilai: Pelatih Pusdik)
          </h3>
          <div className="border border-stone-200 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-stone-700">
                  <th className="py-2.5 px-3 font-semibold w-10 text-center">No</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[190px]">Syarat Pramuka Garuda</th>
                  <th className="py-2.5 px-3 font-semibold w-32">Materi</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[260px]">Uraian Penilaian</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[220px]">Bukti Fisik</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 align-top">
                {sop.administrasi.map((item) => (
                  <tr key={item.id} className="hover:bg-stone-50/70">
                    <td className="py-3 px-3 text-center font-mono tabular-nums text-stone-500">
                      {item.no}
                    </td>
                    <td className="py-3 px-3 text-stone-800 leading-relaxed">{item.syarat}</td>
                    <td className="py-3 px-3 font-semibold text-stone-900">{item.materi}</td>
                    <td className="py-3 px-3 text-stone-700 whitespace-pre-line leading-relaxed">
                      {item.uraian}
                    </td>
                    <td className="py-3 px-3 text-stone-700 whitespace-pre-line leading-relaxed">
                      {item.buktiFisik}
                      {item.catatanKhusus && (
                        <div className="mt-2 pt-2 border-t border-stone-200 text-red-700 italic">
                          {item.catatanKhusus}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Table B: Seleksi Wawancara */}
        <div className="px-6 pb-6 space-y-3">
          <h3 className="text-sm font-bold text-stone-900">
            B. Tahap Seleksi Wawancara (Penilai: Tim Penguji Kwarran — Input Manual / Template Excel)
          </h3>
          <div className="border border-stone-200 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-stone-700">
                  <th className="py-2.5 px-3 font-semibold w-10 text-center">No</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[190px]">Syarat Pramuka Garuda</th>
                  <th className="py-2.5 px-3 font-semibold w-36">Materi</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[260px]">Uraian Penilaian</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[180px]">Bukti Fisik</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 align-top">
                {sop.wawancara.map((item) => (
                  <tr key={item.id} className="hover:bg-stone-50/70">
                    <td className="py-3 px-3 text-center font-mono tabular-nums text-stone-500">
                      {item.no}
                    </td>
                    <td className="py-3 px-3 text-stone-800 leading-relaxed">{item.syarat}</td>
                    <td className="py-3 px-3 font-semibold text-stone-900">{item.materi}</td>
                    <td className="py-3 px-3 text-stone-700 whitespace-pre-line leading-relaxed">
                      {item.uraian}
                    </td>
                    <td className="py-3 px-3 text-stone-700 whitespace-pre-line leading-relaxed">
                      {item.buktiFisik}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
