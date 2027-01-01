/**
 * Sinkronisasi realtime antar akun & antar tab/jendela pada peramban yang sama
 * menggunakan BroadcastChannel API (dengan fallback event `storage`).
 *
 * Prinsip:
 * - Setiap pesan membawa `senderId` unik agar tidak memantulkan ulang ke pengirim.
 * - Setiap slice memiliki timestamp (`updatedAt`) untuk resolusi last-write-wins yang idempoten.
 * - Penerima menandai pembaruan sebagai remote sehingga tidak memicu infinite sync loop.
 */

export type SyncSliceKey =
  | 'accounts'
  | 'participants'
  | 'batches'
  | 'stages'
  | 'registrationLock'
  | 'garudaMasters'
  | 'garudaParticipations'
  | 'duplicateReports'
  | 'auditLogs'
  | 'interviewTemplates'
  | 'appSettings'
  | 'gudepValidations';

export interface RealtimeSyncEnvelope<T = unknown> {
  type: 'sigaruda:slice-update';
  senderId: string;
  slice: SyncSliceKey;
  payload: T;
  summary?: string;
  timestamp: number;
}

const CHANNEL_NAME = 'sigaruda_bojonegoro_realtime_v1';

// Identitas unik per tab/jendela
const TAB_SENDER_ID = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const STORAGE_KEY_TO_SLICE: Record<string, SyncSliceKey> = {
  sigaruda_bjn_accounts_v5: 'accounts',
  sigaruda_bjn_participants_v4: 'participants',
  sigaruda_bjn_batches_v1: 'batches',
  sigaruda_bjn_stages_v2: 'stages',
  sigaruda_bjn_reg_lock_v1: 'registrationLock',
  sigaruda_bjn_masters_v1: 'garudaMasters',
  sigaruda_bjn_participations_v1: 'garudaParticipations',
  sigaruda_bjn_duplicates_v1: 'duplicateReports',
  sigaruda_bjn_audit_v1: 'auditLogs',
  sigaruda_bjn_interview_templates_v1: 'interviewTemplates',
  sigaruda_bjn_app_settings_v1: 'appSettings',
  sigaruda_bjn_gudep_validations_v1: 'gudepValidations',
};

let sharedChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!sharedChannel) {
    sharedChannel = new BroadcastChannel(CHANNEL_NAME);
  }
  return sharedChannel;
}

export function broadcastSliceUpdate<T>(
  slice: SyncSliceKey,
  payload: T,
  summary?: string
): void {
  const ch = getChannel();
  if (!ch) return;
  const envelope: RealtimeSyncEnvelope<T> = {
    type: 'sigaruda:slice-update',
    senderId: TAB_SENDER_ID,
    slice,
    payload,
    summary,
    timestamp: Date.now(),
  };
  try {
    ch.postMessage(envelope);
  } catch {
    // Abaikan jika payload tidak dapat diserialisasi
  }
}

export function subscribeRealtimeSync(
  onUpdate: (envelope: RealtimeSyncEnvelope) => void
): () => void {
  const ch = getChannel();

  const handleBroadcastMessage = (event: MessageEvent<RealtimeSyncEnvelope>) => {
    const data = event.data;
    if (!data || data.type !== 'sigaruda:slice-update') return;
    if (data.senderId === TAB_SENDER_ID) return;
    onUpdate(data);
  };

  // Fallback jika BroadcastChannel tidak aktif pada tab lama / mode privat tertentu
  const handleStorageEvent = (event: StorageEvent) => {
    if (!event.key || !event.newValue) return;
    const slice = STORAGE_KEY_TO_SLICE[event.key];
    if (!slice) return;
    try {
      const parsed = JSON.parse(event.newValue);
      onUpdate({
        type: 'sigaruda:slice-update',
        senderId: 'storage-event',
        slice,
        payload: parsed,
        timestamp: Date.now(),
      });
    } catch {
      // Abaikan JSON tidak valid
    }
  };

  if (ch) {
    ch.addEventListener('message', handleBroadcastMessage);
  }
  window.addEventListener('storage', handleStorageEvent);

  return () => {
    if (ch) {
      ch.removeEventListener('message', handleBroadcastMessage);
    }
    window.removeEventListener('storage', handleStorageEvent);
  };
}
