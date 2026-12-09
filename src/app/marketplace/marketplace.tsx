"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { ensureDemoListingsSeeded, readDemoStore, subscribeDemoStore } from "@/lib/demo-store";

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

export function Marketplace() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [search, setSearch] = useState("");
  const [location, setLocation] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minQuantity, setMinQuantity] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  const load = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    const query = new URLSearchParams({
      ...(search.trim() && { search: search.trim() }),
      ...(location.trim() && { location: location.trim() }),
      ...(maxPrice && { maxPrice }),
      ...(minQuantity && { minQuantity }),
    });
    try {
      if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
        ensureDemoListingsSeeded();
        const store = readDemoStore();
        const visible = store.listings.filter((item) => {
          if (item.status !== "active") return false;
          if (search.trim() && !item.crop.toLowerCase().includes(search.trim().toLowerCase())) return false;
          if (location.trim() && !item.location.toLowerCase().includes(location.trim().toLowerCase())) return false;
          if (maxPrice && item.pricePerUnit > Number(maxPrice)) return false;
          if (minQuantity && item.quantity < Number(minQuantity)) return false;
          return true;
        }).map((item) => ({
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
        }));
        setMessage("");
        setListings(visible);
        setLastUpdated(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
        return;
      }
      const response = await fetch(`/api/marketplace?${query.toString()}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) {
        setMessage(body.error ?? "Unable to load marketplace.");
        return;
      }
      setMessage("");
      setListings(Array.isArray(body.listings) ? body.listings : []);
      setLastUpdated(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
    } catch {
      setMessage("Unable to reach the marketplace. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [search, location, maxPrice, minQuantity]);

  useEffect(() => {
    const firstLoad = window.setTimeout(() => void load(true), 0);
    const unsubscribe = process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true"
      ? subscribeDemoStore(() => void load())
      : () => undefined;
    const refresh = process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true"
      ? undefined
      : window.setInterval(() => void load(), 5000);
    return () => {
      window.clearTimeout(firstLoad);
      unsubscribe();
      if (refresh !== undefined) window.clearInterval(refresh);
    };
  }, [load]);

  return (
    <main className="management-page">
      <header className="management-header">
        <div>
          <Link href="/" className="back-link">← Choose workspace</Link>
          <p className="eyebrow">BUYER MARKETPLACE</p>
          <h1>Find produce for your next order</h1>
          <p className="muted">Browse active listings published by FarmLink farmers.</p>
        </div>
        <div className="demo-header-actions"><Link className="secondary-button" href="/recommendations">AI Matching</Link><Link className="secondary-button" href="/listings">Farmer workspace</Link></div>
      </header>

      {process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true" && (
        <div className="marketplace-sample-banner">
          Demo inventory · Sample farms, quantities and prices are illustrative and are not verified live offers.
        </div>
      )}

      <section className="marketplace-filters">
        <input placeholder="Search crop" value={search} onChange={(event) => setSearch(event.target.value)}/>
        <input placeholder="Location" value={location} onChange={(event) => setLocation(event.target.value)}/>
        <input type="number" min="0" placeholder="Max price / unit" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)}/>
        <input type="number" min="0" placeholder="Min quantity" value={minQuantity} onChange={(event) => setMinQuantity(event.target.value)}/>
        <button className="primary-button" onClick={() => void load(true)}>Search</button>
      </section>

      <div className="marketplace-live-row">
        <span><i/> Live inventory sync</span>
        <span>Automatically refreshes every 5 seconds{lastUpdated ? ` · Updated ${lastUpdated}` : ""}</span>
        <button type="button" onClick={() => void load(true)} disabled={loading} aria-label="Refresh marketplace">
          <RefreshCw size={14}/> Refresh
        </button>
      </div>

      {message && <div className="notice error">{message}</div>}
      {loading ? (
        <div className="marketplace-empty">Loading active listings…</div>
      ) : listings.length === 0 ? (
        <div className="marketplace-empty">
          <h2>No active listings found</h2>
          <p>Farmers&apos; active listings will appear here as soon as they are saved.</p>
          <Link className="text-button" href="/listings">Open farmer workspace →</Link>
        </div>
      ) : (
        <section className="marketplace-grid">
          {listings.map((item) => (
            <article className="market-card" key={item.id}>
              {item.image_url ? <Image src={item.image_url} alt={`${item.crop} from farmer`} width={640} height={420} unoptimized className="market-card-photo"/> : <div className="market-card-photo-placeholder"><span>{item.crop.slice(0, 2).toUpperCase()}</span><small>Farmer photo not added</small></div>}
              <div className="market-card-top">
                <span className="crop-chip">{item.crop.slice(0, 2).toUpperCase()}</span>
                <span className="status-badge active">Active</span>
                {item.isSampleData && <span className="status-badge">Demo sample</span>}
              </div>
              <h2>{item.crop}</h2>
              <p>{item.variety || "Variety not specified"} · {item.quality_grade || "Grade pending"}</p>
              {item.description && <p className="market-crop-description">{item.description}</p>}
              {(item.cultivation_method || item.harvest_date || item.packaging || item.shelf_life_days) && <div className="market-crop-facts">{item.cultivation_method && <span>{item.cultivation_method} farming</span>}{item.harvest_date && <span>Harvest: {item.harvest_date}</span>}{item.packaging && <span>{item.packaging}</span>}{item.shelf_life_days && <span>{item.shelf_life_days} day shelf life</span>}{item.available_from && <span>Available from: {item.available_from}</span>}{item.available_until && <span>Available until: {item.available_until}</span>}</div>}
              <div className="market-details">
                <span><b>{item.quantity} {item.unit}</b> available</span>
                <span><b>₹{Number(item.price_per_unit).toLocaleString("en-IN")}</b> / {item.unit}</span>
                <span>{item.location}</span>
              </div>
              <div className="market-card-footer">
                <small>Listed by {item.farmer?.business_name || item.farmer?.full_name || "FarmLink farmer"}</small>
                <Link href={`/marketplace/${item.id}`} className="text-button">View details →</Link>
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
