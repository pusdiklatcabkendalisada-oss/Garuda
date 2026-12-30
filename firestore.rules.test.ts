/**
 * Specification tests for SIGARUDA Bojonegoro Database Induk Firestore Security Rules.
 * Run with Firebase Emulator Suite (`@firebase/rules-unit-testing`) when testing locally.
 */
export const DIRTY_DOZEN_CASES = [
  {
    name: '1. Shadow field injection on garudaMaster create',
    collection: 'garudaMaster',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'hasOnly() rejects unknown field isVerified/role',
  },
  {
    name: '2. Identity spoofing on garudaMaster ownerUid',
    collection: 'garudaMaster',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'ownerUid must match request.auth.uid',
  },
  {
    name: '3. ID poisoning on document path variable',
    collection: 'garudaMaster',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId() rejects invalid chars and >128 char IDs',
  },
  {
    name: '4. Orphaned garudaParticipation without valid masterId',
    collection: 'garudaParticipation',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'exists() gate enforces parent garudaMaster document',
  },
  {
    name: '5. Tampering immutable idInduk on garudaMaster update',
    collection: 'garudaMaster',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'incoming().idInduk == existing().idInduk',
  },
  {
    name: '6. Self privilege escalation on users/{uid}',
    collection: 'users',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'non-admin cannot change role or status',
  },
  {
    name: '7. Unverified admin email spoof attack',
    collection: 'garudaMaster',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'email_verified == true required for admin email',
  },
  {
    name: '8. Non-admin editing archived period participation',
    collection: 'garudaParticipation',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'existing().isArchivedPeriod == false enforced for non-admins',
  },
  {
    name: '9. Client-forged timestamp on auditLogs',
    collection: 'auditLogs',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'incoming().createdAt == request.time',
  },
  {
    name: '10. Audit log mutation or deletion',
    collection: 'auditLogs',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    reason: 'allow update, delete: if false;',
  },
  {
    name: '11. Value poisoning interviewAverage outside 0-100',
    collection: 'garudaParticipation',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'isOptNumber(data, interviewAverage, 0, 100)',
  },
  {
    name: '12. Unscoped list scrape of garudaMaster by non-admin',
    collection: 'garudaMaster',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'allow list requires isAdmin() || resource.data.ownerUid == request.auth.uid',
  },
];
