export type OrderItemPayload = {
  productName: string;
  productId: string;
  sku: string;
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
  paymentNumber: string;
  paymentMobile: string;
  transactionId: string;
  customerNote: string;
  couponCode: string;
  source: string;
};

// Public browser endpoint for the database-free order relay. Credentials remain
// protected by the relay server and are never included in this bundle.
export const ORDER_RELAY_URL = "https://edrelay-cl5hisrc.manus.space/api/orders";

export type OrderSubmitResult = {
  ok: boolean;
  configured: boolean;
  orderId?: string;
  duplicate?: boolean;
  error?: string;
};

export async function submitOrderToRelay(payload: OrderPayload): Promise<OrderSubmitResult> {
  if (!ORDER_RELAY_URL) {
    return { ok: false, configured: false, error: "Order relay is not configured yet." };
  }

  try {
    const response = await fetch(ORDER_RELAY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    });
    const result = (await response.json()) as OrderSubmitResult;
    if (!response.ok || !result.ok) return { ...result, ok: false, configured: true };
    return { ...result, ok: true, configured: true };
  } catch {
    return { ok: false, configured: true, error: "Order relay could not be reached." };
  }
}

// There is intentionally no browser order-history lookup. Order status is
// confirmed through the WhatsApp conversation and the courier's official portal.
