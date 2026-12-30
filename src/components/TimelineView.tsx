import { useState } from 'react';
import { Calendar, CheckCircle2, Clock, Edit3, Save, X } from 'lucide-react';
import { ROLE_MAP } from '../data/roleConfig';
import {
  formatTanggalIdPanjang,
  GOLONGAN_ORDER,
  MAX_AGE_BY_GOLONGAN,
} from '../data/sopData';
import type { MacroPhase, ScheduleStage, StageStatus, UserRole } from '../types';

interface TimelineViewProps {
  role: UserRole;
  stages: ScheduleStage[];
  onUpdateStage: (stageNumber: number, updates: Partial<ScheduleStage>) => void;
}

const PHASE_FILTERS: Array<'Semua' | MacroPhase> = [
  'Semua',
  'Pendaftaran',
  'Proses',
  'Kelulusan',
  'Pelantikan',
];

const STATUS_LABELS: Record<StageStatus, { label: string; colorClass: string }> = {
  selesai: { label: 'Selesai', colorClass: 'text-emerald-800' },
  berjalan: { label: 'Sedang Berjalan', colorClass: 'text-amber-800' },
  terjadwal: { label: 'Terjadwal', colorClass: 'text-stone-500' },
};

function formatDateId(dateStr: string) {
  if (!dateStr) return '-';
  const d = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function TimelineView({ role, stages, onUpdateStage }: TimelineViewProps) {
  const [phaseFilter, setPhaseFilter] = useState<'Semua' | MacroPhase>('Semua');
  const [editingNumber, setEditingNumber] = useState<number | null>(null);
  const [draftStart, setDraftStart] = useState('');
  const [draftEnd, setDraftEnd] = useState('');
  const [draftStatus, setDraftStatus] = useState<StageStatus>('terjadwal');
  const [draftMode, setDraftMode] = useState<'Online' | 'Offline' | 'Hybrid'>('Online');

  const canEdit = role === 'super_admin' || role === 'admin_kwarcab';

  const filtered =
    phaseFilter === 'Semua' ? stages : stages.filter((s) => s.macroPhase === phaseFilter);

  const countSelesai = stages.filter((s) => s.status === 'selesai').length;
  const countBerjalan = stages.filter((s) => s.status === 'berjalan').length;

  function startEdit(s: ScheduleStage) {
    setEditingNumber(s.number);
    setDraftStart(s.startDate);
    setDraftEnd(s.endDate);
    setDraftStatus(s.status);
    setDraftMode(s.mode);
  }

  function saveEdit(stageNumber: number) {
    onUpdateStage(stageNumber, {
      startDate: draftStart,
      endDate: draftEnd,
      status: draftStatus,
      mode: draftMode,
    });
    setEditingNumber(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-stone-500">
            Time Schedule Resmi · {countSelesai} selesai · {countBerjalan} sedang berjalan
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 mt-1">
            Jadwal & 14 Tahapan Pelaksanaan
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Rangkaian kegiatan Uji Kecakapan Pramuka Garuda Kwarcab Bojonegoro dari penyampaian
            edaran hingga pelantikan.
          </p>
        </div>

        {/* Segmented Phase Filter */}
        <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-md overflow-x-auto max-w-full">
          {PHASE_FILTERS.map((phase) => (
            <button
              key={phase}
              onClick={() => setPhaseFilter(phase)}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                phaseFilter === phase
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {phase}
            </button>
          ))}
        </div>
      </div>

      {/* Dedicated Tanggal Pelantikan & Acuan Batas Usia Control Panel */}
      <section className="border border-stone-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-stone-900">
              Acuan Tanggal Pelantikan & Batas Usia Pendaftaran
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Ditetapkan oleh Admin Kwarcab (tersinkron dengan Tahap 14). Sistem otomatis menolak
              pendaftaran jika usia peserta melewati batas pada tanggal ini.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label className="text-xs font-medium text-stone-600 whitespace-nowrap">
              Tanggal Pelantikan:
            </label>
            <input
              type="date"
              disabled={!canEdit}
              value={stages.find((s) => s.number === 14)?.startDate || '2026-04-18'}
              onChange={(e) => {
                const val = e.target.value;
                if (val) {
                  onUpdateStage(14, { startDate: val, endDate: val });
                }
              }}
              className="px-3 py-1.5 text-xs font-mono border border-stone-300 bg-white disabled:bg-stone-100 disabled:text-stone-700"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-stone-200 pt-4 gap-4 text-xs">
          {GOLONGAN_ORDER.map((g) => {
            const maxAge = MAX_AGE_BY_GOLONGAN[g];
            const pDate = stages.find((s) => s.number === 14)?.startDate || '2026-04-18';
            const [pY, pM, pD] = pDate.split('-').map(Number);
            const cutoff =
              pY && pM && pD
                ? new Date(Date.UTC(pY - maxAge, pM - 1, pD + 1)).toISOString().slice(0, 10)
                : '';
            return (
              <div key={g} className="space-y-0.5">
                <div className="font-semibold text-stone-900">{g} Garuda</div>
                <div className="text-stone-600">
                  Belum ulang tahun ke-{maxAge}
                </div>
                <div className="text-[11px] font-mono text-stone-500">
                  Lahir ≥ {cutoff ? formatTanggalIdPanjang(cutoff) : '-'}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Stage List Table / Rows */}
      <div className="border border-stone-200 bg-white divide-y divide-stone-200">
        {filtered.map((s) => {
          const isEditing = editingNumber === s.number;
          const statusInfo = STATUS_LABELS[s.status];
          const sameDay = s.startDate === s.endDate;
          return (
            <div
              key={s.number}
              className={`p-5 sm:p-6 transition-colors ${
                s.status === 'berjalan' ? 'bg-amber-50/40' : 'hover:bg-stone-50/70'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-start gap-4 lg:gap-6">
                {/* Number & Phase */}
                <div className="flex items-center gap-4 lg:w-44 shrink-0">
                  <div
                    className={`w-9 h-9 flex items-center justify-center font-mono text-sm font-semibold tabular-nums border ${
                      s.status === 'selesai'
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : s.status === 'berjalan'
                          ? 'bg-[#231A16] text-amber-200 border-[#231A16]'
                          : 'bg-stone-50 text-stone-600 border-stone-200'
                    }`}
                  >
                    {String(s.number).padStart(2, '0')}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-stone-900">{s.macroPhase}</div>
                    <div className="text-xs text-stone-500">{s.mode}</div>
                  </div>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm sm:text-[15px] font-semibold text-stone-900">
                      {s.title}
                    </h3>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusInfo.colorClass}`}>
                      {s.status === 'selesai' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      {statusInfo.label}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed max-w-3xl">
                    {s.description}
                  </p>
                  <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-stone-700">
                      <Calendar className="w-3.5 h-3.5 text-stone-400" />
                      {sameDay
                        ? formatDateId(s.startDate)
                        : `${formatDateId(s.startDate)} – ${formatDateId(s.endDate)}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      PIC: {s.picRoles.map((r) => ROLE_MAP[r].shortName).join(', ')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Luaran: {s.deliverable}</span>
                  </div>
                </div>

                {/* Admin Edit Control */}
                {canEdit && !isEditing && (
                  <button
                    onClick={() => startEdit(s)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 whitespace-nowrap shrink-0 self-start cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Atur
                  </button>
                )}
              </div>

              {isEditing && (
                <div className="mt-4 pt-4 border-t border-stone-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                  <label className="text-xs space-y-1 block">
                    <span className="text-stone-600 font-medium">Tanggal Mulai</span>
                    <input
                      type="date"
                      value={draftStart}
                      onChange={(e) => setDraftStart(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-stone-300 bg-white font-mono"
                    />
                  </label>
                  <label className="text-xs space-y-1 block">
                    <span className="text-stone-600 font-medium">Tanggal Selesai</span>
                    <input
                      type="date"
                      value={draftEnd}
                      onChange={(e) => setDraftEnd(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-stone-300 bg-white font-mono"
                    />
                  </label>
                  <label className="text-xs space-y-1 block">
                    <span className="text-stone-600 font-medium">Moda</span>
                    <select
                      value={draftMode}
                      onChange={(e) =>
                        setDraftMode(e.target.value as 'Online' | 'Offline' | 'Hybrid')
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-stone-300 bg-white"
                    >
                      <option value="Online">Online</option>
                      <option value="Offline">Offline</option>
                      <option value="Hybrid">Hybrid</option>
                    </select>
                  </label>
                  <label className="text-xs space-y-1 block">
                    <span className="text-stone-600 font-medium">Status Tahap</span>
                    <select
                      value={draftStatus}
                      onChange={(e) => setDraftStatus(e.target.value as StageStatus)}
                      className="w-full px-2.5 py-1.5 text-xs border border-stone-300 bg-white"
                    >
                      <option value="terjadwal">Terjadwal</option>
                      <option value="berjalan">Sedang Berjalan</option>
                      <option value="selesai">Selesai</option>
                    </select>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => saveEdit(s.number)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Simpan
                    </button>
                    <button
                      onClick={() => setEditingNumber(null)}
                      className="p-1.5 border border-stone-300 bg-white text-stone-600 hover:bg-stone-50 cursor-pointer"
                      aria-label="Batal"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
