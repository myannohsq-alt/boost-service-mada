<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep one `ServiceForm` for all catalogue orders and use `reaction:<key>` in order notes for reaction routing; this preserves the existing order RPC and lets the server select the correct provider product.
- Treat catalogue pack `unit` as a pricing divisor rather than a universal order minimum; the public minimum is 100 and the backend validates provider limits before charging.
- Only Réactions Vazaha exposes visibility: invisible appends `;visibility:invisible` to `reaction:<key>`; invisible uses its own catalogue service price and offers only like, love, haha and mix.
- Keep Facebook Gasy as one catalogue card with two underlying orderable services; the selected service ID preserves distinct reaction/follower provider routing and server-side pricing.
- Keep the client sidebar navigation in Layout separate from the full admin navigation; clients need exactly five menu actions while admins retain their complete menu.
- Share the login experience between / and /auth; this keeps sign-in, signup, recovery, and post-auth Services navigation consistent without duplicate forms.
- Keep the dark navy/orange palette in global semantic tokens and reuse the shared login on / and /auth; this keeps every page themed consistently.
- Keep home-screen installability manifest-only, without an app-shell service worker; the site requires live network access and preview must not serve stale cached code.
- Keep group text messages in the shared paid chat and local photo/voice entries scoped to their author account; local media cannot be shared across members without server storage.
- Store every recorded tutorial clip in the private `tutorial-videos` storage bucket as `<name>.mp4` (H.264) plus `<name>.webm` (VP9), served via short-lived signed URLs issued by an auth-checked server function (no client storage read policy); tutorials are sign-in-only and public/ files bypass that, while MP4 covers Safari/Android and WebM proves playback in test Chromium.
- Use the shared public-page SEO helper for indexable information pages, with self-referencing canonical URLs and share-sized images only on leaf pages displaying that image; this prevents inherited homepage metadata and oversized social previews.
- When SMMGen cancels an order, reconcileOrders resends it once (retry_count gate), then refunds the customer automatically on a second cancel; owner chose auto-refund so customers never lose money on provider failures.
- Group chat lock lives in `chat_settings.locked` and is enforced inside `send_chat_message` (admins bypass); the UI check alone is not security.
- Catalogue maintenance uses `scripts/audit-catalogue.ts` with an explicit apply flag and typed pricing/refill checks; it updates only catalogue rows, preserves closed/manual services, and never mutates customer balances or orders.
- Réactions Mix orders are finished only when every `mix_parts` provider order finishes (`src/lib/mix-status.ts`); a canceled part refunds its share once; the status was wrongly taken from the first part only.
- Admins are never blocked in the group chat (lock, bans, AI moderation); only customers are moderated, per owner request.
- Keep the temporary maintenance screen at the root before auth providers mount, controlled by MAINTENANCE_ENABLED; it must render without Cloud access and leave public API handlers unchanged.
