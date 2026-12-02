# Electronics Dokan order management integration

## Architecture

The storefront remains a static GitHub Pages site. Checkout now submits the existing structured order payload over HTTPS to the Electronics Dokan Orders app. The server validates it, writes the order and audit event to MySQL, then sends a Telegram notification. If Telegram delivery fails, the saved order remains visible in the admin dashboard and can be retried. The customer is also given a WhatsApp handoff as before.

```text
Customer
   ↓
GitHub Pages storefront (electronicsdokan.com)
   ├── POST /api/orders/payment-proof ──→ Orders app (private image upload)
   ├── POST /api/orders ──→ Orders app
   │                         ├── validate + deduplicate
   │                         ├── persist order + audit event in MySQL
   │                         └── send server-side Telegram notification
   ├── GET /api/catalog/inventory (live prices + stock; storefront-origin CORS)
   ├── GET /api/checkout/settings (active coupons + current courier charges; storefront-origin CORS)
   ├── POST /api/orders/track (tracking code + checkout phone)
   └── open WhatsApp draft

Owner → Orders app /admin → Manus OAuth + owner allowlist → order operations
```

## Published Orders app

The managed app origin is:

```text
https://edorders-a4wubss8.manus.space
```

Useful routes:

| Path | Purpose |
|---|---|
| `/admin` | Owner-only order dashboard, full order editing, shipment/status updates, product metadata/price/stock editing |
| `/track` | Customer lookup page (the main storefront also has `/tracking`) |
| `/api/health` | Unauthenticated health response |
| `/api/orders` | Storefront checkout submission; server recalculates the COD advance or prepaid total |
| `/api/orders/payment-proof` | Raw JPEG/PNG/WebP screenshot upload, max 5 MB; object is stored privately and indexed in MySQL |
| `/api/orders/track` | Customer-safe tracking lookup |
| `/api/admin/*` | Owner-authorized order and inventory reads/updates, Telegram retry APIs |
| `/api/admin/orders/:id/payment-proof` | Owner-only, 5-minute signed retrieval link for the order screenshot |
| `/api/admin/orders/:id/payment-review` | Owner-only verify/reject action; payment review is audited |
| `/api/checkout/settings` | Public, storefront-origin-only active coupon rules and current courier charges |
| `/api/admin/commerce` | Owner-only coupon list/create/edit/disable and courier-charge updates |
| `/api/catalog/inventory` | Public read-only complete product catalogue overlaid with current product/variant prices and stock, limited by storefront-origin CORS |
| `/api/admin/catalog/:productId` | Owner-only complete product metadata read/update; stable product and variant IDs are required |

The storefront calls `https://edorders-a4wubss8.manus.space/api/orders` and `https://edorders-a4wubss8.manus.space/api/orders/track`. The Orders app's page visibility is owner/private; its `/api/*` routes are handled by the application. The customer tracking workflow is embedded on the public storefront, so customers do not need to visit the admin app.

## Data and security boundaries

The database retains customer contact details, delivery address, items/variants, quantities, amounts, coupon, courier, payment method/provider/reference fields, transaction identifier, payment review state, private proof index ID, customer note, source, order/courier statuses, courier waybill/link, Telegram delivery state and an audit history. Screenshot bytes are stored under the private object-storage namespace; only the object key and metadata are indexed in the database. Private order APIs and screenshot retrieval require Manus OAuth and exactly one email matching `OWNER_EMAIL`; no other email address is admitted. Admin responses are marked `private, no-store`; screenshot retrieval issues a short-lived signed URL only after owner authorization.

The browser may know the public Orders app origin; it must never receive the Telegram bot token or destination chat ID. The storefront fetches complete editable product metadata and overlays current prices/variant prices/stock, periodically refreshes it and disables checkout when live catalog data is unavailable. It also loads active coupons and courier fees from `/api/checkout/settings`; it disables checkout when those settings are unavailable. On submission, the Orders server derives the coupon rule, discount, courier charge and total again from persisted settings instead of trusting client amounts. `ED20` and `EDFREESHIP` are permanently reserved and rejected server-side; the remaining existing fixed-value offers were moved into the coupon table so the owner can manage them there. The server allows checkout and settings requests only from `https://electronicsdokan.com` and `https://www.electronicsdokan.com`. Customer lookup requires the random tracking code issued at checkout and the order's checkout phone number, is rate-limited, and returns only customer-safe order/status/shipment details (not a full address, phone, email, payment credentials, or internal notes).

Checkout also prepares a WhatsApp summary, but the payment screenshot is not included in that message or in Telegram. The store Privacy page discloses checkout data collection, Telegram order-notification use, private screenshot review and WhatsApp's separate privacy practices.

## Protected configuration

These values are held only in the managed server secret store:

| Variable | Purpose |
|---|---|
| `TELEGRAM_BOT_TOKEN` | Server credential for Telegram Bot API calls |
| `TELEGRAM_CHAT_ID` | Destination chat/group ID for order notifications |
| `OWNER_EMAIL` | The sole authorized order administrator |

Never put the bot token, chat ID or administrator email in React source, public assets, browser storage, logs, URLs, or customer messages. The public app origin is not a credential.

## Files and responsibilities

| File | Purpose |
|---|---|
| `client/src/orderIntegration.ts` | Browser-safe order submission, private screenshot upload and tracking clients; public app origin |
| Orders app `client/src/pages/CommerceSettingsPanel.tsx` | Owner-only coupon generation/management and courier fee editor |
| `client/src/OrderTrackingPage.tsx` | Storefront tracking form, safe result view, WhatsApp and courier links |
| `client/src/orderTracking.css` | Responsive tracking form/result styles |
| `client/src/App.tsx` | Existing checkout payload and handoff, routing, confirmation and Privacy copy |
| `client/public/config/site.json` | Store details, courier links and payment display configuration |

## Payload and idempotency

The payload includes customer name, phone and alternative contact, optional email, full address and sub-locations, every product/variant, SKU, quantity, unit price and line subtotal, coupon, discount, delivery charge, subtotal, total, courier, payment method/provider/account reference, payer mobile, transaction ID, paid-now amount, private proof ID, customer note, storefront origin and client request ID.

The client request ID remains the human-readable order reference. Separately, the storefront creates a cryptographically random UUID, retains it in the current browser tab for retries, and sends it in the `X-ED-Request` header. The server uses that header as the unique idempotency key; a repeated key with different order details is rejected rather than attached to an unrelated order. Older callers without the header remain accepted using their client request ID as a compatibility fallback. The server creates a separate random tracking code. A single transaction writes the new order and its initial audit event. Telegram credentials are used only server-side.

The WhatsApp draft is prepared in a new tab opened synchronously with the checkout action, then navigated to the final message after the order request completes. If the browser blocks that tab, checkout shows an explicit WhatsApp link instead.

## Payment advance and private screenshot review
When Cash on Delivery is selected, checkout requires an eligible COD provider selection. That provider's setting determines whether the current configured courier delivery charge (after any applicable checkout discount) must be paid before order submission; otherwise the full total remains due on delivery. For other payment methods, the full authoritative order total is payable now. The Orders server independently recomputes courier charge, coupon, total and required paid-now amount; it rejects a mismatched amount.

For any non-zero paid-now amount, all configured providers—including bKash, Nagad, Rocket, Bangla QR, NPSB and future providers—require payer mobile, transaction ID and a JPEG, PNG or WebP screenshot (maximum 5 MB). NPSB's supplied bank fields are stored separately so customers can copy each value individually. The browser uploads raw image bytes to `/api/orders/payment-proof`; the server checks declared MIME, image signature, size, rate limit and storefront origin before placing the object in private storage. Only its private key and metadata are recorded in `payment_proof_uploads`; the private storage key is never sent to the browser or Telegram.

The owner opens an order in `/admin` to request a five-minute signed screenshot URL, view the proof, and mark it verified or rejected. Signed URLs are refreshed on demand. The dashboard shows provider, paid-now amount, balance, payer mobile and transaction ID; the proof is not returned by customer tracking or sent to Telegram. The initial payment state is `pending`; confirmation/processing/shipping changes are blocked while review is unresolved. Payment-reference or amount changes return the proof to review. A no-advance order uses `not_required` and needs no screenshot.

## Safe verification

Run the storefront checks locally:

```bash
pnpm check
pnpm build
```

Check the published service without sending an order:

```bash
curl -i https://edorders-a4wubss8.manus.space/api/health
```

An unknown tracking-code lookup may be used to verify a safe `404` response. Do not send a real customer or fake/test order to the configured Telegram chat unless the owner explicitly approves that test. Health, CORS and unknown-code checks do not represent a successful order or Telegram delivery.

## Troubleshooting

| Symptom | Likely cause | Action |
|---|---|---|
| Checkout says the order service could not be reached | Published app is unavailable or browser network request failed | Check `/api/health`, storefront origin and the published app status; submit the WhatsApp draft as fallback |
| Browser reports a CORS error | Request origin is not one of the exact allowed storefront origins | Confirm whether the site is using `electronicsdokan.com` or `www.electronicsdokan.com` and adjust the app allowlist intentionally |
| Order is saved but Telegram notification is pending | Telegram rejected the message or is unavailable | Open the order dashboard and use the Telegram retry action |
| Tracking cannot find an order | Tracking code or checkout phone does not match | Re-enter the issued tracking code and the phone number used for checkout |
| The storefront still shows older tracking/privacy content | GitHub Pages has not finished deploying or a browser is showing cached assets | Check the Pages workflow and hard-refresh after deployment |


## Live inventory and opening stock

The owner dashboard exposes a searchable, paginated inventory editor for products and selectable variants. Prices are whole-number BDT amounts. Stock is entered in physical pieces; a `per_2_pieces` variant consumes two physical pieces per ordered unit. A blank stock field means the real opening count has not been entered; zero is an explicit out-of-stock count. Catalogue seed rows initialize missing products only and never replace existing prices or stock. The store must not go live with purchasable stock until the owner enters actual opening counts; do not infer inventory from static catalogue availability text.

Successful order acceptance verifies database prices and available stock in a transaction, saves the authoritative order-time snapshot, decrements inventory once, and records audit events. Rejected or idempotent duplicate submissions do not consume stock again. The storefront footer has a tracking shortcut; customer tracking shows the saved courier, status, waybill and customer-safe direct tracking URL when available.

The order detail drawer includes print-only shipping-label and invoice layouts. Print output includes saved address, customer contact, order/waybill, item prices and quantities, totals and payment reference as applicable, while hiding dashboard chrome.

The owner can edit the complete product JSON metadata and each existing variant's customer-facing fields. Catalog writes keep product/variant identity stable, synchronize changed prices into the inventory rows, and record before/after catalogue audit events; physical stock remains in its separate inventory control. Order edits can change customer/address/payment/shipping fields and add/remove/replace item lines. The server locks the order and affected inventory rows, reconciles each old/new line using the saved/current price unit, validates totals, and writes the edit and its before/after audit snapshot in one transaction. Unknown or insufficient stock rejects the entire edit. Order reference, tracking code, idempotency ID, original source and creation time are retained.

The managed MySQL database is shared by development and production. The additive product metadata/audit migration was applied and the insert-only seed added 177 catalogue metadata records without overwriting inventory prices, stock, or orders. Do not use fake orders or test Telegram messages during validation. The inventory table has 341 product/variant rows; opening stock is still unknown until the owner enters actual physical counts. Do not open purchasing until those real counts are entered.


## Amount-specific Bangla QR

For the active Bangla QR provider, checkout requests `GET /api/checkout/bangla-qr?amount=<payable BDT integer>` from the Orders service. The endpoint returns a no-store downloadable PNG generated from the exact dynamic QR sample supplied by the owner; only Tag 54 amount and the dependent Tag 63 CRC-16/CCITT-FALSE change. The proprietary payload remains server-side. COD orders use the configured delivery-charge advance as the QR amount; prepaid orders use the full payable order total. QR display/download does not verify a transaction or mark an order paid: customers still submit payment details and proof, and the sole admin reviews it in the existing dashboard.
