# Security Specification & Hardening Audit

## 1. Data Invariants
1. `platformState/config` and `platformState/seedMeta` are valid singleton document IDs (`isValidId` + allowlisted `docId in ['config', 'seedMeta']`).
2. `summaries/{summaryId}` requires valid ID (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), bounded string lengths, `isDeleted is bool`, and `updatedAtMs is number`. Soft-deletes toggle `isDeleted = true` so tombstones sync cleanly across all devices without resurrecting deleted items.
3. `students/{studentId}` enforces bounded fields (`fullName`, `username`, `password`, `grade`, `registeredAt`), strict key allowlists (`hasAll` + `hasOnly`), and `isDeleted` soft-deletes.
4. `selfQuizzes/{quizId}` bounds `questions` (`size() <= 300`), restricts `accessMode` to `['public', 'registered_only']`, and validates first element shape when non-empty.
5. `selfQuizAttempts/{attemptId}` enforces numeric bounds (`percentage >= 0 && percentage <= 100`, `score >= 0`, `answers.size() <= 300`).
6. `examBanks/{bankId}` bounds `questions` (`size() <= 400`), validates types, and enforces immutable `id`.
7. `uploadedFiles/{fileId}/chunks/{chunkId}` enforces **Master Gate** (`exists(/databases/$(database)/documents/uploadedFiles/$(fileId))`), chunk `fileId == fileId`, `data.size() <= 550000`, and `index >= 0`.
8. All `allow list` rules explicitly enforce `resource.data.isDeleted == false` (no client-delegated open queries).
9. All collections enforce `allow delete: if false;` (uses tombstone updates) and default-deny catch-all `match /{document=**} { allow read, write: if false; }`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field on Config**: `{ ...validConfig, isVerifiedAdmin: true }` -> Blocked by `hasOnly(...)`.
2. **Invalid Login Mode**: `{ ...validConfig, studentLoginMode: 'bypass' }` -> Blocked by enum allowlist.
3. **Oversized ID Poisoning**: `/summaries/${'a'.repeat(300)}` -> Blocked by `isValidId`.
4. **Ghost Field on Summary**: `{ ...validSummary, secretFlag: 1 }` -> Blocked by `hasOnly(...)`.
5. **Unbounded Attachment Blob on Summary**: `{ ...validSummary, attachmentData: 'x'.repeat(500000) }` -> Blocked by `.size() <= 400000`.
6. **Immutability Violation on Student Update**: Changing `id` from `std-1` to `std-2` -> Blocked by `incoming().id == existing().id`.
7. **Quiz Access Mode Spoof**: `{ ...validQuiz, accessMode: 'admin_only' }` -> Blocked by `accessMode in ['public', 'registered_only']`.
8. **Unbounded Quiz Questions Array**: `{ ...validQuiz, questions: Array(350) }` -> Blocked by `size() <= 300`.
9. **Attempt Score Out of Range**: `{ ...validAttempt, percentage: 999 }` -> Blocked by `percentage >= 0 && percentage <= 100`.
10. **Orphaned File Chunk Write**: Writing `/uploadedFiles/missing_parent/chunks/0` without parent doc -> Blocked by Master Gate `exists(...)`.
11. **Oversized Chunk Payload (Denial of Wallet)**: Writing chunk `data` with 800KB string -> Blocked by `data.size() <= 550000`.
12. **Open List Query Without Deleted Filter**: Querying `summaries` without `where('isDeleted', '==', false)` -> Blocked by `allow list: if resource.data.isDeleted == false;`.
