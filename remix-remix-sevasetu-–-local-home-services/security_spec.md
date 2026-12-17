# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: User PII (`email`, `phone`, `houseNo`, `pincode`) in `/users/{userId}` and KYC ID proof in `/users/{userId}/provider_private/{docId}` can only be read by the document owner or Super Admin.
2. **Role Integrity**: A newly registered user can only declare `role` as `'customer'` or `'provider'`, never `'admin'`, and cannot escalate their own `role` on update.
3. **Provider Approval Gate**: Newly created `/providers_public/{providerId}` documents must start with `status == 'pending'`, `ratingAvg == 0`, and `reviewCount == 0`. Unapproved (`pending`, `rejected`, `blocked`) providers cannot be read or listed by third-party customers.
4. **Booking Ownership & Referential Integrity**: A booking can only be created by the authenticated `customerId` (`request.auth.uid`), must start in `status == 'Pending'`, and must reference an existing `/providers_public/{providerId}`.
5. **Booking State Machine & Terminal Locking**: Customers can only transition `Pending -> Cancelled` or set `reviewed: true` when `Completed`. Providers can only transition `Pending -> Accepted|Rejected` or `Accepted -> Completed`. Once `Completed`, `Cancelled`, or `Rejected`, status cannot be altered except by Super Admin.
6. **Verified Review Integrity**: Reviews in `/reviews/{bookingId}` can only be created once for a `Completed` booking owned by `request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Signup**: `POST /users/u1` with `{ role: "admin", ... }` -> `PERMISSION_DENIED`.
2. **Self-Approval on Provider Registration**: `POST /providers_public/u1` with `{ status: "approved", ... }` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Booking**: `POST /bookings/b1` with `{ ..., isDiscounted: true }` -> `PERMISSION_DENIED`.
4. **Cross-User PII Read**: Authenticated user `u2` calls `GET /users/u1` -> `PERMISSION_DENIED`.
5. **Unauthenticated/Non-Owner KYC Read**: User `u2` calls `GET /users/u1/provider_private/kyc` -> `PERMISSION_DENIED`.
6. **Email Spoofing Admin Bypass**: Token has `email: "adarshgga1234@gmail.com"` with `email_verified: false` -> `PERMISSION_DENIED`.
7. **Resource Poisoning / Path ID Injection**: `POST /bookings/invalid$id_with_150_chars...` -> `PERMISSION_DENIED`.
8. **State Shortcutting on Booking**: Customer attempts `Pending -> Completed` directly -> `PERMISSION_DENIED`.
9. **Terminal State Mutation**: Provider attempts to change `Cancelled -> Accepted` -> `PERMISSION_DENIED`.
10. **Fake Review Injection**: User creates `/reviews/fake1` where `/bookings/fake1` does not exist or is `Pending` -> `PERMISSION_DENIED`.
11. **Blanket Bookings List Scrape**: Authenticated user `u2` queries `collection('bookings')` without scoping to `customerId == u2` or `providerId == u2` -> `PERMISSION_DENIED`.
12. **Client-Spoofed Timestamp**: Create booking with `createdAt: new Date(2020, 0, 1)` instead of `request.time` -> `PERMISSION_DENIED`.
