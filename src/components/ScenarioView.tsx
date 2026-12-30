import { ArrowRight, Check, Minus } from 'lucide-react';
import { ROLES } from '../data/roleConfig';
import type { MacroPhase, NavTab, ScheduleStage } from '../types';

interface ScenarioViewProps {
  stages: ScheduleStage[];
  onNavigate: (tab: NavTab) => void;
}

const MACRO_FLOW: Array<{
  phase: MacroPhase;
  stageRange: string;
  actors: string;
  summary: string;
  outputs: string;
}> = [
  {
    phase: 'Pendaftaran',
    stageRange: 'Tahap 1 – 3',
    actors: 'Super Admin, Admin Kwarcab, Kwarran, Gudep',
    summary:
      'Penyampaian edaran & SOP, sosialisasi online, lalu Gugus Depan mendaftarkan calon Pramuka Garuda beserta unggahan scan bukti fisik sesuai golongan.',
    outputs: 'No. Registrasi, Berkas Digital, Kartu Peserta',
  },
  {
    phase: 'Proses',
    stageRange: 'Tahap 4 – 9',
    actors: 'Pelatih Pusdik, Kwarran, Gudep, Admin Kwarcab',
    summary:
      'Seleksi administrasi oleh Pelatih Pusdik, pengumuman awal, masa klarifikasi & validasi perbaikan berkas, rakor penguji, hingga pelaksanaan uji wawancara & praktik.',
    outputs: 'Berita Acara Admin, SK Lolos Wawancara, Nilai Uji',
  },
  {
    phase: 'Kelulusan',
    stageRange: 'Tahap 10 – 12',
    actors: 'Super Admin, Admin Kwarcab, Kwarran, Gudep',
    summary:
      'Pengumuman hasil wawancara, validasi final biodata (ejaan nama, TTL, KTA, pangkalan), serta Gelar Karya Pramuka Garuda Produktif dan Membanggakan.',
    outputs: 'Daftar Memenuhi Syarat, Data Final SK, Katalog Karya',
  },
  {
    phase: 'Pelantikan',
    stageRange: 'Tahap 13 – 14',
    actors: 'Super Admin, Admin Kwarcab, Kwarran, Gudep',
    summary:
      'Rakor persiapan pelantikan offline, penetapan gelombang & kursi, pencetakan ID Peserta Pelantikan, pengukuhan resmi, dan penerbitan E-Sertifikat.',
    outputs: 'ID Pelantikan, SK Pengukuhan, E-Sertifikat Digital',
  },
];

const RBAC_MATRIX: Array<{
  feature: string;
  super_admin: boolean;
  admin_kwarcab: boolean;
  pelatih_pusdik: boolean;
  kwarran: boolean;
  gudep: boolean;
}> = [
  {
    feature: 'Buat Akun Non-Gudep (Admin, Pusdik, Kwarran)',
    super_admin: true,
    admin_kwarcab: false,
    pelatih_pusdik: false,
    kwarran: false,
    gudep: false,
  },
  {
    feature: 'Persetujuan / Penolakan Pendaftaran Akun Gudep',
    super_admin: true,
    admin_kwarcab: true,
    pelatih_pusdik: false,
    kwarran: false,
    gudep: false,
  },
  {
    feature: 'Manajemen Pengguna & Pengaturan 14 Tahapan',
    super_admin: true,
    admin_kwarcab: true,
    pelatih_pusdik: false,
    kwarran: false,
    gudep: false,
  },
  {
    feature: 'Daftar Peserta & Unggah Berkas (1 File/Bukti + 20/25/45 TKK)',
    super_admin: true,
    admin_kwarcab: true,
    pelatih_pusdik: false,
    kwarran: false,
    gudep: true,
  },
  {
    feature: 'Cetak Kartu Peserta Uji Kecakapan',
    super_admin: true,
    admin_kwarcab: true,
    pelatih_pusdik: false,
    kwarran: false,
    gudep: true,
  },
  {
    feature: 'Pembagian Acak & Seimbang Penilai Admin (1 Pelatih = 1 Golongan)',
    super_admin: true,
    admin_kwarcab: true,
    pelatih_pusdik: false,
    kwarran: false,
    gudep: false,
  },
  {
    feature: 'Penilaian Seleksi Administrasi (Sesuai Penugasan Admin)',
    super_admin: true,
    admin_kwarcab: false,
    pelatih_pusdik: true,
    kwarran: false,
    gudep: false,
  },
  {
    feature: 'Perbaikan Berkas Tahap Klarifikasi & Validasi',
    super_admin: true,
    admin_kwarcab: true,
    pelatih_pusdik: false,
    kwarran: false,
    gudep: true,
  },
  {
    feature: 'Penilaian Seleksi Wawancara & Praktik (Template Excel Kwarran)',
    super_admin: true,
    admin_kwarcab: false,
    pelatih_pusdik: false,
    kwarran: true,
    gudep: false,
  },
  {
    feature: 'Monitor Rekapitulasi Peserta per Kwarran',
    super_admin: true,
    admin_kwarcab: true,
    pelatih_pusdik: false,
    kwarran: true,
    gudep: false,
  },
  {
    feature: 'Validasi Data Lulus, SK & Konfirmasi Pelantikan',
    super_admin: true,
    admin_kwarcab: true,
    pelatih_pusdik: false,
    kwarran: false,
    gudep: false,
  },
  {
    feature: 'Cetak ID Peserta Pelantikan & E-Sertifikat',
    super_admin: true,
    admin_kwarcab: true,
    pelatih_pusdik: false,
    kwarran: false,
    gudep: true,
  },
];

const SCHEMA_ENTITIES = [
  {
    name: 'users',
    fields: 'uid, nama, email, role (5 peran), kwarran_id, gudep_nomor, status_aktif',
    purpose: 'Kontrol autentikasi & pembatasan hak akses (RBAC) tiap tingkatan kwartir.',
  },
  {
    name: 'participants',
    fields:
      'no_registrasi, nama, gender (Putra/Putri), ttl, golongan (S/G/T/D), nta_kta, kwarran, gudep, status',
    purpose: 'Data induk calon Pramuka Garuda sejak pendaftaran hingga status Resmi Dilantik.',
  },
  {
    name: 'sop_criteria',
    fields: 'golongan, tahap (admin/wawancara), no, syarat, materi, uraian, bukti_fisik, catatan_putri',
    purpose: 'Master rubrik resmi dari dokumen SOP SGTD Kwarcab Bojonegoro (17 halaman).',
  },
  {
    name: 'admin_reviews',
    fields: 'participant_id, sop_item_id, file_url, hasil (memenuhi/revisi/tidak), catatan, reviewer_id',
    purpose: 'Hasil pemeriksaan administrasi Pelatih Pusdik & riwayat perbaikan tahap klarifikasi.',
  },
  {
    name: 'interview_scores',
    fields: 'participant_id, sop_item_id, skor (0–100), catatan_penguji, rata_rata, penguji_id',
    purpose: 'Rekaman nilai wawancara, uji petik SKK, praktik TI, UUD 1945/UU GP, dan bahasa.',
  },
  {
    name: 'schedule_stages',
    fields: 'nomor (1–14), judul, fase_makro, tanggal_mulai, tanggal_selesai, moda, pic_roles, status',
    purpose: 'Penjadwalan terpusat 14 tahapan kegiatan Uji Kecakapan Pramuka Garuda.',
  },
  {
    name: 'certificates_sk',
    fields: 'participant_id, nomor_sk, nomor_id_pelantikan, sesi_kursi, nomor_sertifikat, kode_verifikasi',
    purpose: 'Penomoran otomatis SK pelantikan, ID peserta, dan E-Sertifikat terverifikasi.',
  },
];

const DEV_ROADMAP = [
  {
    fase: 'Fase 1',
    title: 'Analisis SOP & Perancangan Basis Data',
    duration: 'Minggu 1–2',
    deliverable:
      'Digitalisasi SOP 4 golongan, skema RBAC 5 peran, alur status peserta (state machine), dan desain antarmuka cetak (Kartu, ID, E-Sertifikat).',
  },
  {
    fase: 'Fase 2',
    title: 'Modul Pendaftaran, Jadwal & Penilaian',
    duration: 'Minggu 3–5',
    deliverable:
      'Form pendaftaran Gudep & unggah berkas, checklist administrasi Pelatih Pusdik, template Excel penilaian wawancara Kwarran, dan alur klarifikasi.',
  },
  {
    fase: 'Fase 3',
    title: 'Rekap Kwarran, Validasi & Dokumen Cetak',
    duration: 'Minggu 6–7',
    deliverable:
      'Dashboard monitoring 28 Kwarran, ekspor CSV/Excel, validasi akhir pra-pelantikan, generator penomoran otomatis, dan template cetak E-Sertifikat.',
  },
  {
    fase: 'Fase 4',
    title: 'Uji Coba, Integrasi Cloud & Peluncuran',
    duration: 'Minggu 8',
    deliverable:
      'Simulasi end-to-end bersama perwakilan Kwarran & Pusdiklatcab, pengaktifan login multi-perangkat (Firebase/SQL), serta sosialisasi resmi.',
  },
];

export function ScenarioView({ stages, onNavigate }: ScenarioViewProps) {
  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-stone-500">
            Cetak Biru Sistem · Kwartir Cabang Bojonegoro
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 mt-1">
            Skenario Pembuatan Aplikasi SIGARUDA
          </h1>
          <p className="text-sm text-stone-600 mt-1 max-w-2xl">
            Arsitektur end-to-end alur Pendaftaran, Proses, Kelulusan, dan Pelantikan beserta
            pembagian hak akses 5 peran pengguna, rancangan data, dan roadmap pengembangan.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onNavigate('jadwal')}
            className="px-3.5 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Lihat 14 Tahapan
          </button>
          <button
            onClick={() => onNavigate('sop')}
            className="px-3.5 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Buka SOP 4 Golongan
          </button>
        </div>
      </div>

      {/* End-to-End 4 Macro Phases */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-stone-900">
          01. Alur End-to-End (4 Fase Utama — 14 Tahapan)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 border border-stone-200 bg-white divide-y md:divide-y-0 md:divide-x divide-stone-200">
          {MACRO_FLOW.map((item, idx) => (
            <div key={item.phase} className="p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span className="font-mono tabular-nums">{item.stageRange}</span>
                  {idx < MACRO_FLOW.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-stone-400 hidden xl:block" />
                  )}
                </div>
                <h3 className="text-lg font-bold text-stone-900 mt-1.5">{item.phase}</h3>
                <p className="text-xs text-stone-600 leading-relaxed mt-2">{item.summary}</p>
              </div>
              <div className="pt-4 border-t border-stone-100 space-y-1.5 text-xs">
                <div>
                  <span className="text-stone-400">Aktor: </span>
                  <span className="text-stone-700">{item.actors}</span>
                </div>
                <div>
                  <span className="text-stone-400">Luaran: </span>
                  <span className="text-stone-900 font-medium">{item.outputs}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Compact stage mapping list */}
        <div className="border border-stone-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <th className="py-2.5 px-4 font-semibold w-12">No</th>
                <th className="py-2.5 px-4 font-semibold">Tahapan Pelaksanaan</th>
                <th className="py-2.5 px-4 font-semibold">Fase</th>
                <th className="py-2.5 px-4 font-semibold">Moda</th>
                <th className="py-2.5 px-4 font-semibold">Luaran Dokumen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {stages.map((s) => (
                <tr key={s.number} className="hover:bg-stone-50">
                  <td className="py-2.5 px-4 font-mono tabular-nums text-stone-500">
                    {String(s.number).padStart(2, '0')}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-stone-900">{s.title}</td>
                  <td className="py-2.5 px-4 text-stone-600">{s.macroPhase}</td>
                  <td className="py-2.5 px-4 text-stone-600">{s.mode}</td>
                  <td className="py-2.5 px-4 text-stone-600">{s.deliverable}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* RBAC Matrix */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-stone-900">
            02. Matriks Hak Akses Pengguna (5 Peran)
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Pemisahan kewenangan tegas antara pengelola Kwarcab, penilai independen, pemantau
            Kwarran, dan operator Gugus Depan.
          </p>
        </div>

        <div className="border border-stone-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-stone-700">
                <th className="py-3 px-4 font-semibold min-w-[260px]">Modul / Kewenangan</th>
                {ROLES.map((r) => (
                  <th key={r.id} className="py-3 px-3 font-semibold text-center whitespace-nowrap">
                    {r.shortName}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {RBAC_MATRIX.map((row) => (
                <tr key={row.feature} className="hover:bg-stone-50">
                  <td className="py-3 px-4 font-medium text-stone-800">{row.feature}</td>
                  {ROLES.map((r) => {
                    const allowed = row[r.id];
                    return (
                      <td key={r.id} className="py-3 px-3 text-center">
                        {allowed ? (
                          <Check
                            className="w-4 h-4 text-emerald-700 mx-auto"
                            aria-label="Diizinkan"
                          />
                        ) : (
                          <Minus className="w-4 h-4 text-stone-300 mx-auto" aria-label="Tidak" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Database Blueprint */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-stone-900">
          03. Rancangan Struktur Data Utama (Basis Data)
        </h2>
        <div className="border border-stone-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <th className="py-2.5 px-4 font-semibold w-44">Tabel / Koleksi</th>
                <th className="py-2.5 px-4 font-semibold">Atribut Utama</th>
                <th className="py-2.5 px-4 font-semibold">Fungsi dalam Sistem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {SCHEMA_ENTITIES.map((ent) => (
                <tr key={ent.name} className="hover:bg-stone-50">
                  <td className="py-3 px-4 font-mono font-semibold text-stone-900">{ent.name}</td>
                  <td className="py-3 px-4 font-mono text-stone-600 leading-relaxed">
                    {ent.fields}
                  </td>
                  <td className="py-3 px-4 text-stone-700">{ent.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Development Roadmap */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-stone-900">
          04. Tahapan Pengembangan & Implementasi Aplikasi
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border border-stone-200 bg-white divide-y md:divide-y-0 md:divide-x divide-stone-200">
          {DEV_ROADMAP.map((r) => (
            <div key={r.fase} className="p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span className="font-semibold text-amber-800">{r.fase}</span>
                <span className="font-mono tabular-nums">{r.duration}</span>
              </div>
              <h3 className="text-sm font-bold text-stone-900 leading-snug">{r.title}</h3>
              <p className="text-xs text-stone-600 leading-relaxed">{r.deliverable}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
