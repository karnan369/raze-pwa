# RAZE Production Checklist

## PWA

- Manifest has app name, theme colors, standalone display, and maskable icons.
- Service worker caches the app shell and removes old caches on activation.
- Install prompt is handled without blocking normal app use.
- Offline banner appears when the network drops.

## Security

- No third-party scripts.
- Content Security Policy is defined in `index.html`.
- Dev server sends `nosniff`, `no-referrer`, and restricted permissions headers.
- Payment permission is explicitly disabled.

## Product Integrity

- Human-to-human chat is not present.
- The main chat screen only opens bot or agent threads.
- Billing, tiers, paywalls, Stripe, and subscriptions are not present.
- Bot IDs are validated before local deployment.
- User-provided bot data is rendered through DOM APIs, not raw HTML.

## Next Backend Milestones

- Replace `localStorage` with authenticated workspace storage.
- Add real bot deployment API and runtime health checks.
- Add channel and group permission policies.
- Add signed audit events.
- Add encrypted agent credentials and rotation flows.
