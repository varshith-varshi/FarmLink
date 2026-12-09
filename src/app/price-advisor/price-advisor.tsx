"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { readDemoStore } from "@/lib/demo-store";
import { ArrowLeft, ChartNoAxesCombined, CircleAlert, Clock3, MapPin, RefreshCw, Sparkles, TrendingDown, TrendingUp } from "lucide-react";

type PriceStatistics = {
  average: number;
  median: number;
  min: number;
  max: number;
  count: number;
  p25: number;
  p75: number;
  distribution: Array<{ label: string; min: number; max: number; count: number }>;
};

type ExternalMandiAnalysis = {
  available: boolean;
  sufficient: boolean;
  count: number;
  minimumComparableReports: number;
  scope: "district" | "state" | null;
  scopeLabel: string | null;
  latestReportDate: string | null;
  retrievedAt: string | null;
  sourceUpdatedAt?: string | null;
  latestAgeDays?: number | null;
  fresh?: boolean;
  sourceName: string;
  sourceUrl: string;
  mirrorName?: string;
  mirrorUrl?: string;
  licence: string;
  attribution: string;
  sourceNote: string;
  matchedFilters?: { crop: boolean; variety: boolean; grade: boolean };
  varietyGradeNote: string | null;
  statistics: {
    average: number;
    median: number;
    min: number;
    max: number;
    modalMin: number;
    modalMax: number;
    count: number;
    distribution: Array<{ label: string; min: number; max: number; count: number }>;
  } | null;
  classification: "Below Market" | "Competitive" | "Above Market" | null;
  priceDifferencePct: number | null;
  recommendations: {
    competitive: number;
    premium: number;
    quickSale: number;
    premiumUpliftPct: number;
    quickSaleDiscountPct: number;
  } | null;
  markets: Array<{
    date: string;
    market: string;
    district: string;
    variety: string | null;
    grade: string | null;
    minPricePerKg: number;
    maxPricePerKg: number;
    modalPricePerKg: number;
  }>;
  history: {
    sufficient: boolean;
    days: number;
    recordCount: number;
    movementPct: number | null;
    points: Array<{ period: string; average: number; median: number; reports: number }>;
  };
  explanation: string;
  serviceError?: boolean;
};

type Analysis = {
  input: {
    crop: string;
    variety?: string;
    grade: string;
    district: string;
    state: string;
    quantityKg: number;
    proposedPricePerKg: number;
  };
  sufficient: boolean;
  minimumComparableListings: number;
  count: number;
  scope: "district" | "state" | null;
  scopeLabel: string | null;
  matchDescription: string | null;
  matchedFilters?: { crop: boolean; variety: boolean; grade: boolean };
  statistics: PriceStatistics | null;
  recommendations: {
    competitive: number;
    premium: number;
    quickSale: number;
    premiumUpliftPct: number;
    quickSaleDiscountPct: number;
  } | null;
  classification: "Below Market" | "Competitive" | "Above Market" | null;
  priceDifferencePct: number | null;
  supply: { level: "low" | "moderate" | "high"; comparableListings: number; totalAvailableKg: number; farmerLotSharePct: number | null } | null;
  history: {
    sufficient: boolean;
    days: number;
    recordCount: number;
    movementPct: number | null;
    points: Array<{ period: string; average: number; median: number; listings: number }>;
  };
  explanation: string;
  benchmarkNote: string;
  analyzedAt: string;
  recordsScanned: number;
  cappedAtScanLimit: boolean;
  externalMandi: ExternalMandiAnalysis | null;
};

const formatPrice = (value: number | null | undefined) =>
  value == null ? "—" : `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function TrendChart({ points }: { points: NonNullable<Analysis["history"]>["points"] }) {
  const values = points.flatMap((point) => [point.average, point.median]);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = Math.max(1, high - low);
  const coords = (key: "average" | "median") => points.map((point, index) => {
    const x = points.length === 1 ? 50 : 24 + (index / (points.length - 1)) * 452;
    const y = 130 - ((point[key] - low) / span) * 92;
    return `${x},${y}`;
  }).join(" ");
  return (
    <div className="price-trend-chart">
      <div className="price-trend-legend"><span><i className="avg-dot"/> Average listing price</span><span><i className="median-dot"/> Median listing price</span></div>
      <svg viewBox="0 0 500 160" role="img" aria-label="Average and median listing prices over the last 30 days">
        {[35, 80, 125].map((y) => <line key={y} x1="24" y1={y} x2="476" y2={y} className="price-chart-gridline"/>)}
        <polyline points={coords("average")} className="price-line-average"/>
        <polyline points={coords("median")} className="price-line-median"/>
        {points.map((point, index) => {
          const x = points.length === 1 ? 50 : 24 + (index / (points.length - 1)) * 452;
          const yAverage = 130 - ((point.average - low) / span) * 92;
          const yMedian = 130 - ((point.median - low) / span) * 92;
          return <g key={point.period}><circle cx={x} cy={yAverage} r="3.5" className="price-dot-average"/><circle cx={x} cy={yMedian} r="3.5" className="price-dot-median"/></g>;
        })}
      </svg>
      <div className="price-trend-dates"><span>{new Date(`${points[0].period}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span><span>{new Date(`${points[points.length - 1].period}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span></div>
      <div className="price-trend-points">{points.map((point) => <div key={point.period}><strong>{new Date(`${point.period}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</strong><span>Avg {formatPrice(point.average)}</span><span>Median {formatPrice(point.median)}</span><small>{point.listings} listings</small></div>)}</div>
    </div>
  );
}

export function PriceAdvisor({ initialDistrict, initialState }: { initialDistrict: string; initialState: string }) {
  const [crop, setCrop] = useState("");
  const [variety, setVariety] = useState("");
  const [grade, setGrade] = useState("A");
  const [district, setDistrict] = useState(initialDistrict);
  const [state, setState] = useState(initialState || "Karnataka");
  const [quantityKg, setQuantityKg] = useState("");
  const [proposedPrice, setProposedPrice] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setAnalysis(null);
    try {
      const response = await fetch("/api/price-advisor/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({
          crop,
          variety,
          grade,
          district,
          state,
          quantityKg: Number(quantityKg),
          proposedPricePerKg: Number(proposedPrice),
          demoListings: readDemoStore().listings
            .filter((item) => item.status === "active")
            .map((item) => ({
              id: item.id,
              crop: item.crop,
              variety: item.variety,
              grade: item.grade,
              location: item.location,
              quantity: item.quantity,
              unit: item.unit,
              pricePerUnit: item.pricePerUnit,
              status: item.status,
              createdAt: item.createdAt,
            })),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to analyse your price.");
      setAnalysis(body as Analysis);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to analyse your price.");
    } finally {
      setLoading(false);
    }
  }



  return (
    <main className="management-page price-advisor-page">
      <header className="management-header">
        <div>
          <Link href="/" className="back-link"><ArrowLeft size={14}/> Dashboard</Link>
          <p className="eyebrow">FARMLINK MARKET INTELLIGENCE</p>
          <h1>AI Price Advisor</h1>
          <p className="muted">Compare your asking price with real, active FarmLink produce listings.</p>
        </div>
        <Link className="secondary-button" href="/listings">Manage listings</Link>
      </header>

      <section className="price-advisor-intro">
        <div className="price-advisor-intro-icon"><ChartNoAxesCombined size={22}/></div>
        <div><strong>Marketplace-based price guidance</strong><p>FarmLink listings are the first benchmark. When there are too few comparable listings, the advisor checks official AGMARKNET wholesale mandi data as a separate reference.</p></div>
      </section>

      <form className="management-card price-advisor-form" onSubmit={(event) => void analyze(event)}>
        <div className="card-heading"><div><h2>Tell us about your produce</h2><p>Enter the details you want to price.</p></div><span className="price-unit-tag">All prices per kg</span></div>
        <div className="price-advisor-fields">
          <label className="form-field"><span>Crop name *</span><input required maxLength={80} value={crop} onChange={(event) => setCrop(event.target.value)} placeholder="e.g. Tomato"/></label>
          <label className="form-field"><span>Variety <small>(optional)</small></span><input maxLength={80} value={variety} onChange={(event) => setVariety(event.target.value)} placeholder="e.g. Hybrid, Roma"/></label>
          <label className="form-field"><span>Quality grade *</span><input required list="price-grade-options" maxLength={40} value={grade} onChange={(event) => setGrade(event.target.value)} placeholder="e.g. A, Premium, Standard"/><datalist id="price-grade-options"><option value="A"/><option value="B"/><option value="C"/><option value="Premium"/><option value="Standard"/></datalist></label>
          <label className="form-field"><span>District *</span><input required maxLength={80} value={district} onChange={(event) => setDistrict(event.target.value)} placeholder="e.g. Kolar"/></label>
          <label className="form-field"><span>State *</span><input required maxLength={80} value={state} onChange={(event) => setState(event.target.value)} placeholder="e.g. Karnataka"/></label>
          <label className="form-field"><span>Quantity available (kg) *</span><input required type="number" min="0.01" step="0.01" value={quantityKg} onChange={(event) => setQuantityKg(event.target.value)} placeholder="e.g. 500"/></label>
          <label className="form-field price-proposed-field"><span>Your proposed price (₹ / kg) *</span><input required type="number" min="0.01" step="0.01" value={proposedPrice} onChange={(event) => setProposedPrice(event.target.value)} placeholder="e.g. 30"/></label>
        </div>
        <div className="price-advisor-form-footer"><p><CircleAlert size={14}/> Your price is compared with active marketplace asking prices, not completed transactions.</p><button className="primary-button" type="submit" disabled={loading}>{loading ? <><RefreshCw size={15} className="price-spin"/> Analysing listings…</> : <><ChartNoAxesCombined size={16}/> Analyse My Price</>}</button></div>
      </form>

      {error && <div className="notice error price-advisor-error">{error}</div>}
      {loading && <div className="management-card price-advisor-loading"><RefreshCw size={19} className="price-spin"/><div><strong>Analysing marketplace listings</strong><p>Checking FarmLink listings and fetching external AGMARKNET market reports…</p></div></div>}

      {analysis && (
        <section className="price-advisor-results" aria-live="polite">


          {analysis.externalMandi && <ExternalMandiPanel data={analysis.externalMandi}/>}

          <p className="price-advisor-disclaimer">{analysis.benchmarkNote} Suggestions are indicative decision support, not guaranteed market prices. Check freshness, grade, packaging, transport and your own costs before setting a final selling price. Analysis time: {new Date(analysis.analyzedAt).toLocaleString("en-IN")}.</p>
        </section>
      )}
    </main>
  );
}

function Suggestion({ label, value, note, tone }: { label: string; value: number; note: string; tone: string }) {
  return <article className={`price-suggestion ${tone}`}><span>{label}</span><strong>{formatPrice(value)}<small> / kg</small></strong><p>{note}</p></article>;
}

function ExternalMandiPanel({ data }: { data: ExternalMandiAnalysis }) {
  const stats = data.statistics;
  return (
    <section className="management-card external-mandi-card">
      <div className="external-mandi-heading">
        <div>
          <p className="eyebrow">EXTERNAL WHOLESALE MARKET DATA</p>
          <h2>AGMARKNET mandi prices</h2>
          <p>Government-reported AGMARKNET wholesale prices, retrieved through a clearly identified daily mirror and kept separate from FarmLink asking prices.</p>
        </div>
        <span className={data.sufficient ? "price-data-badge sufficient" : "price-data-badge insufficient"}>
          {data.sufficient ? "Current external benchmark" : data.fresh === false ? "Historical data only" : data.available ? "Small external sample" : "External data unavailable"}
        </span>
      </div>

      {!stats ? (
        <div className="price-history-empty">
          <strong>No external mandi price summary available</strong>
          <p>{data.explanation}</p>
        </div>
      ) : <>
        <div className="external-mandi-meta">
          <span><MapPin size={13}/> {data.scopeLabel}</span>
          <span><Clock3 size={13}/> Report date: {data.latestReportDate ? new Date(`${data.latestReportDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Not reported"}</span>
          <span>{data.count} mandi market reports</span>
          {data.latestAgeDays !== null && data.latestAgeDays !== undefined && <span>{data.latestAgeDays === 0 ? "Reported today" : data.latestAgeDays === 1 ? "Reported yesterday" : `Reported ${data.latestAgeDays} days ago`}</span>}
        </div>
        {!data.fresh && <div className="external-mandi-note"><CircleAlert size={13}/>This dataset snapshot is older than seven days. It is displayed as historical context only; FarmLink will not use it to classify or recommend a current selling price.</div>}
        {data.sufficient && data.recommendations && <div className="external-mandi-recommendations">
          <div className={data.classification === "Competitive" ? "price-classification competitive" : data.classification === "Below Market" ? "price-classification below" : "price-classification above"}>
            {data.classification === "Below Market" ? <TrendingDown size={20}/> : data.classification === "Above Market" ? <TrendingUp size={20}/> : <Sparkles size={20}/>}
            <div><strong>{data.classification} against mandi modal median</strong><p>Your proposed price is {Math.abs(data.priceDifferencePct ?? 0).toFixed(1)}% {((data.priceDifferencePct ?? 0) > 0) ? "above" : ((data.priceDifferencePct ?? 0) < 0) ? "below" : "at"} the external median.</p></div>
            <span>{(data.priceDifferencePct ?? 0) > 0 ? "+" : ""}{data.priceDifferencePct?.toFixed(1)}%</span>
          </div>
          <div className="price-suggestion-grid">
            <Suggestion label="Mandi-aligned price" value={data.recommendations.competitive} note="Median modal price" tone="competitive"/>
            <Suggestion label="Premium vs mandi" value={data.recommendations.premium} note="10% above external median" tone="premium"/>
            <Suggestion label="Quick-sale vs mandi" value={data.recommendations.quickSale} note="5% below external median" tone="quick"/>
          </div>
        </div>}
        {!data.sufficient && <div className="price-warning"><CircleAlert size={17}/><div><strong>{data.fresh === false ? "Mandi data is too old for a current-price recommendation" : "Not enough mandi reports for a recommendation"}</strong><p>{data.fresh === false ? `The latest report is ${data.latestReportDate ?? "undated"}; current-price recommendations are withheld.` : `${data.count} market report(s) found; at least ${data.minimumComparableReports} are required. Individual reports are displayed, but no external benchmark classification is issued.`}</p></div></div>}

        <div className="external-mandi-table-wrap">
          <div className="price-subheading"><strong>Actual mandi reports</strong><span>Original market rows · {data.latestReportDate}</span></div>
          <table className="external-mandi-table">
            <thead><tr><th>Market / District</th><th>Variety / Grade</th><th>Min ₹/kg</th><th>Modal ₹/kg</th><th>Max ₹/kg</th></tr></thead>
            <tbody>{data.markets.map((market) => <tr key={`${market.date}-${market.market}`}>
              <td><strong>{market.market}</strong><small>{market.district} · {market.date}</small></td>
              <td>{market.variety || "—"}<small>{market.grade || "Grade not reported"}</small></td>
              <td>{formatPrice(market.minPricePerKg)}</td>
              <td className="external-modal-price">{formatPrice(market.modalPricePerKg)}</td>
              <td>{formatPrice(market.maxPricePerKg)}</td>
            </tr>)}</tbody>
          </table>
        </div>

        {data.varietyGradeNote && <p className="external-mandi-note"><CircleAlert size={13}/>{data.varietyGradeNote}</p>}

        <div className="external-mandi-explanation"><Sparkles size={16}/><p>{data.explanation}</p></div>

        <div className="external-mandi-footer">
          <span>Checked: {data.retrievedAt ? new Date(data.retrievedAt).toLocaleString("en-IN") : "time not supplied"}</span>
          {data.sourceUpdatedAt && <span>Dataset updated: {new Date(data.sourceUpdatedAt).toLocaleString("en-IN")}</span>}
          <a href={data.sourceUrl} target="_blank" rel="noreferrer">Dataset: AGMARKNET / data.gov.in ↗</a>
          <a href={data.mirrorUrl ?? "https://api.dharun.dev/v1/mandi"} target="_blank" rel="noreferrer">Feed access: {data.mirrorName ?? "daily cached mirror"} ↗</a>
          <span>{data.licence}</span>
        </div>

        <div className="external-mandi-history">
          <div className="price-subheading"><strong>External mandi trend · last 30 days</strong><span>Sampled historical AGMARKNET dates</span></div>
          {data.history.sufficient ? <>
            {data.history.movementPct !== null && <p className="price-history-movement">External average modal-price movement: <strong className={data.history.movementPct > 0 ? "up" : data.history.movementPct < 0 ? "down" : ""}>{data.history.movementPct > 0 ? "+" : ""}{data.history.movementPct.toFixed(1)}%</strong> across {data.history.points.length} reporting dates.</p>}
            <TrendChart points={data.history.points.map((point) => ({ period: point.period, average: point.average, median: point.median, listings: point.reports }))}/>
          </> : <div className="price-history-empty">The source did not return enough actual reports across multiple dates for a reliable 30-day trend.</div>}
        </div>
      </>}
      <small className="external-mandi-disclaimer">{data.attribution} {data.sourceNote} These are reported wholesale mandi prices, not assured farmgate prices. The live feed is a third-party mirror of the Government of India AGMARKNET/data.gov.in dataset; source availability and reporting dates may vary by market.</small>
    </section>
  );
}
