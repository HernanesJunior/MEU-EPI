# Security Specification — O MEU EPI

## 1. Data Invariants
1. **Strict Tenant Isolation (`organizationId`)**: In `client` mode, every member, catalog item, request, and invite belongs to exactly one `organizationId`. Users of Organization A can never read, list, create, or modify resources in Organization B.
2. **Identity Integrity (`request.auth.uid`)**: Users can only read or mutate their own `/users/{userId}` document and can only submit EPI requests where `requesterId == request.auth.uid`.
3. **Role & Privilege Separation**: Collaborators (`worker`) cannot self-assign `manager` role on an existing organization, cannot alter catalog items, and cannot approve, reject, or deliver requests.
4. **Access Termination Enforcement**: Members marked `status == 'terminated'` are immediately blocked from creating new EPI requests or accessing client-mode organization resources.
5. **Single-Use Invite Consumption**: Invite documents in `/invites/{inviteId}` can only transition from `used: false` to `used: true` once, atomically bound to `usedBy == request.auth.uid` and `member` creation via `getAfter()`.
6. **Request State Machine Integrity**: Requests must start at `status: 'pending'`. Only an authorized organization manager can transition `pending -> approved | rejected` and `approved -> delivered`. Terminal states (`rejected`, `delivered`) are immutable.
7. **Temporal & Volumetric Bounds**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), all strings enforce explicit `.size()` ceilings, arrays are bounded (`<= 15`), and `createdAt`/`updatedAt` strictly match `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Catalog Read**: Authenticated user from Org A attempts `get` or `list` on `/organizations/orgB/catalog`. -> `PERMISSION_DENIED`.
2. **Cross-Tenant Request Injection**: Authenticated user from Org A attempts to create a request under `/organizations/orgB/requests/req1`. -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Request**: Collaborator includes `isApproved: true` or `adminOverride: true` on `create` of an EPI request. -> `PERMISSION_DENIED`.
4. **State Shortcutting on Request Creation**: Collaborator creates a request with `status: 'approved'` or `status: 'delivered'` instead of `'pending'`. -> `PERMISSION_DENIED`.
5. **Requester Spoofing**: Collaborator creates a request setting `requesterId` to another employee's UID. -> `PERMISSION_DENIED`.
6. **Self-Approval Escalation**: Collaborator updates their own pending request to `status: 'approved'`. -> `PERMISSION_DENIED`.
7. **Terminal State Reopening**: User or manager attempts to revert a `'delivered'` or `'rejected'` request back to `'pending'`. -> `PERMISSION_DENIED`.
8. **Terminated Worker Request**: Collaborator whose member status is `'terminated'` attempts to create a new EPI request. -> `PERMISSION_DENIED`.
9. **Invite Replay Attack**: Attacker attempts to reuse an already consumed invite (`used: true`) or reset `used: false`. -> `PERMISSION_DENIED`.
10. **Unauthorized Role Elevation via User Profile**: Collaborator attempts to update `/users/{uid}` changing `role` to `'manager'` for a client organization they do not own. -> `PERMISSION_DENIED`.
11. **Unverified Admin Email Spoof**: Unverified account (`email_verified: false`) attempts privileged admin action. -> `PERMISSION_DENIED`.
12. **Resource Poisoning / Oversized Payload**: Attacker submits a 2,000-character document ID or `items` array exceeding 15 items or `workerNotes` exceeding 500 characters. -> `PERMISSION_DENIED`.
