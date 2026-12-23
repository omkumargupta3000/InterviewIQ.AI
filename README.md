# InterviewIQ.AI

React/Vite mock interview frontend; Express and MongoDB API. Google sign-in via Firebase, optional resume PDF text extraction, LLM-generated questions, browser text-to-speech and speech transcription, feedback reports, and optional Razorpay test-mode credit purchases. The avatar video is prerecorded; feedback scores are based on the answer transcript, not biometric or audio analysis. Explicit non-answers bypass the model and score zero; off-topic or wholly incorrect model classifications also score zero. Correctness caps the overall score, so fluent but wrong answers cannot earn high marks. Per-question scores appear beside feedback.

## Run locally

Use Node 22.13+ and a **test MongoDB replica set / Atlas test database**. MongoDB transactions are required for credits and purchases.

1. Run `npm ci` in both `server` and `client`.
2. Copy `.env.example` to `.env` in each. Configure a fresh JWT secret (at least 32 random characters), the Firebase project ID and public browser API key for the same project, and test DB/AI settings. For checkout testing only, use Razorpay test mode credentials. Never commit private secrets.
3. Run `npm start` in `server` and `npm run dev` in `client`. The default API port is 6000; set VITE_SERVER_URL if you change it.
4. Run `npm test` in `server`; `npm run lint` and `npm run build` in `client`. Tests use synthetic identities and payment fixtures, not live payments or real resumes.

## Security changes and deployment checklist

- The server verifies a Firebase ID token for verified Google sign-in instead of trusting posted email/name. The old session format is invalidated. Existing accounts may link only to their verified email; duplicate identity conflicts fail closed. **Rotate the JWT secret on any environment that ran the old login**; review existing account activity.
- CORS and explicit Origin checks protect cross-origin writes; set CLIENT_ORIGINS to the exact deployed HTTPS frontend and set NODE_ENV=production. Cross-site cookies require HTTPS and browser support for third-party cookies; a same-origin reverse proxy is preferable for reliable production sessions. Configure TRUST_PROXY_HOPS only if the actual proxy topology requires it.
- Ownership is required on all interview-specific endpoints. PDF upload is restricted to 5 MB/12 pages with basic contact-redaction, input validation, rate limiting and bounded AI output. The remaining resume content is sent to OpenRouter for analysis; users should avoid unnecessary personal information. The question timer remains a client-side practice aid, not secure exam proctoring.
- Listed prices and credits are server-controlled. The gateway payment must be captured, matching the original owner, order, amount and currency. Transactions atomically mark paid and credit the account, with repeated verification returning the current balance rather than minting duplicate credits. Old orders made before server pricing was introduced must be reconciled manually against the payment provider and never credited automatically. Existing payments are not modified. **Live checkout is disabled unless the owner explicitly sets ENABLE_LIVE_PAYMENTS=true** after audit, test-mode verification and reconciliation. Do not repeat a real payment when verification fails.
- Test replica-set transaction behavior, duplicate ID indexes, real Google sign-in, OpenRouter, test-mode gateway capture, mobile UI and consent/privacy expectations on a private staging URL before production. Production rollout is not part of these local tests.
