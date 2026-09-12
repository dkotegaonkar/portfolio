---
title: Authentication, MFA, identity and security work
topics: [auth, mfa, otp, sms, password expiry, sso, saml, cognito, security, snyk, magic link, privacy policy, consent]
repo: mple-nestjs (src/auth, src/users, src/sms, src/plivo, src/saml), mple-frontend (modules/userlogin), mple-admin (src/views/auth)
---

# Authentication, identity and security

## Multi-factor authentication and OTP

Built out Feb–June 2026, three-repo work each time.

- **WhatsApp OTP for forgot-password** (Feb 2026) — before SMS, the OTP went over
  WhatsApp, which the platform already had a Business API integration for.
- **Login by phone number or email** (Feb 2026) — enterprise field staff often don't have
  or don't remember a work email.
- **SMS OTP**: Plivo integrated first (`src/plivo/`, Feb 2026), including **DLT
  registration details** — India's Telecom Regulatory Authority requires every commercial
  SMS template and sender ID to be pre-registered on a Distributed Ledger; you cannot just
  send an SMS. Then **Fast SMS** was integrated in March 2026 (`src/sms/sms.service.ts`)
  as a faster/cheaper path.
- **MFA over SMS** for users (April 2026) and for admins (May 2026), with resend-OTP,
  a 10-minute OTP expiry, a back button on the OTP page, and toaster copy fixes.
- **Magic links** — with a bug fix in June 2026 and a hardening in Aug 2026: a magic login
  link now works exactly once.
- **SSO/SAML** (`src/saml`) with a PWA-specific fix for SSO-enabled orgs (Jan 2026).

## Password policy

June 2026: **password expiry** implemented in `auth.guard.ts` — passwords expire, and for
the last five days before expiry the user gets one warning per day (not on every request,
which was the first, annoying version). Frontend side, the warning is surfaced through the
axios interceptor so it appears regardless of which API call triggers it. An
`expirySelector` component in admin lets each org set its own policy, with tooltips.

Also: bulk password reset behind a cron auth guard (May 2026), passwords removed from the
bulk-upload sample sheet (April 2026), then a password column added back but visible only
to superadmins (May–June 2026).

## Authorization

A steady stream of auth-guard corrections, which is itself notable — someone was actively
looking for unguarded endpoints:

- "missing decorator roles injected" (Dec 2025)
- "auth guard added on hard-delete endpoint" (Jan 2026)
- "cron auth guard added" (April 2026)
- "auth guard added for schedulers" (July 2026)
- "authguard added" (Aug 2026)
- Custom guards: `AuthGuardAi.ts`, `Authgaurd.adminLogin.ts`,
  `Authguard.external-bulk-upload.ts`, `Authguard.external-org.ts`,
  `Authguard.special-org.ts`, `Authguard.user-training.ts`
- Deliberate exceptions, reasoned rather than accidental: the org-settings fetch endpoint
  was made *unprotected* (March 2026) because demo links have no authenticated user and
  still need to resolve the right call type.

**Partner admin** (April 2026) — a distinct role for reseller partners, scoped across bot,
conversation and roleplay-history surfaces.

## Impersonation

Admins can impersonate a user to debug. Getting this right took several passes
(Feb, June 2026): impersonation must not update the impersonated user's `lastActivity`,
across the dashboard, the footer layout, the nav header, and the axios interceptors. If it
did, adoption reports would show users as active when only an admin was looking at their
account — a data-integrity bug disguised as a UI bug.

## Consent and privacy

Aug 2026, a compliance push:

- **Dynamic tenant privacy policy** — each tenant serves its own policy text, with a
  `TenantConsent` component in the frontend, a consent gate in admin, campaigns carrying
  the right policy, and a backfill script (`scripts/backfill-tenant-privacy-policy.js`).
- **HDFC full consent checkmark** — a specific customer's compliance requirement on login.
- **WhatsApp opt-out** honoured at the user and organization level.
- **AI content watermarking** (July 2026) — an `ai-content-watermark.svg` overlaid on
  generated video and images, in both `mple-nestjs` and `mple-result-processing`, then
  optimized for performance. Disclosure of synthetic media.
- CC/BCC excluded from password and OTP emails (Aug 2026) — credentials were being copied
  to an org support address.
- Hardcoded emails removed on several occasions (Nov 2025, Jan 2026, April 2026).

## Security tooling and data integrity

- **Snyk** integrated into CI in `mple-admin` (Feb 2026), with org config and a `.snyk`
  policy file.
- **Cognito/MongoDB reconciliation scripts** (Aug 2026) —
  `scripts/cognito-mongo-reconcile.js` and `congnito-mongo-mistmatch-update.js` to find
  and repair users that exist in one identity store but not the other.
- "trim private key" (Aug 2026) and moving WhatsApp credentials into GitHub Actions
  secrets rather than config.
- A CSP report endpoint (`src/csp-report`).
