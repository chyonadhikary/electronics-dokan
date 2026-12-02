import { useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, ChevronRight, MessageCircle, PackageCheck, Search, Truck } from "lucide-react";
import { fetchCheckoutSettings, lookupOrderTracking, type CustomerTrackingOrder } from "./orderIntegration";
import "./orderTracking.css";

type TrackingSiteConfig = {
  whatsappInternational: string;
  shipping: { couriers: Array<{ id: string; name: string; trackingUrl?: string }> };
};

type Props = {
  site: TrackingSiteConfig;
  navigate: (path: string) => void;
};

const orderLabels: Record<string, [string, string]> = {
  pending: ["অপেক্ষমান", "Pending"],
  confirmed: ["নিশ্চিত", "Confirmed"],
  processing: ["প্রস্তুত হচ্ছে", "Processing"],
  shipped: ["কুরিয়ারে পাঠানো হয়েছে", "Shipped"],
  delivered: ["ডেলিভারি সম্পন্ন", "Delivered"],
  cancelled: ["বাতিল", "Cancelled"],
};

const courierLabels: Record<string, [string, string]> = {
  not_shipped: ["কুরিয়ারে হস্তান্তর হয়নি", "Not shipped"],
  label_created: ["শিপমেন্ট তৈরি হয়েছে", "Label created"],
  picked_up: ["কুরিয়ার সংগ্রহ করেছে", "Picked up"],
  in_transit: ["পথে আছে", "In transit"],
  out_for_delivery: ["ডেলিভারির জন্য বের হয়েছে", "Out for delivery"],
  delivered: ["ডেলিভারি সম্পন্ন", "Delivered"],
  delivery_failed: ["ডেলিভারি হয়নি", "Delivery failed"],
  returned: ["ফেরত পাঠানো হয়েছে", "Returned"],
};

function getStatusLabel(labels: Record<string, [string, string]>, value: string, bn: boolean) {
  return labels[value]?.[bn ? 0 : 1] ?? value.replaceAll("_", " ");
}

function formatMoney(value: number, bn: boolean) {
  return new Intl.NumberFormat(bn ? "bn-BD" : "en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string, bn: boolean) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(bn ? "bn-BD" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function OrderTrackingPage({ site, navigate }: Props) {
  const bn = document.documentElement.lang === "bn";
  const [couriers, setCouriers] = useState<TrackingSiteConfig["shipping"]["couriers"]>([]);
  useEffect(() => {
    let active = true;
    fetchCheckoutSettings().then((settings) => {
      if (active) setCouriers(settings.couriers.map((courier) => ({ ...courier, ...site.shipping.couriers.find((known) => known.id === courier.id), id: courier.id, name: courier.name })));
    }).catch(() => { if (active) setCouriers([]); });
    return () => { active = false; };
  }, [site]);
  const [trackingCode, setTrackingCode] = useState(() => new URLSearchParams(window.location.search).get("code") ?? "");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState<CustomerTrackingOrder | null>(null);

  const submitLookup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    setOrder(null);
    try {
      const result = await lookupOrderTracking(trackingCode.trim(), phone.trim());
      setOrder(result);
    } catch (lookupError) {
      setError(
        bn
          ? "এই tracking code ও ফোন নম্বরের সঙ্গে মিলে এমন অর্ডার পাওয়া যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।"
          : lookupError instanceof Error
            ? lookupError.message
            : "We could not find an order matching those details.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-wrap">
      <div className="container breadcrumb">
        <button onClick={() => navigate("/")}>{bn ? "হোম" : "Home"}</button>
        <ChevronRight size={14} />
        <span>{bn ? "অর্ডার ট্র্যাকিং" : "Order tracking"}</span>
      </div>

      <div className="container tracking-hero">
        <div className="eyebrow"><span className="eyebrow-line" />{bn ? "আপডেট দেখুন" : "Order updates"}</div>
        <h1>{bn ? "আপনার অর্ডার ট্র্যাক করুন" : "Track your order"}</h1>
        <p>{bn ? "Checkout-এ পাওয়া tracking code এবং অর্ডারে ব্যবহৃত ফোন নম্বর দিয়ে সর্বশেষ অবস্থা দেখুন।" : "Enter the tracking code from checkout and the phone number used for the order to see its latest status."}</p>
      </div>

      <section className="container order-track-panel">
        <article className="order-track-card order-lookup-card">
          <h2>{bn ? "অর্ডারের তথ্য দিন" : "Look up an order"}</h2>
          <p>{bn ? "গোপনীয়তার জন্য tracking code ও checkout phone—দুটিই মিলতে হবে।" : "For privacy, both your tracking code and checkout phone number must match."}</p>
          <form className="order-lookup-form" onSubmit={submitLookup}>
            <label className="field">
              <span>{bn ? "Tracking code" : "Tracking code"}<b>*</b></span>
              <input
                autoComplete="off"
                name="trackingCode"
                required
                maxLength={24}
                value={trackingCode}
                onChange={(event) => setTrackingCode(event.target.value.toUpperCase())}
                placeholder="ED-XXXXXXXXXXXXXXXX"
              />
            </label>
            <label className="field">
              <span>{bn ? "অর্ডারে ব্যবহৃত ফোন নম্বর" : "Checkout phone number"}<b>*</b></span>
              <input
                autoComplete="tel"
                inputMode="tel"
                name="phone"
                required
                maxLength={24}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="01XXXXXXXXX"
              />
            </label>
            {error && <p className="order-lookup-error" role="alert">{error}</p>}
            <button className="button button-primary order-lookup-submit" type="submit" disabled={loading}>
              {loading ? <PackageCheck size={17} /> : <Search size={17} />}
              {loading ? (bn ? "খোঁজা হচ্ছে…" : "Looking up…") : (bn ? "অর্ডার খুঁজুন" : "Find order")}
            </button>
          </form>

          {order && <TrackingResult order={order} bn={bn} />}
        </article>

        <aside className="order-track-card">
          <h2>{bn ? "আরও সহায়তা দরকার?" : "Need more help?"}</h2>
          <p>{bn ? "অর্ডার নম্বরসহ আমাদের WhatsApp-এ যোগাযোগ করুন। কুরিয়ার tracking number পেলে official courier portal-এ live shipment update-ও দেখতে পারবেন।" : "Message us on WhatsApp with your order number. Once a courier tracking number is available, you can also follow the live shipment update on the official courier portal."}</p>
          <a className="button button-whatsapp" href={`https://wa.me/${site.whatsappInternational}`} target="_blank" rel="noreferrer">
            <MessageCircle size={18} />{bn ? "WhatsApp-এ যোগাযোগ করুন" : "Contact us on WhatsApp"}<ArrowUpRight size={16} />
          </a>
          <div className="tracking-help" style={{ margin: "22px 0 0" }}>
            <Truck size={18} />
            <p>{bn ? "Courier portal বেছে নিন:" : "Official courier portals:"}</p>
          </div>
          <div className="courier-tracking-links">
            {couriers.map((courier) => courier.trackingUrl ? (
              <a key={courier.id} href={courier.trackingUrl} target="_blank" rel="noreferrer">
                {courier.name}<ArrowUpRight size={14} />
              </a>
            ) : <span key={courier.id} className="courier-tracking-name">{courier.name}</span>)}
          </div>
        </aside>
      </section>
    </div>
  );
}

function TrackingResult({ order, bn }: { order: CustomerTrackingOrder; bn: boolean }) {
  return (
    <div className="order-lookup-result" aria-live="polite">
      <div className="order-lookup-result-heading">
        <div>
          <span className="order-lookup-label">{bn ? "Order number" : "Order number"}</span>
          <strong>{order.orderNumber}</strong>
        </div>
        <span className={`order-status-chip order-status-${order.orderStatus}`}>
          {getStatusLabel(orderLabels, order.orderStatus, bn)}
        </span>
      </div>
      <div className="order-lookup-grid">
        <div>
          <span className="order-lookup-label">{bn ? "কুরিয়ার অবস্থা" : "Courier status"}</span>
          <strong>{getStatusLabel(courierLabels, order.courierStatus, bn)}</strong>
        </div>
        <div>
          <span className="order-lookup-label">{bn ? "Courier" : "Courier"}</span>
          <strong>{order.courier || (bn ? "এখনও নির্ধারিত নয়" : "Not assigned yet")}</strong>
        </div>
        {order.courierTrackingNumber && <div>
          <span className="order-lookup-label">{bn ? "Courier tracking number" : "Courier tracking number"}</span>
          <strong>{order.courierTrackingNumber}</strong>
        </div>}
        <div>
          <span className="order-lookup-label">{bn ? "সর্বশেষ আপডেট" : "Last updated"}</span>
          <strong>{formatDate(order.updatedAt, bn)}</strong>
        </div>
      </div>

      {order.courierTrackingUrl && <a className="order-lookup-courier-link" href={order.courierTrackingUrl} target="_blank" rel="noreferrer">
        <Truck size={15} />{bn ? "কুরিয়ার সাইটে shipment দেখুন" : "Open courier shipment tracking"}<ArrowUpRight size={14} />
      </a>}

      <div className="order-lookup-items">
        <h3>{bn ? "অর্ডারের পণ্য" : "Order items"}</h3>
        {order.items.map((item, index) => (
          <div className="order-lookup-item" key={`${item.productId}-${item.sku}-${index}`}>
            <span>{item.productName}<small>{item.quantity} × {formatMoney(item.unitPrice, bn)}</small></span>
            <strong>{formatMoney(item.subtotal, bn)}</strong>
          </div>
        ))}
        <div className="order-lookup-total"><span>{bn ? "মোট" : "Total"}</span><strong>{formatMoney(order.total, bn)}</strong></div>
      </div>
      <p className="order-lookup-updated">{bn ? "অর্ডার করা হয়েছে" : "Order placed"}: {formatDate(order.createdAt, bn)}</p>
    </div>
  );
}
