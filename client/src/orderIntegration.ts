export type OrderItemPayload = {
  productName: string;
  productId: string;
  variantId?: string;
  sku: string;
  priceUnit?: "per_piece" | "per_2_pieces";
  quantity: number;
  unitPrice: number;
  subtotal: number;
};

export type OrderPayload = {
  clientRequestId: string;
  customer: {
    name: string;
    phone: string;
    whatsapp: string;
    email: string;
    address: string;
    district: string;
    upazila: string;
    area: string;
    division: string;
    postOffice: string;
    postCode: string;
  };
  items: OrderItemPayload[];
  subtotal: number;
  deliveryCharge: number;
  discount: number;
  total: number;
  courier: string;
  paymentMethod: string;
  paymentProvider: string;
  paymentProviderId: string;
  paymentAmount: number;
  paymentProofId: string;
  paymentNumber: string;
  paymentMobile: string;
  transactionId: string;
  customerNote: string;
  couponCode: string;
  source: string;
};

export type CheckoutIdentity = { orderNumber: string; idempotencyKey: string };

const CHECKOUT_IDENTITY_STORAGE_KEY = "electronics-dokan:checkout-identity";

function generateCheckoutUuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getCheckoutIdentity(): CheckoutIdentity {
  try {
    const saved = sessionStorage.getItem(CHECKOUT_IDENTITY_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<CheckoutIdentity>;
      if (typeof parsed.orderNumber === "string"
        && /^ED-\d{8}-[A-F0-9]{16}$/.test(parsed.orderNumber)
        && typeof parsed.idempotencyKey === "string"
        && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parsed.idempotencyKey)) {
        return { orderNumber: parsed.orderNumber, idempotencyKey: parsed.idempotencyKey };
      }
    }
  } catch {
    // Session storage can be unavailable in restrictive browser modes; the in-memory identity still works.
  }

  const date = new Date();
  const ymd = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  const identity = { orderNumber: `ED-${ymd}-${suffix}`, idempotencyKey: generateCheckoutUuid() };
  try {
    sessionStorage.setItem(CHECKOUT_IDENTITY_STORAGE_KEY, JSON.stringify(identity));
  } catch {
    // The caller retains this identity in component state for in-page retries.
  }
  return identity;
}

export function clearCheckoutIdentity(): void {
  try {
    sessionStorage.removeItem(CHECKOUT_IDENTITY_STORAGE_KEY);
  } catch {
    // Ignore unavailable session storage after a completed order.
  }
}

export type CustomerTrackingOrder = {
  orderNumber: string;
  trackingCode: string;
  items: OrderItemPayload[];
  subtotal: number;
  deliveryCharge: number;
  discount: number;
  total: number;
  orderStatus: string;
  courierStatus: string;
  courier: string;
  courierTrackingNumber: string;
  courierTrackingUrl: string;
  createdAt: string;
  updatedAt: string;
};

export const ORDER_SERVICE_ORIGIN = "https://edorders-a4wubss8.manus.space";
export const ORDER_RELAY_URL = `${ORDER_SERVICE_ORIGIN}/api/orders`;
export const PAYMENT_PROOF_UPLOAD_URL = `${ORDER_SERVICE_ORIGIN}/api/orders/payment-proof`;
export const LIVE_INVENTORY_URL = `${ORDER_SERVICE_ORIGIN}/api/catalog/inventory`;
export const CHECKOUT_SETTINGS_URL = `${ORDER_SERVICE_ORIGIN}/api/checkout/settings`;
export const BANGLA_QR_IMAGE_URL = `${ORDER_SERVICE_ORIGIN}/api/checkout/bangla-qr`;

export function getBanglaQrImageUrl(amountBdt: number): string {
  const url = new URL(BANGLA_QR_IMAGE_URL);
  url.searchParams.set("amount", String(amountBdt));
  return url.toString();
}

export type ManagedCoupon = {
  code: string;
  label: string;
  discountType: "fixed_amount" | "percent" | "free_shipping";
  discountValue: number;
};
export type ManagedCourier = { id: string; name: string; deliveryCharge: number; codAllowed: boolean };
export type ManagedPaymentProvider = { id: string; name: string; instructions: string; details: Array<{ label: string; value: string }>; codAllowed: boolean; deliveryChargeAdvanceRequired: boolean };
export type CheckoutSettings = { couriers: ManagedCourier[]; coupons: ManagedCoupon[]; paymentProviders: ManagedPaymentProvider[] };

export async function uploadPaymentProofToRelay(file: File, idempotencyKey: string): Promise<{ proofId: string }> {
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (!allowedTypes.has(file.type) || file.size < 1 || file.size > 5 * 1024 * 1024) {
    throw new Error("Upload a JPEG, PNG or WebP screenshot no larger than 5 MB.");
  }
  const response = await fetch(PAYMENT_PROOF_UPLOAD_URL, {
    method: "POST",
    headers: { "Content-Type": file.type, Accept: "application/json", "X-ED-Request": idempotencyKey },
    body: file,
  });
  const result = await response.json() as { ok?: boolean; proofId?: string; error?: string };
  if (!response.ok || !result.ok || typeof result.proofId !== "string") {
    throw new Error(result.error || "The payment screenshot could not be uploaded securely.");
  }
  return { proofId: result.proofId };
}

export async function fetchCheckoutSettings(): Promise<CheckoutSettings> {
  const response = await fetch(CHECKOUT_SETTINGS_URL, { headers: { Accept: "application/json" }, cache: "no-store" });
  const result = await response.json() as Partial<CheckoutSettings> & { error?: string };
  if (!response.ok || !Array.isArray(result.couriers) || !Array.isArray(result.coupons) || !Array.isArray(result.paymentProviders)) {
    throw new Error(result.error || "Courier, coupon and payment provider settings could not be loaded.");
  }
  const validProviders = result.paymentProviders.every((provider) => provider && typeof provider.id === "string" && provider.id.length > 0 && typeof provider.name === "string" && typeof provider.instructions === "string" && Array.isArray(provider.details) && provider.details.every((detail) => detail && typeof detail.label === "string" && typeof detail.value === "string") && typeof provider.codAllowed === "boolean" && typeof provider.deliveryChargeAdvanceRequired === "boolean");
  if (!validProviders) throw new Error("Live payment provider settings are invalid.");
  return { couriers: result.couriers, coupons: result.coupons, paymentProviders: result.paymentProviders };
}

export type LiveInventoryItem = {
  productId: string;
  variantId: string;
  sku: string;
  unitPrice: number;
  currency: string;
  priceUnit: "per_piece" | "per_2_pieces";
  stockQuantity: number | null;
};

export type LiveCatalogProduct = { id: string; [key: string]: unknown };
export type LiveCatalog = { items: LiveInventoryItem[]; products: LiveCatalogProduct[] };

export async function fetchLiveCatalog(): Promise<LiveCatalog> {
  const response = await fetch(LIVE_INVENTORY_URL, { headers: { Accept: "application/json" }, cache: "no-store" });
  const result = await response.json() as { items?: LiveInventoryItem[]; products?: LiveCatalogProduct[]; error?: string };
  if (!response.ok || !Array.isArray(result.items) || !Array.isArray(result.products)) throw new Error(result.error || "Live catalogue, prices and stock could not be loaded.");
  return { items: result.items, products: result.products };
}

export async function fetchLiveInventory(): Promise<LiveInventoryItem[]> {
  return (await fetchLiveCatalog()).items;
}

export type OrderSubmitResult = {
  ok: boolean;
  configured: boolean;
  orderId?: string;
  trackingCode?: string;
  duplicate?: boolean;
  notificationPending?: boolean;
  error?: string;
  code?: string;
  statusCode?: number;
};

export async function submitOrderToRelay(payload: OrderPayload, idempotencyKey: string): Promise<OrderSubmitResult> {
  try {
    const response = await fetch(ORDER_RELAY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-ED-Request": idempotencyKey },
      body: JSON.stringify(payload),
      keepalive: true,
    });
    const result = (await response.json()) as OrderSubmitResult;
    if (!response.ok || !result.ok) return { ...result, ok: false, configured: true, statusCode: response.status };
    return { ...result, ok: true, configured: true, statusCode: response.status };
  } catch {
    return { ok: false, configured: true, error: "Order service could not be reached." };
  }
}

export async function lookupOrderTracking(trackingCode: string, phone: string): Promise<CustomerTrackingOrder> {
  const response = await fetch(`${ORDER_SERVICE_ORIGIN}/api/orders/track`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ trackingCode, phone }),
  });
  const result = (await response.json()) as { order?: CustomerTrackingOrder; error?: string };
  if (!response.ok || !result.order) {
    throw new Error(result.error || "We could not find an order matching those details.");
  }
  return result.order;
}
