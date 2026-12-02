import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, MessageCircle, X } from "lucide-react";

type LocationData = { divisions: Array<{ name: string; districts: Array<{ name: string; upazilas: Array<{ name: string; postOffices: Array<{ name: string; postCode: string }> }> }> }> };
type CustomerDraft = { fullName: string; mobile: string; email: string; division: string; district: string; upazila: string; postOffice: string; postCode: string; area: string };

const emptyDraft: CustomerDraft = { fullName: "", mobile: "", email: "", division: "", district: "", upazila: "", postOffice: "", postCode: "", area: "" };

export function OrderAssistant({ locations, language, onApply, onClose }: { locations: LocationData | null; language: "en" | "bn"; onApply: (draft: CustomerDraft) => void; onClose: () => void }) {
  const bn = language === "bn";
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<CustomerDraft>(emptyDraft);
  const [error, setError] = useState("");
  const division = locations?.divisions.find((item) => item.name === draft.division);
  const district = division?.districts.find((item) => item.name === draft.district);
  const upazila = district?.upazilas.find((item) => item.name === draft.upazila);
  const update = (key: keyof CustomerDraft, value: string) => setDraft((current) => ({ ...current, [key]: value, ...(key === "division" ? { district: "", upazila: "", postOffice: "", postCode: "" } : {}), ...(key === "district" ? { upazila: "", postOffice: "", postCode: "" } : {}), ...(key === "upazila" ? { postOffice: "", postCode: "" } : {}), ...(key === "postOffice" ? { postCode: upazila?.postOffices.find((item) => item.name === value)?.postCode || "" } : {}) }));
  const labels = bn ? ["যোগাযোগ", "ঠিকানা", "এলাকা", "যাচাই"] : ["Contact", "Address", "Locality", "Review"];
  const field = (label: string, key: keyof CustomerDraft, placeholder = "", type = "text") => <label className="order-assistant-field"><span>{label}</span><input type={type} value={draft[key]} placeholder={placeholder} onChange={(event) => update(key, event.target.value)} /></label>;
  const select = (label: string, key: "division" | "district" | "upazila" | "postOffice", values: string[], disabled = false) => <label className="order-assistant-field"><span>{label}</span><select value={draft[key]} disabled={disabled} onChange={(event) => update(key, event.target.value)}><option value="">{bn ? "নির্বাচন করুন" : "Choose"}</option>{values.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>;
  const stepReady = useMemo(() => step === 0 ? Boolean(draft.fullName.trim() && /^01[3-9]\d{8}$/.test(draft.mobile.replace(/[\s-]/g, ""))) : step === 1 ? Boolean(draft.division && draft.district) : step === 2 ? Boolean(draft.upazila && draft.postOffice && draft.area.trim()) : true, [step, draft]);
  const next = () => { setError(""); if (!stepReady) { setError(bn ? "এই ধাপের প্রয়োজনীয় তথ্য পূরণ করুন।" : "Please complete the required fields for this step."); return; } if (step < 3) setStep((value) => value + 1); else onApply(draft); };
  return <section className="order-assistant" aria-labelledby="order-assistant-title">
    <header className="order-assistant-header"><span className="order-assistant-icon"><MessageCircle size={18} /></span><div><h3 id="order-assistant-title">{bn ? "সহায়তায় অর্ডার তথ্য পূরণ" : "Guided order helper"}</h3><p>{bn ? "এটি শুধু checkout form পূরণে সাহায্য করে—অর্ডার আপনার নিশ্চিত করার আগে জমা হবে না।" : "This helper fills the checkout form; your order is not submitted until you review and confirm it."}</p></div><button type="button" onClick={onClose} aria-label={bn ? "বন্ধ করুন" : "Close assistant"}><X size={17} /></button></header>
    <div className="order-assistant-progress" aria-label={`${step + 1} / 4`}>{labels.map((label, index) => <span key={label} className={index <= step ? "active" : ""}><i>{index < step ? <CheckCircle2 size={13} /> : index + 1}</i>{label}</span>)}</div>
    <div className="order-assistant-body">
      {step === 0 && <div className="order-assistant-grid">{field(bn ? "আপনার নাম *" : "Your name *", "fullName", bn ? "সম্পূর্ণ নাম" : "Full name")}{field(bn ? "মোবাইল নম্বর *" : "Mobile number *", "mobile", "01XXXXXXXXX", "tel")}{field(bn ? "ইমেইল (ঐচ্ছিক)" : "Email (optional)", "email", "", "email")}</div>}
      {step === 1 && <div className="order-assistant-grid">{select(bn ? "বিভাগ *" : "Division *", "division", locations?.divisions.map((item) => item.name) || [])}{select(bn ? "জেলা *" : "District *", "district", division?.districts.map((item) => item.name) || [], !draft.division)}</div>}
      {step === 2 && <div className="order-assistant-grid">{select(bn ? "উপজেলা / থানা *" : "Upazila / Thana *", "upazila", district?.upazilas.map((item) => item.name) || [], !draft.district)}{select(bn ? "পোস্ট অফিস *" : "Post office *", "postOffice", upazila?.postOffices.map((item) => item.name) || [], !draft.upazila)}{field(bn ? "এলাকা / গ্রাম / রাস্তা / বাসা *" : "Area / village / road / house *", "area", bn ? "বাড়ি ও রাস্তার বিবরণ" : "House and street details")}</div>}
      {step === 3 && <div className="order-assistant-review"><b>{draft.fullName}</b><span>{draft.mobile}{draft.email ? ` · ${draft.email}` : ""}</span><span>{[draft.postOffice, draft.upazila, draft.district, draft.division].filter(Boolean).join(", ")}</span><span>{draft.area}</span><small>{bn ? "তথ্যগুলো checkout form-এ বসবে। পণ্য, stock, payment এবং order জমা দেওয়ার আগে সেখানে যাচাই করুন।" : "These details will be copied into checkout. Review the products, live stock, payment and order before submitting there."}</small></div>}
      {error && <p className="order-assistant-error" role="alert">{error}</p>}
      <footer className="order-assistant-actions">{step > 0 && <button type="button" className="button button-secondary" onClick={() => { setError(""); setStep((value) => value - 1); }}><ArrowLeft size={15} />{bn ? "পেছনে" : "Back"}</button>}<button type="button" className="button button-primary" onClick={next}>{step === 3 ? (bn ? "তথ্য checkout-এ বসান" : "Apply details to checkout") : (bn ? "পরবর্তী" : "Continue")} <ArrowRight size={15} /></button></footer>
    </div>
  </section>;
}
