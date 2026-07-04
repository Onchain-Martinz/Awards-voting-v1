# LAUNCH_HARDENING_REPORT.md

**Pass:** Flutterwave proof + payment launch hardening
**Date:** 2026-07-03
**Scope constraint:** payment correctness + launch safety only. No product features
added, no style-only refactors.

---

## 0. TL;DR

- Validated our payment code against Flutterwave's **real documented v3 contract**.
- Found and fixed **1 real correctness bug** (async "pending" payments were being
  marked FAILED, which would have permanently blocked crediting) plus 4 robustness
  hardenings.
- Proved **callback/webhook ordering and idempotency** against the **real route
  handlers** via a faithful Flutterwave mock: **26/26 assertions pass**, votes
  credited exactly once in every ordering.
- **Still blocked for launch on ONE thing:** a real Flutterwave **sandbox charge**
  completed by a human in the browser, and confirmation that the account uses the
  **v3** API (not v4). Manual steps are in §6.

**Launch readiness: 🟡 Payment logic proven & hardened; NOT yet launch-ready until
the live sandbox charge in §6 passes.**

---

## 1. What was tested

### 1.1 Contract validation (against Flutterwave docs)
Confirmed the assumptions our code depends on:

| Assumption | Result | Source |
|---|---|---|
| NGN `amount` is in **major units (Naira)**, numeric (e.g. `500` = ₦500), not kobo | ✅ Confirmed | Transaction Verification docs |
| Verification best practice = match `tx_ref`, `status == "successful"`, currency, and **amount paid ≥ expected** | ✅ Confirmed — our `>=` check is Flutterwave's own recommendation | Transaction Verification docs |
| `verify_by_reference` exists in v3 (`GET /v3/transactions/verify_by_reference?tx_ref=`) | ✅ Confirmed | v3 API |
| v3 webhook auth = `verif-hash` header equal to the dashboard secret hash, **plain string compare** | ✅ Confirmed — matches our webhook exactly | v3 Webhooks docs / Secret Hash help |
| v3 webhook body = top-level `event` + `data.tx_ref` | ✅ Confirmed | v3 Webhooks docs |
| ⚠️ Flutterwave **v4** differs (`flutterwave-signature` HMAC header, `data.reference`, `status: "succeeded"`) | ⚠️ Noted as a launch risk — our integration is v3 | v4 Webhooks docs |

### 1.2 End-to-end simulation against the REAL routes
A faithful Flutterwave mock (`flw-mock.mjs`, encoding the v3 contract above) was
served locally; the app was pointed at it via the new `FLW_BASE_URL` override; and
a harness drove the **actual** `/api/payments/callback` and `/api/payments/webhook`
routes (which call the real `verifyAndCreditPayment`). DB state (`candidate.totalVotes`,
`VoteTransaction.paymentStatus`) was asserted after each scenario.

**Result: 26/26 assertions passed.** Scenarios covered:

- Callback-first → webhook: credited once; webhook reports `already_processed`; txn `PAID`.
- Webhook-first → callback: credited once.
- **Concurrent** callback + webhook (×2 each via `Promise.all`): credited exactly once.
- Repeated callback ×3: credited once.
- Underpaid (amount < expected): not credited, `amount_mismatch`, txn stays `PENDING`.
- Currency mismatch (USD vs NGN): not credited, `amount_mismatch`.
- Terminal failure (`status: failed`): txn `FAILED`, not credited.
- **Async pending** (`status: pending`): txn stays `PENDING` (not FAILED); a later
  `successful` webhook then credits exactly once. *(This is the bug fix in §2.1.)*
- Amount as float `500.0` and string `"500"`: credited (robust parsing).
- Overpayment (amount > expected): credited once (accepted, per FLW recommendation).
- Wrong `verif-hash`: **401**, not credited.
- Unknown reference: handled gracefully (`not_found`), no crash.

---

## 2. What was fixed

### 2.1 BUG — async "pending" payments were marked FAILED (would block crediting)
`src/server/payments/verify.ts`. Previously **any** status other than `"successful"`
flipped the transaction `PENDING → FAILED`. For asynchronous payment methods
(bank transfer, USSD) Flutterwave returns `status: "pending"` first. Marking it
FAILED removed the row's PENDING state, so when the real success webhook arrived
later, the idempotent `updateMany where status=PENDING` matched 0 rows and **votes
were never credited** — a silent loss of a paid vote.
**Fix:** only mark FAILED on terminal statuses (`failed`, `cancelled`, `error`,
`reversed`, `voided`). Any other non-successful status (e.g. `pending`) leaves the
row PENDING and returns a new `"pending"` result. Verified by the pending→success
scenario above.

### 2.2 Robustness — amount parsing tolerant of string/float
`src/server/payments/flutterwave.ts`. `verify_by_reference` amount is now coerced
via `toAmount()` (accepts `number` or numeric `string`) instead of rejecting
anything that isn't strictly `typeof "number"`. Prevents a spurious `verify_error`
if Flutterwave ever returns a stringified amount.

### 2.3 Robustness — float tolerance on the amount comparison
`src/server/payments/verify.ts`. Underpayment check is now
`verified.amount < txn.amountPaid - 0.5` (was `< txn.amountPaid`). Whole-Naira
pricing means the 0.5 tolerance absorbs any float representation while still
rejecting genuine underpayment. `>=` semantics preserved (Flutterwave's recommendation).

### 2.4 Testability — configurable API base URL
`src/lib/env.ts` + `flutterwave.ts` now read `FLW_BASE_URL` (defaults to the live
`https://api.flutterwave.com/v3`). Enables pointing the flow at a mock/sandbox base
without code changes. Documented in `.env.example`; unset in production.

### 2.5 Robustness — defensive webhook reference extraction
`src/app/api/payments/webhook/route.ts` now reads the reference from
`data.tx_ref ?? data.reference ?? data.txRef`. The value is only used to look up
our record (which is then re-verified), so this is safe and adds resilience.

---

## 3. What was NOT changed (deliberately)

- The `>=` amount comparison **was investigated and confirmed correct** — it matches
  Flutterwave's documented guidance. No change beyond the float tolerance.
- Webhook uses plain `verif-hash` string comparison — this is the **documented v3
  mechanism**, not a weakness. (v4's HMAC scheme is different; see §4.)
- No init/vote-flow refactor; no cleanup job for abandoned PENDING rows (out of scope).

---

## 4. Remaining risks

| # | Risk | Severity | Notes |
|---|---|---|---|
| 1 | **No real Flutterwave charge has been completed.** The mock encodes our understanding of the v3 contract; a live sandbox charge with a human completing checkout is still required. | 🔴 High (launch blocker) | See §6. Covers init link generation + real response shapes + real webhook delivery. |
| 2 | **v3 vs v4 API version unconfirmed.** Our code is v3 (`FLWSECK-` keys, `verif-hash`, `data.tx_ref`, `status: successful`). If the account is provisioned for v4, the webhook header (`flutterwave-signature` HMAC) and body (`data.reference`, `status: succeeded`) differ and the webhook would reject/not-find. | 🔴 High (launch blocker) | Confirm in the Flutterwave dashboard which API version the keys/webhook use. |
| 3 | **`initializePayment` live behavior unverified.** Request shape matches docs; the mock returns a link; but the real hosted-checkout link + redirect round-trip is only exercised by §6. | 🟠 Medium | |
| 4 | **Abandoned PENDING transactions accumulate.** No cleanup/expiry. | 🟢 Low | Reporting noise only; does not affect credited votes. Consider a later janitor. |
| 5 | **Synthetic email** when the `email` voter field is hidden (`no-reply+<ref>@awardsvote.app`). Receipts won't reach the voter. | 🟢 Low | Product decision; make `email` visible for real events if receipts matter. |
| 6 | **Admin server actions not yet browser-QA'd.** Unrelated to payments but still pending for launch. | 🟠 Medium | Tracked in `CURSOR_HANDOFF.md`. |

---

## 5. Answers to the four specific questions asked

1. **Does verify-by-reference behave correctly for our generated `tx_ref` flow?**
   Yes. The `GET /v3/transactions/verify_by_reference?tx_ref=` endpoint exists in v3.
   We generate a **fresh unique reference per attempt**, so there is no ambiguity
   about which transaction a reference maps to. Verified in simulation; needs a live
   confirmation (§6).

2. **What numeric amount format does Flutterwave return for NGN?**
   **Major units (Naira), numeric** — e.g. `500` means ₦500, **not** kobo. Our
   storage (whole-Naira `Int`) and comparison are aligned. Code now also tolerates a
   stringified/float amount defensively.

3. **Is the current `>=` amount comparison safe?**
   Yes — it is exactly Flutterwave's documented recommendation ("verify the amount
   paid is greater or equal to the amount you expect"). Hardened with a 0.5 float
   tolerance and string/number coercion. Currency must match exactly.

4. **Do callback-first, webhook-first, and repeated verification still credit once?**
   Yes — proven. Callback-first, webhook-first, repeated, and concurrent all credit
   **exactly once** (26/26 assertions). The guarantee comes from the atomic
   conditional `updateMany where paymentStatus = PENDING → PAID`; the increment runs
   only when that update affects exactly one row.

---

## 6. Manual steps YOU must perform for the real sandbox proof

These require a browser + Flutterwave test credentials and cannot be automated here.

1. **Confirm API version.** In the Flutterwave dashboard, confirm your keys/webhook
   use **API v3** (keys look like `FLWSECK_TEST-…`). If your account is v4-only, tell
   me — the webhook header/body handling needs a v3-vs-v4 adjustment before launch.
2. **Add test keys** to `.env`: `FLW_PUBLIC_KEY`, `FLW_SECRET_KEY` (test keys),
   `FLW_SECRET_HASH` (any value you also set in the dashboard). **Leave `FLW_BASE_URL`
   unset/commented** so the real API is used.
3. **Expose a public URL** for callback + webhook (Flutterwave must reach them):
   `ngrok http 3000` (or a preview deploy). Set `APP_BASE_URL` to that public URL.
4. **Set the webhook** in the Flutterwave dashboard to
   `https://<public-url>/api/payments/webhook` and the **Secret hash** equal to your
   `FLW_SECRET_HASH`.
5. **Prepare data:** `npm run db:seed`, then in `/admin` set the event to **LIVE** and
   add at least one category + candidate.
6. **Run a payment:** open `/vote/<candidateId>`, buy e.g. 2 votes, complete checkout
   with a **Flutterwave test card** (from their docs).
7. **Verify success:**
   - You land on `/payment/success?reference=…` showing PAID + the correct votes.
   - `candidate.totalVotes` increased by exactly the vote count (check `/admin/results`).
   - The transaction is `PAID` in `/admin/transactions` with `paidAt` set.
8. **Verify idempotency in the wild:** in the Flutterwave dashboard, **resend the
   webhook** for that transaction. Confirm `totalVotes` does **not** change.
9. **Verify a failure:** start a payment and cancel/fail it. Confirm no votes are
   credited and the transaction is not PAID.

If steps 7–9 pass, payments are launch-ready and I'll flip the status to green.

---

## 7. Files changed this pass

- `src/server/payments/verify.ts` — pending-vs-failed fix; float tolerance; `pending` result.
- `src/server/payments/flutterwave.ts` — `FLW_BASE_URL`; robust amount coercion.
- `src/lib/env.ts` — `FLW_BASE_URL` export.
- `src/app/api/payments/webhook/route.ts` — defensive reference extraction.
- `.env.example` — documented `FLW_BASE_URL`.
- Docs: this report + `CURSOR_HANDOFF.md` update.
- Test scaffolding (mock + harness) was run from a scratch dir / temp file and removed;
  no test rows remain in the DB.
