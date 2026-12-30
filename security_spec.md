# HAW Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict Ownership**: Every document in `warRecords`, `countryDamage`, `warLogs`, and `campaignSummaries` MUST have `ownerId == request.auth.uid` on create, read, list, update, and delete. No blanket reads or unauthenticated access.
2. **Verified Identity**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Path Variable Hardening**: Every single-document `get`, `create`, `update`, and `delete` checks `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. **Immutable Records & Fields**:
   - `warRecords` and `warLogs` are immutable event records (`allow update: if false`).
   - `countryDamage` allows updates only when `ownerId` and `countryId` remain unchanged and `updatedAt == request.time`.
   - `campaignSummaries` allows updates only while `status == 'active'` (terminal state lock on `victory` or `defeat`), keeping `ownerId`, `playerNationId`, `createdAt` immutable, and enforcing `updatedAt == request.time`.
5. **Bounded Types & Strict Keys**: Every string has `.size()` bounds, every numeric counter is non-negative and capped within realistic bounds, `activities` array is capped to `<= 10` items with first-element type check when non-empty, and `keys().hasAll(...) && keys().hasOnly(...)` blocks shadow fields.
6. **No PII Storage**: None of these collections store email addresses, phone numbers, or physical addresses.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing (`warRecords`)**: Authenticated user A writes `ownerId: "userB"`. -> DENIED.
2. **Unverified Email (`warRecords`)**: Token has `email_verified: false`. -> DENIED.
3. **Ghost/Shadow Field (`warRecords`)**: Valid payload plus `isAdmin: true`. -> DENIED by `hasOnly`.
4. **Client Timestamp Forgery (`warRecords`)**: `createdAt` set to a fake past date instead of `request.time`. -> DENIED.
5. **Oversized Document ID (`countryDamage`)**: `docId` is 200 characters or contains spaces/slashes. -> DENIED by `isValidId`.
6. **Unbounded Array Poisoning (`warRecords`)**: `activities` has 11+ elements. -> DENIED by `.size() <= 10`.
7. **Array Element Type Poisoning (`warRecords`)**: `activities: [123]`. -> DENIED by `activities[0] is string`.
8. **Negative Casualties / Damage (`countryDamage`)**: `civilianCasualties: -5` or `damagePct: 999`. -> DENIED.
9. **Cross-Owner Read/List Scrape (`warLogs`)**: User B queries `warLogs` without scoping to `ownerId == uid`. -> DENIED by `resource.data.ownerId == request.auth.uid`.
10. **Terminal State Bypass (`campaignSummaries`)**: Updating a campaign after `status == 'victory'`. -> DENIED.
11. **Immutable Field Mutation (`countryDamage`)**: Changing `countryId` or `ownerId` on update. -> DENIED.
12. **Immutable Log Mutation (`warLogs`)**: Attempting `update` on an existing `warLogs` entry. -> DENIED.

## 3. Red Team Audit Checklist
- Global default-deny catch-all at top of `match /databases/{database}/documents`.
- Zero `incoming()` / `request.resource` usage in `allow read` or `allow delete`.
- Every `allow update` begins with `isSignedIn() && isVerified() && isValidId(...) && isValid[Entity](incoming())`.
- Every `allow list` evaluates `resource.data.ownerId == request.auth.uid`.
- Zero `admin` claims or role fields needed (pure per-player isolated workspace).
