import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Lock, Save, X } from 'lucide-react';
import {
  checkAgeEligibility,
  formatTanggalIdPanjang,
  KWARRAN_BOJONEGORO,
  SOP_DATA,
} from '../data/sopData';
import type { Gender, Participant } from '../types';

export interface GudepBiodataPatch {
  namaLengkap: string;
  gender: Gender;
  tempatLahir: string;
  tanggalLahir: string;
  ntaKta: string;
  kwarran: string;
  gudepNomor: string;
  namaPangkalan: string;
  namaPembina: string;
  noHpPembina: string;
}

interface EditParticipantModalProps {
  participant: Participant;
  pelantikanDate: string;
  onClose: () => void;
  onSave: (participantId: string, patch: GudepBiodataPatch) => Promise<void>;
}

export function EditParticipantModal({
  participant,
  pelantikanDate,
  onClose,
  onSave,
}: EditParticipantModalProps) {
  const [namaLengkap, setNamaLengkap] = useState(participant.namaLengkap || '');
  const [gender, setGender] = useState<Gender>(participant.gender === 'Putri' ? 'Putri' : 'Putra');
  const [tempatLahir, setTempatLahir] = useState(participant.tempatLahir || '');
  const [tanggalLahir, setTanggalLahir] = useState(participant.tanggalLahir || '');
  const [ntaKta, setNtaKta] = useState(participant.ntaKta || '');
  const [kwarran, setKwarran] = useState(participant.kwarran || 'Bojonegoro');
  const [gudepNomor, setGudepNomor] = useState(participant.gudepNomor || '');
  const [namaPangkalan, setNamaPangkalan] = useState(participant.namaPangkalan || '');
  const [namaPembina, setNamaPembina] = useState(participant.namaPembina || '');
  const [noHpPembina, setNoHpPembina] = useState(participant.noHpPembina || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const sop = SOP_DATA[participant.golongan];
  const ageCheck = useMemo(
    () => checkAgeEligibility(tanggalLahir, pelantikanDate, participant.golongan),
    [tanggalLahir, pelantikanDate, participant.golongan]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    const cleanNama = namaLengkap.trim();
    const cleanTempat = tempatLahir.trim();
    const cleanPangkalan = namaPangkalan.trim();
    const cleanGudep = gudepNomor.trim();
    const cleanPembina = namaPembina.trim();

    if (!cleanNama) {
      setError('Nama lengkap peserta wajib diisi.');
      return;
    }
    if (!cleanTempat || !tanggalLahir) {
      setError('Tempat dan tanggal lahir peserta wajib diisi.');
      return;
    }
    if (!cleanGudep || !cleanPangkalan) {
      setError('Nomor Gugus Depan dan nama pangkalan wajib diisi.');
      return;
    }
    if (!cleanPembina) {
      setError('Nama Pembina Gudep wajib diisi.');
      return;
    }
    if (ageCheck && !ageCheck.valid) {
      setError(ageCheck.message);
      return;
    }

    setError('');
    setSaving(true);
    try {
      await onSave(participant.id, {
        namaLengkap: cleanNama.slice(0, 120),
        gender,
        tempatLahir: cleanTempat.slice(0, 80),
        tanggalLahir,
        ntaKta: ntaKta.trim().slice(0, 40),
        kwarran: kwarran.trim().slice(0, 64),
        gudepNomor: cleanGudep.slice(0, 40),
        namaPangkalan: cleanPangkalan.slice(0, 140),
        namaPembina: cleanPembina.slice(0, 120),
        noHpPembina: noHpPembina.trim().slice(0, 32) || '-',
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan perubahan data peserta ke Cloud Firestore.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-stone-200 rounded-2xl shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-medium text-stone-500">
              Edit Data Peserta · Akun Gugus Depan
            </div>
            <h2 className="text-base font-bold text-stone-900 mt-0.5">
              {participant.namaLengkap}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-900 hover:bg-stone-100 cursor-pointer disabled:opacity-50"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto text-xs">
          {/* Read-only System Identifiers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl border border-stone-200 bg-stone-50">
            <div>
              <div className="text-[10px] font-semibold text-stone-500 flex items-center gap-1">
                <Lock className="w-3 h-3" />
                No. Registrasi (Otomatis & Permanen)
              </div>
              <div className="font-mono font-bold text-sm text-stone-900 mt-0.5 tabular-nums">
                {participant.noRegistrasi}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold text-stone-500 flex items-center gap-1">
                <Lock className="w-3 h-3" />
                Golongan (Terkait No. Reg & SOP)
              </div>
              <div className="font-bold text-sm mt-0.5" style={{ color: sop.headerColor }}>
                {participant.golongan}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 sm:col-span-2">
              <span className="font-semibold text-stone-700">Nama Lengkap Peserta *</span>
              <input
                type="text"
                required
                maxLength={120}
                value={namaLengkap}
                onChange={(e) => setNamaLengkap(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-stone-700">Jenis Kelamin *</span>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
              >
                <option value="Putra">Putra (L)</option>
                <option value="Putri">Putri (P)</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-stone-700">Nomor NTA / KTA Ayo Pramuka</span>
              <input
                type="text"
                maxLength={40}
                value={ntaKta}
                onChange={(e) => setNtaKta(e.target.value)}
                placeholder="1322.xx.xxxxx.2026"
                className="w-full px-3 py-2 rounded-lg font-mono border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-stone-700">Tempat Lahir *</span>
              <input
                type="text"
                required
                maxLength={80}
                value={tempatLahir}
                onChange={(e) => setTempatLahir(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-stone-700">Tanggal Lahir *</span>
              <input
                type="date"
                required
                value={tanggalLahir}
                onChange={(e) => setTanggalLahir(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
              />
            </label>

            {ageCheck && (
              <div
                className={`sm:col-span-2 px-3 py-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
                  ageCheck.valid
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {ageCheck.valid ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-semibold">
                    Usia per Pelantikan ({formatTanggalIdPanjang(pelantikanDate)}):{' '}
                    {ageCheck.years} th {ageCheck.months} bln {ageCheck.days} hr
                  </div>
                  <div>{ageCheck.message}</div>
                </div>
              </div>
            )}

            <label className="block space-y-1">
              <span className="font-semibold text-stone-700">Kwartir Ranting (Kwarran) *</span>
              <select
                value={kwarran}
                onChange={(e) => setKwarran(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
              >
                {KWARRAN_BOJONEGORO.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-stone-700">Nomor Gudep *</span>
              <input
                type="text"
                required
                maxLength={40}
                value={gudepNomor}
                onChange={(e) => setGudepNomor(e.target.value)}
                placeholder="01.001 / 01.002"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
              />
            </label>

            <label className="block space-y-1 sm:col-span-2">
              <span className="font-semibold text-stone-700">Nama Pangkalan / Sekolah *</span>
              <input
                type="text"
                required
                maxLength={140}
                value={namaPangkalan}
                onChange={(e) => setNamaPangkalan(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-stone-700">Nama Pembina Gudep *</span>
              <input
                type="text"
                required
                maxLength={120}
                value={namaPembina}
                onChange={(e) => setNamaPembina(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-stone-700">No. HP / WhatsApp Pembina</span>
              <input
                type="text"
                maxLength={32}
                value={noHpPembina}
                onChange={(e) => setNoHpPembina(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full px-3 py-2 rounded-lg font-mono border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-[11px] text-amber-950 leading-relaxed">
            Perbaikan biodata peserta dibuka selama <strong>Masa Validasi pasca-kelulusan masih dibuka</strong>{' '}
            dan <strong>BA Validasi Data Peserta belum dicetak/disahkan</strong> oleh Gudep.
            (Nomor Registrasi dan Golongan bersifat permanen.)
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-900 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-stone-200">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || (ageCheck ? !ageCheck.valid : false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
