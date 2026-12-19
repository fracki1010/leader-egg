---
type: plan
title: Plan — Password recovery by email
description: Technical blueprint for the forgot-password flow: components, contracts, data, tests, sequencing and risks.
tags: [sdd, plan, auth, tier-2]
topic: sdd
slug: password-reset-email
timestamp: 2026-12-17T00:00:00Z
status: planned
---

# Plan — Password recovery by email

> Slug: `password-reset-email` · Spec: [password-reset-email](../specs/password-reset-email.md) (approved 2026-12-17) · Status: planned, awaiting owner approval before tasks
> Inherits: [constitution](../constitution.md)

## 0. Global constraints

- A reset request never reveals whether the address has an account: same response, same timing budget as far as practical.
- A reset token is random, single-use, expires after 30 minutes, and is stored only as a hash. The plaintext goes only in the email.
- Redeeming a token changes the password and bumps the account's token version, so every existing session of that account ends.
- Platform operators (PlatformAdmin) are out of scope. Their login and password paths do not change.
- No password or token is written to logs.
- Business data stays in its own tenant database. Only the master index is read to find the account.

## 1. Context & constraints

- Spec: "one email with one link per request", "same answer for known and unknown addresses", "30 minutes, one use" (spec §Points to clarify, assumptions).
- Verified in the code: the master index `EmailIndex` enforces one platform-wide account per email, so the lookup yields at most one account. It routes to the tenant that holds the user.
- The existing login limiter counts only failed responses (`skipSuccessfulRequests`). A reset request answers the same way every time, so it never consumes that budget. A separate limiter is needed (spec §Points to clarify).
- Changing a password already exists for logged-in users (`change-password`). Recovery reuses its effect: new hash, token version bump.

## 2. Architecture

```text
Login screen ──► [Forgot form] ──POST request──► Auth module ──► Master index (find account by email)
                                                     │                 │
                                                     │                 └─► Tenant DB (load user)
                                                     ├─► Reset-token store (master DB, hashed, TTL)
                                                     └─► Mail sender (Resend) ──► user's mailbox
Mailbox ──link──► [Reset form] ──POST redeem──► Auth module ──► token store (consume) ──► Tenant DB (set hash, bump token version)
```

- **Auth module (backend)**: owns both public endpoints, the rate limit for requests, and the token rules. Single responsibility: recovery rules.
- **Reset-token store (new, master DB)**: holds token hash, account reference, expiry. Internal.
- **Mail sender (new adapter, external)**: sends the email through Resend. Internal wrapper so the rest of the code never imports the provider directly.
- **Forgot form and Reset form (frontend)**: two public screens. The login screen gets one link to the first.

Key decision: the token lives in the master database, not in the tenant database, because the request starts from the master index and must not depend on which tenant holds the user. Trade-off: one more master collection and one more bootstrap entry. Accepted because it keeps the lookup path uniform.

## 3. Interfaces & contracts

- **Request recovery** (public, rate limited): input: email. Output: always the same success message. Side effect: if an account exists, one token is created and one mail is sent.
- **Redeem recovery** (public): input: token and new password. Output: success, or one refusal message covering invalid, used or expired tokens. On success, the old tokens of that account are invalidated.
- **Mail sender** (internal): input: recipient, subject, body with the link. Output: sent, or failed. A failure is logged without the token and surfaces as the generic "try again later" message.
- The new password follows the existing password rules (minimum length and the rest of the current schema). No new rule.

## 4. Data model & flow

- **Reset token**: hash of the token, account reference (user id and tenant id), expiry, used flag. Expired records removed automatically by a TTL index.
- **Flow**: request → look up the account in the master index → if found, create token and send mail → return the generic message. Redeem → find the token by hash → check not used and not expired → load the account in its tenant → set new hash, bump token version → mark token used.
- Requests for an address without an account create nothing and send nothing.

## 5. Testing strategy

- **Unit**: token generation and hashing, expiry and single-use rules, same-answer behaviour for known and unknown addresses (AC2).
- **Integration (backend)**: full request and redeem against the test tenant setup used by the existing auth tests. Covers AC1, AC3, AC4, AC5, AC6. The mail sender is replaced by a test double that records sent messages.
- **Rate limit**: separate test that the recovery limit blocks after the configured number of requests (AC6).
- **Frontend**: the two forms render, show the generic message, and show the refusal message for a bad link. Mirror the existing page tests.
- **Manual on staging**: a real email through Resend and the full flow, with notes attached to the PR (spec §How it proves it). Requires the verified sending domain.

## 6. Sequencing & dependencies

1. Master collection for reset tokens, with its TTL index, and register it in the bootstrap script.
2. Token rules and hashing, with unit tests.
3. Mail sender adapter, with a test double.
4. Request endpoint, with its own rate limit, and integration tests.
5. Redeem endpoint, with integration tests.
6. Frontend: forgot form, reset form, link from the login screen.
7. Staging run with a real email. Then PR.

Steps 1-3 can run in parallel with step 6 once the endpoint contracts in §3 are fixed.

## 7. Risks & open decisions

- **Sending domain not verified in Resend** (trigger: first real send fails). Impact: no mail reaches users. Mitigation: verify the domain before step 7; the adapter reports failures clearly.
- **Account enumeration by timing** (trigger: known address takes longer than unknown). Impact: reveals accounts. Mitigation: unknown-address path does comparable work; test covers the response shape, staging checks timing roughly.
- **Old session survival** (trigger: token version not bumped). Impact: attacker keeps access after reset. Mitigation: AC5 test plus explicit bump in step 5.
- **Open point — confirmation mail after change** (spec, pregunta abierta). Not decided; plan does not send it. Owner to answer before step 5.
- **Open point — platform operators** (spec, pregunta abierta). Plan assumes business users only, as the spec's non-goals say. Owner to confirm.
- **Spec file ownership** (not product risk): the spec file is owned by root with open permissions after an earlier edit. Fix outside this session.

## Tasks

<!-- generated by tasks on 2026-12-18; IDs are stable, do not renumber -->

Risk forecast for the touched paths: **tier 2** (auth routes and service). Three reviewers and human approval before merge. The spec needs `branch: <name>` in its frontmatter before push. The branch name is `feat/password-reset-email`.

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| T001 |  | Add the master collection for reset tokens with an expiry index, and register it in the bootstrap script | Integration test: a token document is created and expires by TTL; bootstrap lists the new model | — | AC4 | 2 |
| T002 |  | Write failing unit tests for token rules: random generation, hash-only storage, 30-minute expiry, single use | `npx vitest run src/modules/auth/__tests__/reset-token.test.ts` fails for the right reason (no module) | T001 | AC4 | 2 |
| T003 | [P] | Implement token rules until T002 is green | Same test file green | T002 | AC4 | 2 |
| T004 | [P] | Add the mail sender adapter with a test double that records sent messages | Unit test: adapter builds the message with one link; failure returns a generic error without the token | — | AC1 | 2 |
| T005 |  | Write failing integration test: request recovery returns the same answer for known and unknown addresses | `npx vitest run src/modules/auth/__tests__/password-recovery.test.ts` fails: no route | T003 | AC2 | 2 |
| T006 |  |  Implement the request endpoint with the generic answer; no mail or token for unknown addresses | T005 green for the answer shape | T005 | AC2 | 2 |
| T007 |  | Extend the request test: a known address gets exactly one mail with one link | Same test file, new case green | T004, T006 | AC1 | 2 |
| T008 |  | Add a separate limit for recovery requests, apart from the login limit | Rate-limit test: the (N+1)th request in the window is refused | T006 | AC6 | 2 |
| T009 |  | Write failing tests for redeem: valid link sets the new password and bumps the token version | Same test file, new cases fail: no route | T003 | AC3, AC5 | 2 |
| T010 |  | Implement the redeem endpoint; it invalidates the account's existing sessions | T009 green; old password refused (AC5) | T009 | AC3, AC5 | 2 |
| T011 |  | Add refusal tests and implement them: used, expired and repeated links are refused with one message | Same test file green | T010 | AC4 | 2 |
| T012 | [P] | Frontend: forgot-password form that shows the generic message, reachable from the login screen | `npx vitest run src/pages/__tests__/ForgotPasswordPage.test.tsx` green | T006 | AC2 | 1 |
| T013 |  | Frontend: reset form with the refusal message for bad links | `npx vitest run src/pages/__tests__/ResetPasswordPage.test.tsx` green | T010, T012 | AC3, AC4 | 1 |
| T014 |  | Manual run on staging with a real email through the sending service, full flow, notes attached to the PR | Notes file exists with the email received, link opened, password changed, old password refused | T007, T011, T013 | AC1, AC3 | — |
| T015 |  | Closing check: backend and frontend suites green; PR touches only planned paths | `npm test` in leader-egg-back and leader-egg-front exit 0 | all | all | — |

**Coverage:** AC1 → T004, T007. AC2 → T005, T006, T012. AC3 → T009, T010, T013. AC4 → T001, T002, T003, T011, T013. AC5 → T009, T010. AC6 → T008. Every task traces to at least one criterion.

**Review workload forecast:** about 600-800 changed lines across auth, master models, mail adapter and two frontend pages. Above the 400-line budget, so delivery should be split (ask-on-risk) or chained: first the backend (T001-T011), then the frontend (T012-T013).
