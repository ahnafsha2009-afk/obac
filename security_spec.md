# Security Specification — NDCAC Website

## 1. Data Invariants
- All club showcase collections (`site_content`, `pages`, `gallery`, `activities`) are publicly readable for visitors and strictly writable only by verified administrators (`email_verified == true` and email matching the authorized administrator or present in `/admins/{uid}`).
- No PII (passwords, hashes, emails, phone numbers, session tokens) is stored in any publicly readable Firestore collection.
- All two-step Admin Panel passcodes are stored solely on the server as salted `scrypt` hashes, verified using `crypto.timingSafeEqual`, and locked for 5 minutes after 5 consecutive failed attempts.
- Every server mutation endpoint (`/api/content/*`, `/api/upload`, `/api/admin/change-passcodes`) strictly requires a valid server-issued `Authorization: Bearer` admin session token held in React memory.
- All dynamic URLs in `href` and `src` reject `javascript:` and unsafe schemes.
- Every Firestore document ID matches `^[a-zA-Z0-9_\-]+$` and every string enforces explicit `.size()` bounds.

## 2. The "Dirty Dozen" Attack Payloads (All Rejected with `PERMISSION_DENIED`)
1. Unauthenticated write to `/site_content/main`: `{ "heroTitle": "Defaced" }` -> DENIED.
2. Spoofed unverified email admin write (`email_verified: false`, `email: "ahnafsha2009@gmail.com"`) -> DENIED.
3. Shadow field injection on `/pages/new-page`: `{ ..., "isVerified": true }` -> DENIED (`hasOnly`).
4. Oversized string DoS on `/pages/new-page`: `{ "body": "<10000 chars>" }` -> DENIED (`.size() <= 6000`).
5. Invalid document ID poisoning on `/pages/bad$id..with spaces` -> DENIED (`isValidId`).
6. Invalid slug format on `/pages/test`: `{ "slug": "BAD SLUG/.." }` -> DENIED (`matches`).
7. Invalid category enum on `/gallery/item1`: `{ "category": "InjectedCategory" }` -> DENIED.
8. Invalid wing enum on `/activities/act1`: `{ "wing": "underwater" }` -> DENIED.
9. Client timestamp forgery on `/pages/new-page`: `{ "createdAt": "2099-01-01T00:00:00Z" }` -> DENIED (`request.time`).
10. Modifying immutable `createdAt` during update on `/gallery/item1` -> DENIED.
11. Self-assigning admin role by writing to `/admins/{uid}` -> DENIED (all client writes forbidden).
12. Creating `site_content` doc with id other than `main` -> DENIED.
