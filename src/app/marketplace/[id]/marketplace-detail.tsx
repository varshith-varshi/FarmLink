"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { createDemoQuote, ensureDemoListingsSeeded, readDemoStore, subscribeDemoStore } from "@/lib/demo-store";

type DetailListing = {
  id: string;
  crop: string;
  variety: string | null;
  quality_grade: string | null;
  description?: string;
  cultivation_method?: string | null;
  harvest_date?: string | null;
  packaging?: string | null;
  shelf_life_days?: number | null;
  available_from?: string | null;
  available_until?: string | null;
  quantity: number;
  unit: string;
  price_per_unit: number;
  location: string;
  image_url: string | null;
  isSampleData?: boolean;
  farmer: { full_name: string; business_name: string | null } | null;
};

export function MarketplaceDetail({ id }: { id: string }) {
  const [listing, setListing] = useState<DetailListing | null>(null);
  const [buyerName, setBuyerName] = useState("Demo Buyer");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
      ensureDemoListingsSeeded();
      const refresh = () => {
        const item = readDemoStore().listings.find((entry) => entry.id === id && entry.status === "active");
        if (!item) {
          setListing(null);
          setError("This listing is no longer active.");
          return;
        }
        setListing({
          id: item.id,
          crop: item.crop,
          variety: item.variety || null,
          quality_grade: item.grade || null,
          description: item.description ?? "",
          cultivation_method: item.cultivationMethod || null,
          harvest_date: item.harvestDate || null,
          packaging: item.packaging || null,
          shelf_life_days: item.shelfLifeDays ?? null,
          available_from: item.availableFrom || null,
          available_until: item.availableUntil || null,
          quantity: item.quantity,
          unit: item.unit,
          price_per_unit: item.pricePerUnit,
          location: item.location,
          image_url: item.imageDataUrl ?? null,
          isSampleData: item.isSampleData ?? false,
          farmer: { full_name: item.farmerFullName ?? "Demo Farmer", business_name: item.farmerBusinessName ?? "FarmLink Demo Farm" },
        });
        setQuantity(String(item.quantity));
        setPrice(String(item.pricePerUnit));
        setError("");
      };
      refresh();
      const unsubscribe = subscribeDemoStore(refresh);
      return () => { active = false; unsubscribe(); };
    }
    fetch(`/api/marketplace/${id}`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!active) return;
        if (!response.ok) setError(body.error ?? "Unable to load this listing.");
        else {
          setListing(body.listing);
          setQuantity(String(body.listing.quantity));
          setPrice(String(body.listing.price_per_unit));
        }
      })
      .catch(() => { if (active) setError("Unable to reach the marketplace. Please try again."); });
    return () => { active = false; };
  }, [id]);

  async function quote(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSending(true);
    try {
      if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
        createDemoQuote({
          listingId: id,
          crop: listing?.crop ?? "Produce",
          farmerName: listing?.farmer?.business_name || "FarmLink Demo Farm",
          buyerName,
          quantity: Number(quantity),
          unit: listing?.unit ?? "kg",
          proposedPrice: Number(price),
          message: notes,
        });
        setMessage("Quotation request sent. The farmer will see it in the Farmer workspace.");
        setNotes("");
        setSending(false);
        return;
      }
      const response = await fetch(`/api/marketplace/${id}/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buyer_name: buyerName,
          quantity: Number(quantity),
          unit_price: Number(price),
          notes,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to send request.");
      setMessage("Quotation request sent. The farmer will see it in the Farmer workspace.");
      setNotes("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to send request.");
    } finally {
      setSending(false);
    }
  }

  if (error && !listing) {
    return <main className="marketplace-empty"><div className="notice error">{error}</div><Link href="/marketplace" className="text-button">Back to marketplace</Link></main>;
  }
  if (!listing) return <main className="marketplace-empty">Loading listing…</main>;

  return (
    <main className="management-page">
      <header className="management-header">
        <div>
          <Link href="/marketplace" className="back-link">← Marketplace</Link>
          <p className="eyebrow">ACTIVE PRODUCE LISTING</p>
          <h1>{listing.crop}</h1>
          <p className="muted">{listing.variety || "Variety not specified"} · {listing.quality_grade || "Grade pending"}</p>
          {listing.isSampleData && <span className="status-badge">Demo sample · illustrative inventory</span>}
        </div>
        <Link className="secondary-button" href="/listings">Farmer workspace</Link>
      </header>
      <section className="detail-layout">
        <article className="management-card detail-card">
          {listing.image_url ? <Image src={listing.image_url} alt={`${listing.crop} produce photo`} width={900} height={600} unoptimized className="detail-listing-photo"/> : <div className="detail-photo-placeholder"><span>{listing.crop.slice(0, 2).toUpperCase()}</span><small>No farmer photo available</small></div>}
          <span className="crop-chip">{listing.crop.slice(0, 2).toUpperCase()}</span>
          <h2>Produce details</h2>
          <div className="detail-stats">
            <div><small>AVAILABLE</small><b>{listing.quantity} {listing.unit}</b></div>
            <div><small>PRICE / UNIT</small><b>₹{Number(listing.price_per_unit).toLocaleString("en-IN")}</b></div>
            <div><small>LOCATION</small><b>{listing.location}</b></div>
          </div>
          <div className="buyer-crop-details">
            <h3>Crop information</h3>
            {listing.description && <p className="buyer-crop-description">{listing.description}</p>}
            <dl>
              <div><dt>Cultivation method</dt><dd>{listing.cultivation_method ? listing.cultivation_method.charAt(0).toUpperCase() + listing.cultivation_method.slice(1) : "Not specified"}</dd></div>
              <div><dt>Harvest date</dt><dd>{listing.harvest_date || "Not specified"}</dd></div>
              <div><dt>Packaging</dt><dd>{listing.packaging || "Not specified"}</dd></div>
              <div><dt>Expected shelf life</dt><dd>{listing.shelf_life_days ? listing.shelf_life_days + " days (farmer estimate)" : "Not specified"}</dd></div>
              <div><dt>Available from</dt><dd>{listing.available_from || "Not specified"}</dd></div>
              <div><dt>Available until</dt><dd>{listing.available_until || "Not specified"}</dd></div>
            </dl>
            {listing.cultivation_method === "organic" && <small className="buyer-crop-disclaimer">Organic is a farmer-declared cultivation method. Verify any certification directly with the farmer.</small>}
          </div>
          <p>Listed by <strong>{listing.farmer?.business_name || listing.farmer?.full_name || "FarmLink farmer"}</strong>.</p>
        </article>

        <form className="management-card listing-form" onSubmit={quote}>
          <h2>Request a quotation</h2>
          <p className="muted">Send the farmer your required quantity and proposed price.</p>
          {message && <div className="notice success">{message}</div>}
          {error && <div className="notice error">{error}</div>}
          <label className="form-field"><span>Buyer / business name</span><input value={buyerName} onChange={(event) => setBuyerName(event.target.value)} maxLength={80} required/></label>
          <label className="form-field"><span>Quantity ({listing.unit})</span><input type="number" min="0.01" max={listing.quantity} step="0.01" value={quantity} onChange={(event) => setQuantity(event.target.value)} required/></label>
          <label className="form-field"><span>Your proposed price per {listing.unit} (₹)</span><input type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required/></label>
          <label className="form-field"><span>Message</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} maxLength={1000} placeholder="Add delivery timing or quality requirements"/></label>
          <button className="primary-button" disabled={sending}>{sending ? "Sending…" : "Send quotation request"}</button>
        </form>
      </section>
    </main>
  );
}
