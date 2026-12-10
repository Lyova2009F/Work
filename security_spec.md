# Security Specification & Payload-First Security TDD

## 1. Data Invariants
1. **Default-Deny Baseline**: Every path defaults to `false`; only explicitly matched collections with verified authentication (`email_verified == true`) and strict RBAC may read or write.
2. **Admin Privilege Integrity**: Only the bootstrapped admin (`hwcov29@gmail.com` with `email_verified == true`) or accounts explicitly registered in `/admins/{uid}` by an existing admin hold admin privileges. Workers can never self-promote to admin.
3. **Worker Binding Integrity**: A user can only bind `/workerSessions/{uid}` to a `workerId` if an active `/accessGrants/{codeHash}` document exists whose `workerId` matches the claimed `workerId`.
4. **Master Source of Truth & Revocation**: Every worker operation on `/calls`, `/leads`, and `/messages` verifies `isWorkerOwner(workerId)`, which requires `/workers/{workerId}.active == true`. Deactivating a worker immediately revokes access.
5. **PII & Financial Integrity**: Leads (containing client phones and emails) can only be read by `isAdmin()` or the owning worker. Only `isAdmin()` can set `adminStatus` to `paid`, `in_progress`, or `refused`, or assign `checkAmount`, `commissionPercent`, and `workerEarning`. On lead creation, workers MUST initialize `adminStatus == 'new'`, `checkAmount == 0`, and `workerEarning == 0`.
6. **Temporal & Immutable Field Integrity**: `createdAt` must equal `request.time` on creation and never change on update; `updatedAt` must equal `request.time` on both creation and update. `workerId` on calls, leads, and messages is immutable after creation.

## 2. The "Dirty Dozen" Attack Payloads
1. **Privilege Escalation (Admin Create)**: Non-admin user writes `/admins/{uid}` to grant themselves admin rights -> `PERMISSION_DENIED`.
2. **Ghost Field Shadow Write on Lead**: Worker creates `/leads/{id}` with extra field `isAdminApproved: true` -> `PERMISSION_DENIED`.
3. **Self-Paid Lead Fraud**: Worker creates `/leads/{id}` with `adminStatus: "paid"`, `checkAmount: 500000`, `workerEarning: 100000` -> `PERMISSION_DENIED`.
4. **Worker Updating Own Payout**: Worker updates `/leads/{id}` attempting to change `checkAmount` or `adminStatus` -> `PERMISSION_DENIED`.
5. **Cross-Worker Lead Spoofing**: Worker A creates `/leads/{id}` with `workerId: "worker_B"` -> `PERMISSION_DENIED`.
6. **Cross-Worker PII Snooping (GET/LIST)**: Worker A reads or queries `/leads` with `where("workerId", "==", "worker_B")` -> `PERMISSION_DENIED`.
7. **Access Grant Enumeration (LIST)**: Worker attempts `list` on `/accessGrants` or `/workers` to steal other workers' login codes -> `PERMISSION_DENIED`.
8. **Session Hijacking**: User creates `/workerSessions/{uid}` with `workerId: "worker_B"` while passing `codeHash` belonging to `"worker_A"` -> `PERMISSION_DENIED`.
9. **Spoofed Unverified Email**: Authenticated request with `email: "hwcov29@gmail.com"` and `email_verified: false` -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Creating `/calls/{1500_char_id}` or `/calls/invalid$id` -> `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Creating `/calls/{id}` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
12. **Chat Impersonation**: Worker sends `/messages/{id}` with `senderRole: "admin"` -> `PERMISSION_DENIED`.
