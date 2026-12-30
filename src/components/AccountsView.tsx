import React, { useMemo, useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { ROLE_MAP } from '../data/roleConfig';
import { GOLONGAN_ORDER, KWARRAN_BOJONEGORO, SOP_DATA } from '../data/sopData';
import type { AccountStatus, Golongan, Participant, UserAccount, UserRole } from '../types';

interface AccountsViewProps {
  currentUser: UserAccount;
  accounts: UserAccount[];
  participants: Participant[];
  onCreateAccount: (account: UserAccount) => Promise<void> | void;
  onUpdateAccountStatus: (
    accountId: string,
    status: AccountStatus,
    rejectionNote?: string
  ) => void;
  onUpdateAccountRole?: (accountId: string, role: UserRole) => void;
  onUpdateTrainerGolongan: (accountId: string, golongan: Golongan) => void;
  onRequestClearSampleData?: () => void;
}

const NON_GUDEP_ROLES: UserRole[] = [
  'admin_kwarcab',
  'pelatih_pusdik',
  'kwarran',
  'super_admin',
];

const STATUS_LABEL: Record<AccountStatus, { label: string; colorClass: string }> = {
  menunggu: { label: 'Menunggu Persetujuan', colorClass: 'text-amber-800' },
  disetujui: { label: 'Disetujui / Aktif', colorClass: 'text-emerald-800' },
  ditolak: { label: 'Ditolak', colorClass: 'text-red-800' },
};

export function AccountsView({
  currentUser,
  accounts,
  participants,
  onCreateAccount,
  onUpdateAccountStatus,
  onUpdateAccountRole,
  onUpdateTrainerGolongan,
  onRequestClearSampleData,
}: AccountsViewProps) {
  const isSuperAdmin = currentUser.role === 'super_admin';
  const canApproveGudep =
    currentUser.role === 'super_admin' || currentUser.role === 'admin_kwarcab';

  const [filterRole, setFilterRole] = useState<'Semua' | UserRole>('Semua');
  const [filterStatus, setFilterStatus] = useState<'Semua' | AccountStatus>('Semua');
  const [createOpen, setCreateOpen] = useState(false);

  // Create non-gudep form state (Super Admin only)
  const [newRole, setNewRole] = useState<UserRole>('admin_kwarcab');
  const [newGolonganPenilai, setNewGolonganPenilai] = useState<Golongan>('Siaga');
  const [newNama, setNewNama] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newNoHp, setNewNoHp] = useState('');
  const [newKwarran, setNewKwarran] = useState('Bojonegoro');
  const [formError, setFormError] = useState('');

  // Rejection dialog state
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const pendingGudep = useMemo(
    () => accounts.filter((a) => a.role === 'gudep' && a.status === 'menunggu'),
    [accounts]
  );

  const filtered = useMemo(() => {
    return accounts.filter((a) => {
      if (filterRole !== 'Semua' && a.role !== filterRole) return false;
      if (filterStatus !== 'Semua' && a.status !== filterStatus) return false;
      return true;
    });
  }, [accounts, filterRole, filterStatus]);

  const [creating, setCreating] = useState(false);

  async function handleCreateNonGudep(e: React.FormEvent) {
    e.preventDefault();
    if (!newNama.trim() || !newUsername.trim() || !newEmail.trim() || !newPassword.trim()) {
      setFormError('Mohon lengkapi nama, username, email, dan kata sandi akun.');
      return;
    }
    if (newPassword.trim().length < 6) {
      setFormError('Kata sandi minimal 6 karakter untuk keamanan Firebase Auth.');
      return;
    }
    const exists = accounts.some(
      (a) =>
        a.username.toLowerCase() === newUsername.trim().toLowerCase() ||
        (a.email && a.email.toLowerCase() === newEmail.trim().toLowerCase())
    );
    if (exists) {
      setFormError('Username atau email sudah digunakan.');
      return;
    }

    const created: UserAccount = {
      id: `acc-${Date.now()}`,
      nama: newNama.trim(),
      username: newUsername.trim().toLowerCase(),
      email: newEmail.trim().toLowerCase(),
      password: newPassword,
      role: newRole,
      status: 'disetujui',
      golonganPenilai: newRole === 'pelatih_pusdik' ? newGolonganPenilai : undefined,
      kwarran: newRole === 'kwarran' ? newKwarran : 'Bojonegoro',
      noHp: newNoHp.trim() || '-',
      createdBy: 'super_admin',
      createdAt: new Date().toISOString().slice(0, 10),
      approvedBy: currentUser.nama,
      approvedAt: new Date().toISOString().slice(0, 10),
    };

    setCreating(true);
    setFormError('');
    try {
      await onCreateAccount(created);
      setCreateOpen(false);
      setNewNama('');
      setNewUsername('');
      setNewEmail('');
      setNewPassword('');
      setNewNoHp('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal membuat akun di Firebase Auth.'
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-stone-500">
            Manajemen Akses · {ROLE_MAP[currentUser.role].name}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 mt-1">
            Kelola Akun Pengguna & Persetujuan Gudep
          </h1>
          <p className="text-sm text-stone-600 mt-1 max-w-2xl">
            Akun Gudep dibuat mandiri melalui pendaftaran lalu disetujui Admin Kwarcab. Akun
            selain Gudep dibuat khusus oleh Super Admin Kwarcab.
          </p>
        </div>

        {isSuperAdmin && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onRequestClearSampleData && (
              <button
                type="button"
                onClick={onRequestClearSampleData}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-red-200 bg-red-50 text-red-800 hover:bg-red-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Kosongkan Semua Data Contoh
              </button>
            )}
            <button
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Buat Akun Non-Gudep
            </button>
          </div>
        )}
      </div>

      {/* Pending Gudep Approval Queue */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-semibold text-stone-900">
            Antrean Persetujuan Akun Gudep ({pendingGudep.length})
          </h2>
          <span className="text-xs text-stone-500">
            Wewenang: Admin Kwarcab & Super Admin Kwarcab
          </span>
        </div>

        {pendingGudep.length === 0 ? (
          <div className="p-6 border border-stone-200 bg-white text-xs text-stone-500">
            Seluruh pendaftaran akun Gudep sudah ditindaklanjuti.
          </div>
        ) : (
          <div className="border border-stone-200 bg-white divide-y divide-stone-200">
            {pendingGudep.map((acc) => (
              <div key={acc.id} className="p-5 flex flex-col lg:flex-row lg:items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
                    <span className="font-mono font-semibold text-stone-700">
                      {acc.gudepNomor}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Kwarran {acc.kwarran}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Daftar {acc.createdAt}</span>
                  </div>
                  <div className="text-sm font-bold text-stone-900 mt-1">
                    {acc.namaPangkalan}
                  </div>
                  <div className="text-xs text-stone-600 mt-0.5">
                    Operator: {acc.nama} · {acc.email} · {acc.noHp}
                  </div>
                </div>

                {canApproveGudep && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        setRejectingId(acc.id);
                        setRejectNote('');
                      }}
                      className="px-3 py-1.5 text-xs font-medium border border-red-200 bg-red-50 text-red-800 hover:bg-red-100 cursor-pointer"
                    >
                      Tolak
                    </button>
                    <button
                      onClick={() => onUpdateAccountStatus(acc.id, 'disetujui')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-emerald-800 text-white hover:bg-emerald-900 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Setujui Akun
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Rejection reason inline modal */}
      {rejectingId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-bold text-stone-900">Tolak Pendaftaran Akun Gudep</h3>
            <label className="block text-xs space-y-1">
              <span className="font-medium text-stone-700">Alasan Penolakan</span>
              <textarea
                rows={3}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="Contoh: Nomor Gudep tidak sesuai data Kwarran, mohon daftar ulang dengan data valid."
                className="w-full px-3 py-2 text-xs border border-stone-300"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRejectingId(null)}
                className="px-3.5 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={() => {
                  onUpdateAccountStatus(rejectingId, 'ditolak', rejectNote.trim());
                  setRejectingId(null);
                }}
                className="px-4 py-2 text-xs font-medium bg-red-700 text-white hover:bg-red-800 cursor-pointer"
              >
                Konfirmasi Tolak
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Account Directory */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-stone-900">
            Direktori Seluruh Akun ({filtered.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value as 'Semua' | UserRole)}
              className="px-3 py-1.5 text-xs font-medium border border-stone-300 bg-white"
              aria-label="Filter Peran"
            >
              <option value="Semua">Semua Peran</option>
              {(Object.keys(ROLE_MAP) as UserRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_MAP[r].name}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'Semua' | AccountStatus)}
              className="px-3 py-1.5 text-xs font-medium border border-stone-300 bg-white"
              aria-label="Filter Status Akun"
            >
              <option value="Semua">Semua Status</option>
              <option value="menunggu">Menunggu Persetujuan</option>
              <option value="disetujui">Disetujui / Aktif</option>
              <option value="ditolak">Ditolak</option>
            </select>
          </div>
        </div>

        <div className="border border-stone-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <th className="py-3 px-4 font-semibold min-w-[200px]">Nama / Pangkalan</th>
                <th className="py-3 px-4 font-semibold">Username / Email</th>
                <th className="py-3 px-4 font-semibold">Peran</th>
                <th className="py-3 px-4 font-semibold min-w-[160px]">Golongan Penilai</th>
                <th className="py-3 px-4 font-semibold">Sumber Akun</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((acc) => {
                const st = STATUS_LABEL[acc.status];
                const assignedCount =
                  acc.role === 'pelatih_pusdik'
                    ? participants.filter((p) => p.assignedAdminAssessorId === acc.id).length
                    : 0;
                return (
                  <tr key={acc.id} className="hover:bg-stone-50/70">
                    <td className="py-3 px-4 align-top">
                      <div className="font-semibold text-stone-900">
                        {acc.namaPangkalan || acc.nama}
                      </div>
                      <div className="text-[11px] text-stone-500 mt-0.5">
                        {acc.namaPangkalan ? `${acc.nama} · ` : ''}
                        {acc.gudepNomor ? `${acc.gudepNomor} · ` : ''}
                        {acc.kwarran ? `Kwarran ${acc.kwarran}` : 'Kwarcab Bojonegoro'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top font-mono text-[11px] text-stone-700">
                      <div>{acc.username}</div>
                      <div className="text-stone-500">{acc.email}</div>
                    </td>
                    <td className="py-3 px-4 align-top font-medium text-stone-800 whitespace-nowrap">
                      {isSuperAdmin && onUpdateAccountRole && acc.id !== currentUser.id ? (
                        <select
                          value={acc.role}
                          onChange={(e) => {
                            const val = e.target.value as UserRole;
                            if (val && val !== acc.role) onUpdateAccountRole(acc.id, val);
                          }}
                          aria-label={`Peran untuk ${acc.nama}`}
                          className="px-2 py-1 text-[11px] font-semibold border border-stone-300 bg-white text-stone-900 rounded"
                        >
                          {(Object.keys(ROLE_MAP) as UserRole[]).map((r) => (
                            <option key={r} value={r}>
                              {ROLE_MAP[r].name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        ROLE_MAP[acc.role].name
                      )}
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      {acc.role === 'pelatih_pusdik' ? (
                        <div className="space-y-1">
                          {canApproveGudep ? (
                            <select
                              value={acc.golonganPenilai || ''}
                              onChange={(e) => {
                                const val = e.target.value as Golongan;
                                if (val) onUpdateTrainerGolongan(acc.id, val);
                              }}
                              aria-label={`Golongan penilai untuk ${acc.nama}`}
                              className="px-2 py-1 text-[11px] font-semibold border border-stone-300 bg-white text-stone-900"
                              style={
                                acc.golonganPenilai
                                  ? { color: SOP_DATA[acc.golonganPenilai].headerColor }
                                  : undefined
                              }
                            >
                              {!acc.golonganPenilai && <option value="">Pilih golongan</option>}
                              {GOLONGAN_ORDER.map((g) => (
                                <option key={g} value={g}>
                                  {g}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className="font-semibold"
                              style={
                                acc.golonganPenilai
                                  ? { color: SOP_DATA[acc.golonganPenilai].headerColor }
                                  : undefined
                              }
                            >
                              {acc.golonganPenilai || 'Belum ditetapkan'}
                            </span>
                          )}
                          <div className="text-[11px] text-stone-500 font-mono tabular-nums">
                            {assignedCount} peserta ditugaskan
                          </div>
                        </div>
                      ) : (
                        <span className="text-stone-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top text-stone-600 whitespace-nowrap">
                      {acc.createdBy === 'self_register'
                        ? 'Daftar Mandiri Gudep'
                        : 'Dibuat Super Admin'}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className={`font-semibold whitespace-nowrap ${st.colorClass}`}>
                        {st.label}
                      </div>
                      {acc.rejectionNote && (
                        <div className="text-[11px] text-red-700 mt-0.5 max-w-[200px]">
                          {acc.rejectionNote}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      {canApproveGudep && acc.role === 'gudep' && acc.status !== 'disetujui' && (
                        <button
                          onClick={() => onUpdateAccountStatus(acc.id, 'disetujui')}
                          className="px-2.5 py-1 text-[11px] font-medium bg-emerald-800 text-white hover:bg-emerald-900 cursor-pointer"
                        >
                          Setujui
                        </button>
                      )}
                      {canApproveGudep && acc.role === 'gudep' && acc.status === 'disetujui' && (
                        <button
                          onClick={() => {
                            setRejectingId(acc.id);
                            setRejectNote('');
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium border border-stone-300 text-stone-700 hover:bg-stone-100 cursor-pointer"
                        >
                          Nonaktifkan
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Super Admin Create Non-Gudep Modal */}
      {createOpen && isSuperAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-stone-200 w-full max-w-lg max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Buat Akun Non-Gudep (Super Admin)
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Khusus Admin Kwarcab, Pelatih Pusdik, dan Kwarran.
                </p>
              </div>
              <button
                onClick={() => setCreateOpen(false)}
                className="p-1 text-stone-500 hover:text-stone-900 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNonGudep} className="p-6 space-y-4 overflow-y-auto">
              <div className="px-3 py-2.5 bg-amber-50 border border-amber-200 text-xs text-amber-950 leading-relaxed">
                <strong>Catatan Login Google:</strong> Untuk sinkronisasi realtime lintas perangkat,
                minta staf masuk sekali memakai <strong>Akun Google</strong> di halaman login, lalu
                ubah perannya langsung di kolom <strong>Peran</strong> pada tabel akun (tanpa perlu
                kata sandi).
              </div>
              {formError && (
                <div className="px-3 py-2 bg-red-50 border border-red-200 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <label className="block text-xs space-y-1">
                <span className="font-semibold text-stone-700">Peran Akun *</span>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                >
                  {NON_GUDEP_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_MAP[r].name}
                    </option>
                  ))}
                </select>
              </label>

              {newRole === 'kwarran' && (
                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">Wilayah Kwartir Ranting *</span>
                  <select
                    value={newKwarran}
                    onChange={(e) => setNewKwarran(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                  >
                    {KWARRAN_BOJONEGORO.map((k) => (
                      <option key={k} value={k}>
                        Kwarran {k}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {newRole === 'pelatih_pusdik' && (
                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">
                    Golongan Penilaian Administrasi (Khusus 1 Golongan) *
                  </span>
                  <select
                    value={newGolonganPenilai}
                    onChange={(e) => setNewGolonganPenilai(e.target.value as Golongan)}
                    className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                  >
                    {GOLONGAN_ORDER.map((g) => (
                      <option key={g} value={g}>
                        {g} Garuda
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block text-xs space-y-1">
                <span className="font-semibold text-stone-700">Nama Lengkap & Gelar *</span>
                <input
                  type="text"
                  value={newNama}
                  onChange={(e) => setNewNama(e.target.value)}
                  placeholder="Contoh: Kak Ahmad Fauzi, S.Pd."
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">Username *</span>
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="pelatih.fauzi"
                    className="w-full px-3 py-2 text-sm border border-stone-300 bg-white font-mono"
                  />
                </label>
                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">No. HP</span>
                  <input
                    type="tel"
                    value={newNoHp}
                    onChange={(e) => setNewNoHp(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full px-3 py-2 text-sm border border-stone-300 bg-white font-mono"
                  />
                </label>
              </div>

              <label className="block text-xs space-y-1">
                <span className="font-semibold text-stone-700">Email *</span>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="nama@kwarcab-bojonegoro.id"
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                />
              </label>

              <label className="block text-xs space-y-1">
                <span className="font-semibold text-stone-700">Kata Sandi Awal *</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 6 karakter"
                  className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                />
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:opacity-60 cursor-pointer"
                >
                  {creating ? 'Membuat akun...' : 'Buat & Aktifkan Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
