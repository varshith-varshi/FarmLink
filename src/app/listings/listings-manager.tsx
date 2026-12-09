"use client";

import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AiAssist } from "./ai-assist";
import {
  readDemoStore,
  ensureDemoListingsSeeded,
  subscribeDemoStore,
  saveDemoListing,
  setDemoListingStatus,
  deleteDemoListing,
} from "@/lib/demo-store";

type Listing = {
  id: string;
  crop: string;
  variety: string | null;
  quality_grade: string | null;
  description?: string;
  cultivation_method?: string | null;
  harvest_date?: string | null;
  packaging?: string | null;
  shelf_life_days?: number | null;
  quantity: number;
  unit: string;
  price_per_unit: number;
  location: string;
  image_url: string | null;
  imageDataUrl?: string | null;
  isSampleData?: boolean;
  available_from: string | null;
  available_until: string | null;
  status: "draft" | "active" | "paused" | "sold";
};

type Quotation = {
  id: string;
  quantity: number;
  unit: string;
  unit_price: number;
  status: string;
  notes: string | null;
  created_at: string;
  buyer: { full_name: string };
  listing: { crop: string; variety: string | null; unit: string } | null;
};

type FormState = {
  crop: string;
  variety: string;
  quality_grade: string;
  description: string;
  cultivation_method: string;
  harvest_date: string;
  packaging: string;
  shelf_life_days: string;
  quantity: number;
  unit: string;
  price_per_unit: number;
  location: string;
  available_from: string;
  available_until: string;
  imageDataUrl: string | null;
  status: Listing["status"];
};

const emptyForm: FormState = {
  crop: "",
  variety: "",
  quality_grade: "",
  description: "",
  cultivation_method: "",
  harvest_date: "",
  packaging: "",
  shelf_life_days: "",
  quantity: 0,
  unit: "kg",
  price_per_unit: 0,
  location: "",
  available_from: "",
  available_until: "",
  imageDataUrl: null,
  status: "active",
};

async function optimizeCropPhoto(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPG, PNG or WebP photo.");
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error("Photo must be smaller than 12 MB.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("This photo could not be opened."));
      image.src = objectUrl;
    });
    const scale = Math.min(1, 1280 / image.width, 960 / image.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo processing is not available in this browser.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const optimized = canvas.toDataURL("image/jpeg", 0.78);
    if (optimized.length > 1_350_000) throw new Error("Photo is still too large after optimization. Choose another image.");
    return optimized;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ListingsManager({ farmerName }: { farmerName: string }) {
  const [listings, setListings] = useState<Listing[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load(showLoader = false) {
    if (showLoader) setLoading(true);
    if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
      ensureDemoListingsSeeded();
      const store = readDemoStore();
      setListings(store.listings.map((item) => ({
        id: item.id,
        crop: item.crop,
        variety: item.variety || null,
        quality_grade: item.grade || null,
        description: item.description ?? "",
        cultivation_method: item.cultivationMethod || null,
        harvest_date: item.harvestDate || null,
        packaging: item.packaging || null,
        shelf_life_days: item.shelfLifeDays ?? null,
        quantity: item.quantity,
        unit: item.unit,
        price_per_unit: item.pricePerUnit,
        location: item.location,
        image_url: item.imageDataUrl ?? null,
        imageDataUrl: item.imageDataUrl ?? null,
        isSampleData: item.isSampleData ?? false,
        available_from: item.availableFrom || null,
        available_until: item.availableUntil || null,
        status: item.status,
      })));
      setQuotations(store.quotes.map((item) => ({
        id: item.id,
        quantity: item.quantity,
        unit: item.unit,
        unit_price: item.proposedPrice,
        status: item.status === "declined" ? "rejected" : item.status,
        notes: item.message || null,
        created_at: item.createdAt,
        buyer: { full_name: item.buyerName },
        listing: { crop: item.crop, variety: null, unit: item.unit },
      })));
      setError("");
      setLoading(false);
      return;
    }
    try {
      const [listingResponse, quotationResponse] = await Promise.all([
        fetch("/api/farmer/listings", { cache: "no-store" }),
        fetch("/api/farmer/quotations", { cache: "no-store" }),
      ]);
      const listingBody = await listingResponse.json();
      const quotationBody = await quotationResponse.json();
      if (!listingResponse.ok) {
        setError(listingBody.error ?? "Unable to load listings.");
      } else {
        setListings(Array.isArray(listingBody.listings) ? listingBody.listings : []);
        setError("");
      }
      if (quotationResponse.ok) {
        setQuotations(Array.isArray(quotationBody.quotations) ? quotationBody.quotations : []);
      }
    } catch {
      setError("Unable to reach FarmLink. Check the local app and try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initial = window.setTimeout(() => void load(true), 0);
    const unsubscribe = process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true"
      ? subscribeDemoStore(() => void load())
      : () => undefined;
    const refresh = process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true"
      ? undefined
      : window.setInterval(() => void load(), 5000);
    return () => {
      window.clearTimeout(initial);
      unsubscribe();
      if (refresh !== undefined) window.clearInterval(refresh);
    };
  }, []);

  function startEdit(item: Listing) {
    setEditingId(item.id);
    setForm({
      ...item,
      variety: item.variety ?? "",
      quality_grade: item.quality_grade ?? "",
      description: item.description ?? "",
      cultivation_method: item.cultivation_method ?? "",
      harvest_date: item.harvest_date ?? "",
      packaging: item.packaging ?? "",
      shelf_life_days: item.shelf_life_days == null ? "" : String(item.shelf_life_days),
      available_from: item.available_from ?? "",
      available_until: item.available_until ?? "",
      imageDataUrl: item.image_url ?? item.imageDataUrl ?? null,
    });
    setPhotoChanged(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setEditingId(null);
    setPhotoChanged(false);
    setForm(emptyForm);
  }

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setError("");
    try {
      const imageDataUrl = await optimizeCropPhoto(file);
      setForm((current) => ({ ...current, imageDataUrl }));
      setPhotoChanged(true);
      setMessage("Crop photo added. Buyers will see it with this listing.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to process this photo.");
    }
  }

  function removePhoto() {
    setForm((current) => ({ ...current, imageDataUrl: null }));
    setPhotoChanged(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
        saveDemoListing({
          crop: form.crop,
          variety: form.variety,
          grade: form.quality_grade,
          description: form.description,
          cultivationMethod: form.cultivation_method,
          harvestDate: form.harvest_date,
          packaging: form.packaging,
          shelfLifeDays: form.shelf_life_days ? Number(form.shelf_life_days) : null,
          availableFrom: form.available_from,
          availableUntil: form.available_until,
          location: form.location,
          quantity: Number(form.quantity),
          unit: form.unit,
          pricePerUnit: Number(form.price_per_unit),
          imageDataUrl: form.imageDataUrl,
          status: form.status,
        }, editingId ?? undefined);
        setMessage(editingId
          ? "Listing updated. Photo and details are now visible to buyers."
          : "Listing published. Photo and details are now visible in the buyer marketplace.");
        resetForm();
        await load();
        return;
      }

      const listingPayload = {
        crop: form.crop,
        variety: form.variety,
        quality_grade: form.quality_grade,
        description: form.description,
        cultivation_method: form.cultivation_method,
        harvest_date: form.harvest_date || null,
        packaging: form.packaging,
        shelf_life_days: form.shelf_life_days ? Number(form.shelf_life_days) : null,
        quantity: form.quantity,
        unit: form.unit,
        price_per_unit: form.price_per_unit,
        location: form.location,
        available_from: form.available_from,
        available_until: form.available_until,
        status: form.status,
      };
      const response = await fetch(
        editingId ? `/api/farmer/listings/${editingId}` : "/api/farmer/listings",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(listingPayload),
        },
      );
      const body = await response.json();
      if (!response.ok) {
        setError(body.error ?? "Unable to save listing.");
        return;
      }

      const savedId = editingId ?? String(body.listing?.id ?? "");
      if (!savedId) throw new Error("Listing saved, but its ID was not returned.");
      if (photoChanged) {
        const photoResponse = form.imageDataUrl
          ? await fetch(`/api/farmer/listings/${savedId}/photo`, {
              method: "POST",
              body: (() => {
                const data = form.imageDataUrl!.split(",");
                const mime = data[0].match(/:(.*?);/)?.[1] ?? "image/jpeg";
                const binary = atob(data[1] ?? "");
                const bytes = new Uint8Array(binary.length);
                for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
                const formData = new FormData();
                formData.append("file", new Blob([bytes], { type: mime }), "crop-photo.jpg");
                return formData;
              })(),
            })
          : await fetch(`/api/farmer/listings/${savedId}/photo`, { method: "DELETE" });
        if (!photoResponse.ok) {
          const photoBody = await photoResponse.json().catch(() => ({}));
          setEditingId(savedId);
          setError(photoBody.error ?? "Listing was saved, but the photo could not be uploaded. Try saving again.");
          await load();
          return;
        }
      }

      setMessage(editingId
        ? "Listing updated. Photo and details are visible to buyers."
        : "Listing published. Photo and details are visible in the buyer marketplace.");
      resetForm();
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save listing. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(item: Listing, status: Listing["status"]) {
    if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
      setDemoListingStatus(item.id, status);
      setMessage(status === "active" ? "Listing activated. It is visible to buyers." : `Listing ${status}.`);
      await load();
      return;
    }
    const response = await fetch(`/api/farmer/listings/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...item, status }),
    });
    const body = await response.json();
    if (!response.ok) setError(body.error ?? "Unable to update status.");
    else {
      setMessage(status === "active"
        ? "Listing activated. It is visible to buyers."
        : `Listing ${status}.`);
      await load();
    }
  }

  async function remove(item: Listing) {
    if (!window.confirm(`Delete ${item.crop}? This cannot be undone.`)) return;
    if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
      deleteDemoListing(item.id);
      setMessage("Listing deleted from the buyer marketplace.");
      await load();
      return;
    }
    const response = await fetch(`/api/farmer/listings/${item.id}`, { method: "DELETE" });
    if (!response.ok) {
      const body = await response.json();
      setError(body.error ?? "Unable to delete listing.");
    } else {
      setMessage("Listing deleted from the buyer marketplace.");
      await load();
    }
  }

  return (
    <main className="management-page">
      <header className="management-header">
        <div>
          <Link href="/" className="back-link">← Choose workspace</Link>
          <p className="eyebrow">FARMER WORKSPACE</p>
          <h1>{farmerName}&apos;s produce listings</h1>
          <p className="muted">Create and manage inventory buyers can discover.</p>
        </div>
        <div className="demo-header-actions"><Link className="secondary-button" href="/price-advisor">AI Price Advisor</Link><Link className="secondary-button" href="/marketplace">Open buyer marketplace</Link></div>
      </header>

      {message && <div className="notice success">{message}</div>}
      {error && <div className="notice error">{error}</div>}

      <section className="management-grid">
        <form className="management-card listing-form" onSubmit={save}>
          <div className="card-heading">
            <div>
              <h2>{editingId ? "Edit listing" : "Create a listing"}</h2>
              <p>New listings start Active and appear in the buyer marketplace automatically.</p>
            </div>
            {editingId && <button type="button" className="plain-button" onClick={resetForm}>Cancel</button>}
          </div>

          <AiAssist
            onCrop={(crop) => setForm((current) => ({ ...current, crop }))}
            onListing={(fields) => setForm((current) => ({
              ...current,
              crop: fields.crop || current.crop,
              variety: fields.variety || current.variety,
              quality_grade: fields.quality_grade || current.quality_grade,
              quantity: fields.quantity ?? current.quantity,
              unit: fields.unit || current.unit,
              price_per_unit: fields.price_per_unit ?? current.price_per_unit,
              location: fields.location || current.location,
            }))}
          />

          <div className="form-grid">
            <Field label="Crop name" value={form.crop} onChange={(value) => setForm({ ...form, crop: value })} required/>
            <Field label="Variety" value={form.variety} onChange={(value) => setForm({ ...form, variety: value })}/>
            <Field label="Quality grade" value={form.quality_grade} onChange={(value) => setForm({ ...form, quality_grade: value })}/>
            <Field label="Location" value={form.location} onChange={(value) => setForm({ ...form, location: value })} required/>
            <Field label="Quantity" type="number" value={String(form.quantity || "")} onChange={(value) => setForm({ ...form, quantity: Number(value) })} required/>
            <Field label="Unit" value={form.unit} onChange={(value) => setForm({ ...form, unit: value })} required/>
            <Field label="Price per unit" type="number" value={String(form.price_per_unit || "")} onChange={(value) => setForm({ ...form, price_per_unit: Number(value) })} required/>
            <label className="form-field">
              <span>Status</span>
              <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as Listing["status"] })}>
                <option value="active">Active — visible to buyers</option>
                <option value="draft">Draft — not visible to buyers</option>
                <option value="paused">Paused — temporarily hidden</option>
                <option value="sold">Sold — no longer available</option>
              </select>
            </label>
            <Field label="Available from" type="date" value={form.available_from} onChange={(value) => setForm({ ...form, available_from: value })}/>
            <Field label="Available until" type="date" value={form.available_until} onChange={(value) => setForm({ ...form, available_until: value })}/>
            <div className="listing-photo-control">
              <label className="form-field">
                <span>Crop photo (optional)</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoChange}/>
                <small>Upload a real photo of your produce · JPG, PNG or WebP · max 12 MB</small>
              </label>
              {form.imageDataUrl && (
                <div className="listing-photo-preview">
                  <Image src={form.imageDataUrl} alt="Crop listing preview" width={480} height={320} unoptimized/>
                  <div>
                    <span>Photo preview</span>
                    <button type="button" className="plain-button" onClick={removePhoto}>Remove photo</button>
                  </div>
                </div>
              )}
            </div>
            <div className="crop-details-editor">
              <div className="crop-details-editor-heading"><strong>Additional crop details</strong><small>These details will appear to buyers on your listing.</small></div>
              <label className="form-field crop-description-field"><span>Crop description</span><textarea rows={3} maxLength={1000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Describe freshness, size, appearance, harvest or other important details…"/><small>{form.description.length}/1000 characters</small></label>
              <label className="form-field"><span>Cultivation method</span><select value={form.cultivation_method} onChange={(event) => setForm({ ...form, cultivation_method: event.target.value })}><option value="">Not specified</option><option value="conventional">Conventional</option><option value="natural">Natural farming</option><option value="organic">Organic (farmer-declared)</option><option value="integrated">Integrated farming</option><option value="other">Other</option></select></label>
              <Field label="Harvest date" type="date" value={form.harvest_date} onChange={(value) => setForm({ ...form, harvest_date: value })}/>
              <Field label="Packaging" value={form.packaging} onChange={(value) => setForm({ ...form, packaging: value })}/>
              <label className="form-field"><span>Expected shelf life (days)</span><input type="number" min="1" max="365" step="1" value={form.shelf_life_days} onChange={(event) => setForm({ ...form, shelf_life_days: event.target.value })}/></label>
            </div>
          </div>
          <button className="primary-button" disabled={saving}>
            {saving ? "Saving…" : editingId ? "Save changes" : "Publish listing"}
          </button>
        </form>

        <section className="management-card">
          <div className="card-heading">
            <div><h2>My listings</h2><p>{listings.length} total listings</p></div>
          </div>
          {loading ? (
            <div className="empty-management">Loading listings…</div>
          ) : listings.length === 0 ? (
            <div className="empty-management">No listings yet. Create your first active listing and it will appear in the buyer marketplace.</div>
          ) : (
            <div className="listing-management-list">
              {listings.map((item) => (
                <article className="management-listing" key={item.id}>
                  <div>
                    <div className="listing-title">
                      <strong>{item.crop}</strong>
                      <span className={`status-badge ${item.status}`}>{item.status}</span>
                      {item.isSampleData && <span className="status-badge">Demo sample</span>}
                    </div>
                    <p>{item.variety || "No variety specified"} · {item.quality_grade || "Grade pending"}</p>
                    <small>{item.quantity} {item.unit} · ₹{Number(item.price_per_unit).toLocaleString("en-IN")} / {item.unit} · {item.location}</small>
                    {item.description && <small className="crop-detail-summary">{item.description}</small>}
                    {(item.cultivation_method || item.harvest_date || item.packaging || item.shelf_life_days || item.available_from || item.available_until) && <small className="crop-detail-summary">{[item.cultivation_method, item.harvest_date ? "Harvest date " + item.harvest_date : "", item.packaging, item.shelf_life_days ? String(item.shelf_life_days) + " day shelf life" : "", item.available_from ? "Available from " + item.available_from : "", item.available_until ? "Available until " + item.available_until : ""].filter(Boolean).join(" · ")}</small>}
                  </div>
                  <div className="listing-actions">
                    <button onClick={() => startEdit(item)}>Edit</button>
                    {item.status === "active"
                      ? <button onClick={() => changeStatus(item, "paused")}>Pause</button>
                      : item.status !== "sold" && <button onClick={() => changeStatus(item, "active")}>Activate</button>}
                    {item.status !== "sold" && <button onClick={() => changeStatus(item, "sold")}>Mark sold</button>}
                    <button className="danger-text" onClick={() => remove(item)}>Delete</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </section>

      <section className="management-card demo-enquiries">
        <div className="card-heading">
          <div><h2>Buyer enquiries</h2><p>{quotations.length} quotation requests received</p></div>
        </div>
        {quotations.length === 0 ? (
          <div className="empty-management">Buyer quotation requests will appear here when someone contacts you from the marketplace.</div>
        ) : (
          <div className="listing-management-list">
            {quotations.map((quotation) => (
              <article className="management-listing" key={quotation.id}>
                <div>
                  <div className="listing-title">
                    <strong>{quotation.listing?.crop ?? "Produce enquiry"}</strong>
                    <span className="status-badge active">{quotation.status}</span>
                  </div>
                  <p>From {quotation.buyer.full_name} · {quotation.quantity} {quotation.unit} at ₹{Number(quotation.unit_price).toLocaleString("en-IN")} / {quotation.unit}</p>
                  {quotation.notes && <small>{quotation.notes}</small>}
                  <small>{new Date(quotation.created_at).toLocaleString("en-IN")}</small>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="form-field">
      <span>{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        min={type === "number" ? "0" : undefined}
      />
    </label>
  );
}
