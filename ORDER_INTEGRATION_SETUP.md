# Electronics Dokan Order Relay

## Architecture

The customer-facing storefront remains a static GitHub Pages site. Checkout performs two coordinated handoffs:

1. The browser sends the structured order payload over HTTPS to the managed relay.
2. The relay validates the customer, address, products, payment fields and totals, then forwards the complete order to the protected Telegram bot.
3. The browser opens a URL-encoded WhatsApp draft containing the same complete order details.

```text
Customer
   ↓
GitHub Pages storefront
   ├── HTTPS JSON POST
   │      ↓
   │   Managed order relay
   │      ├── validates payload and totals
   │      ├── keeps only short-lived in-memory rate/idempotency data
   │      └── sends the full order to Telegram
   └── opens complete WhatsApp draft
```

The relay does not create an order archive, customer account, spreadsheet row, database record or filesystem order file. The existing external historical records are not modified by this repository change.

## Relay project

The relay is the separate managed project **Electronics Dokan Order Relay**. Its production origin is:

```text
https://edrelay-cl5hisrc.manus.space
```

The storefront calls:

```text
https://edrelay-cl5hisrc.manus.space/api/orders
```

The health endpoint is:

```text
https://edrelay-cl5hisrc.manus.space/_app/health
```

`GET /_app/health` must return a safe JSON response such as `storage: "none"` and must never return credentials. `POST /api/orders` is the only order endpoint.

## Protected relay configuration

The following values belong only in the managed server secret store:

| Variable | Purpose |
|---|---|
| `TELEGRAM_BOT_TOKEN` | Bot credential used by the server to call Telegram |
| `TELEGRAM_CHAT_ID` | Destination chat for order notifications |
| `ALLOWED_ORIGINS` | Comma-separated storefront origins; production includes `https://electronicsdokan.com` and `https://www.electronicsdokan.com` |

Never put the bot token or chat ID in React source, public assets, Git history, browser storage, logs or customer messages. The public relay URL is not a credential.

## Files and responsibilities

| File | Purpose |
|---|---|
| `client/src/orderIntegration.ts` | Browser-safe relay client and public endpoint constant |
| `client/src/App.tsx` | Checkout payload, Telegram relay submission, complete WhatsApp handoff and privacy/tracking copy |
| `client/public/config/site.json` | Storefront details, courier links and payment display configuration |
| `edrelay/server.ts` | Server-side validation, rate limiting, in-memory idempotency and Telegram delivery |

## Payload coverage

The checkout sends the customer name, primary and alternative contact values, email, full address, division, district, upazila, area, post office, post code, every product and variant, SKU, quantity, unit price, line subtotal, coupon, discount, delivery charge, subtotal, total, courier, payment method, payment account reference, payment mobile, transaction ID, customer note and storefront origin.

The relay validates required text, supported payment methods, numeric values, line subtotals and total arithmetic. It creates a short-lived order reference only for the Telegram message and suppresses repeated submissions with the same client request ID for 24 hours in process memory. It does not use that reference to build a permanent order-history service.

## Safe verification

Run the storefront checks locally:

```bash
pnpm check
pnpm build
```

Verify the relay health endpoint without sending an order:

```bash
curl -i https://edrelay-cl5hisrc.manus.space/_app/health
```

Do not send a real customer or test order to Telegram unless the owner explicitly approves that test. A successful health response confirms the relay process and configuration response only; it does not represent an order delivery test.

## Troubleshooting

| Symptom | Likely cause | Action |
|---|---|---|
| WhatsApp opens but Telegram delivery is not confirmed | Relay is unreachable, blocked by the public gateway, or Telegram rejected the message | Send the WhatsApp draft, then inspect the managed relay deployment and protected variables |
| Browser reports a CORS error | The storefront origin is missing from `ALLOWED_ORIGINS` | Add the exact HTTPS origin in the relay environment and redeploy |
| Relay returns `Order totals do not match item data` | A stale or altered browser payload was rejected | Refresh the storefront and submit again |
| Repeated click returns the same order reference | The same `clientRequestId` was submitted within the 24-hour idempotency window | This is expected duplicate protection |
| Old order-history wording appears | A stale GitHub Pages build or browser cache is being served | Wait for the Pages workflow and hard refresh |

## Security boundary

The browser is allowed to know the public relay URL and the customer-facing WhatsApp number. It must never know the Telegram token or destination chat ID. The relay is intentionally not a permanent order-management system; fulfilment communication happens through Telegram and WhatsApp, while shipment details are checked through the selected courier's official portal.
