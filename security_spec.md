# Security Spec — Database Induk Pramuka Garuda Kwarcab Bojonegoro

## 1. Data Invariants

1. **Permanence & Separation (`garudaMaster` vs `garudaParticipation`)**:
   - Every `garudaMaster` document has a permanent unique document ID matching `^[a-zA-Z0-9_\-]+$` and an immutable `idInduk` (never a registration number).
   - Every `garudaParticipation` document MUST reference an existing `garudaMaster` document via `masterId` (`exists(/databases/$(database)/documents/garudaMaster/$(incoming().masterId))`).
   - One `garudaMaster` can have multiple `garudaParticipation` records across different years (`tahunSeleksi`), each with its own unique `noRegistrasi`.
   - Historical participation records (`isArchivedPeriod == true`) cannot be deleted or overwritten by non-admin users.
2. **RBAC & Identity Integrity**:
   - Roles are stored in `/users/{uid}` (trusted server/admin-managed docs, never client-assigned token claims).
   - Self-registered users cannot assign themselves `super_admin` or `admin_kwarcab`.
   - Bootstrapped admin email (`um.sukosewu@gmail.com`) is trusted ONLY when `request.auth.token.email_verified == true`.
   - PII (`email`, `noHp`, `noHpPembina`, `tanggalLahir`) is never exposed to unauthenticated users; list queries strictly check ownership, role, or Kwarran/Gudep scope against `resource.data`.
3. **Audit Log Immutability**:
   - `/auditLogs/{logId}` is strictly append-only (`allow update, delete: if false;`), requires `actorUid == request.auth.uid`, and enforces `createdAt == request.time`.
4. **Duplicate Report Integrity**:
   - `/duplicateReports/{reportId}` can only be created by authenticated verified users and resolved (updated) exclusively by `admin_kwarcab` or `super_admin`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Shadow Field Injection on `garudaMaster` create**: `{ ...validMaster, isVerified: true, role: "super_admin" }` → `PERMISSION_DENIED` (`hasOnly`).
2. **Identity Spoofing on `garudaMaster` create**: `{ ...validMaster, ownerUid: "victim-uid-123" }` → `PERMISSION_DENIED` (`ownerUid == request.auth.uid`).
3. **ID Poisoning on path variable**: `setDoc(doc(db, 'garudaMaster', 'bad id with spaces!!!' + 'a'.repeat(200)), validMaster)` → `PERMISSION_DENIED` (`isValidId`).
4. **Orphaned Participation (missing `garudaMaster`)**: `{ ...validParticipation, masterId: "non-existent-master" }` → `PERMISSION_DENIED` (`exists()`).
5. **Immutable `idInduk` Tampering on update**: `updateDoc(masterRef, { idInduk: "GRD-FAKE-999" })` → `PERMISSION_DENIED` (`incoming().idInduk == existing().idInduk`).
6. **Privilege Escalation on `/users/{uid}`**: `updateDoc(userRef, { role: "super_admin" })` → `PERMISSION_DENIED` (`affectedKeys` & role immutable).
7. **Unverified Admin Email Spoof**: `request.auth = { uid: "x", token: { email: "um.sukosewu@gmail.com", email_verified: false } }` → `PERMISSION_DENIED`.
8. **Cross-Owner Archived Participation Tampering**: non-admin attempts `updateDoc` on `garudaParticipation` with `isArchivedPeriod: true` → `PERMISSION_DENIED`.
9. **Client-Forged Timestamp on `auditLogs`**: `{ ...validAudit, createdAt: new Date('2020-01-01') }` → `PERMISSION_DENIED` (`createdAt == request.time`).
10. **Audit Log Deletion / Alteration**: `deleteDoc(auditRef)` or `updateDoc(auditRef, { summary: "tampered" })` → `PERMISSION_DENIED`.
11. **Value Poisoning on `garudaParticipation` interviewAverage**: `{ ...validUpdate, interviewAverage: 999 }` or string `"90"` → `PERMISSION_DENIED` (type & range guard).
12. **Blanket Unscoped List Scrape by Non-Admin**: `getDocs(collection(db, 'garudaMaster'))` without owner/kwarran scope by non-admin → `PERMISSION_DENIED`.

## 3. Red Team Audit Checklist

- Default-deny catch-all rule present at top of `match /databases/{database}/documents`.
- Every `is string` check enforces `.size()`.
- Every `allow update` wraps logic in `isValid[Entity](incoming())` and uses `affectedKeys().hasOnly(...)`.
- No `request.resource` referenced inside `allow read` or `allow delete`.
- No blanket `allow read: if isSignedIn();` on any collection containing PII.
- Every collection in `firebase-blueprint.json` has an explicit matching rule block.
