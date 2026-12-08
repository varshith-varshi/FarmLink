"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChartNoAxesCombined, CircleAlert, Clock3, MapPin, Package, RefreshCw, Sparkles, TrendingDown, TrendingUp } from "lucide-react";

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
  latestAgeDays?: number | null;
  fresh?: boolean;
  notConfigured?: boolean;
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

  const chartRows = useMemo(() => {
    if (!analysis?.statistics) return [];
    return [
      { label: "Lowest listing", value: analysis.statistics.min, tone: "min" },
      { label: "Marketplace median", value: analysis.statistics.median, tone: "median" },
      { label: "Marketplace average", value: analysis.statistics.average, tone: "average" },
      { label: "Highest listing", value: analysis.statistics.max, tone: "max" },
      { label: "Your proposed price", value: analysis.input.proposedPricePerKg, tone: "proposed" },
    ];
  }, [analysis]);
  const chartMax = Math.max(1, ...chartRows.map((row) => row.value));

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
          <div className="price-results-heading"><div><p className="eyebrow">ANALYSIS RESULT</p><h2>{analysis.input.crop} price overview</h2><p>Compared in {analysis.scopeLabel ?? `${analysis.input.district}, ${analysis.input.state}`} · {analysis.count} comparable listing{analysis.count === 1 ? "" : "s"}</p></div><span className={analysis.sufficient ? "price-data-badge sufficient" : "price-data-badge insufficient"}>{analysis.sufficient ? "Marketplace data available" : "Insufficient marketplace data"}</span></div>

          <div className="price-overview-grid">
            <PriceStat label="Your proposed price" value={formatPrice(analysis.input.proposedPricePerKg)} note="Per kg" tone="proposed"/>
            <PriceStat label="FarmLink median" value={formatPrice(analysis.statistics?.median)} note={analysis.statistics ? `${analysis.count} active listings` : "No FarmLink listings"} tone="median"/>
            <PriceStat label="FarmLink average" value={formatPrice(analysis.statistics?.average)} note={analysis.statistics ? "Active listing prices" : "Not available"} tone="average"/>
            <PriceStat label="FarmLink competitive" value={formatPrice(analysis.recommendations?.competitive)} note={analysis.recommendations ? "80% median · 20% average" : "Needs more data"} tone="suggested"/>
          </div>

          {analysis.externalMandi && <ExternalMandiPanel data={analysis.externalMandi} proposedPrice={analysis.input.proposedPricePerKg}/>}

          {!analysis.statistics && (
            <div className="management-card price-insufficient-panel">
              <div className="price-empty-icon"><Package size={22}/></div>
              <div><h3>There aren&apos;t comparable active listings yet</h3><p>We searched for {analysis.input.crop} with available stock in {analysis.input.state}. No usable marketplace prices were found, so FarmLink will not guess a price.</p><p>Once at least {analysis.minimumComparableListings} comparable active listings exist, the advisor can calculate a reliable indicative benchmark.</p></div>
            </div>
          )}

          {analysis.statistics && <>
            {!analysis.sufficient && <div className="price-warning"><CircleAlert size={17}/><div><strong>Small sample — recommendations withheld</strong><p>Only {analysis.count} comparable listing{analysis.count === 1 ? "" : "s"} matched. At least {analysis.minimumComparableListings} are required before FarmLink classifies your price or suggests a benchmark.</p></div></div>}
            {analysis.sufficient && <div className={analysis.classification === "Competitive" ? "price-classification competitive" : analysis.classification === "Below Market" ? "price-classification below" : "price-classification above"}>
              {analysis.classification === "Below Market" ? <TrendingDown size={20}/> : analysis.classification === "Above Market" ? <TrendingUp size={20}/> : <Sparkles size={20}/>}
              <div><strong>{analysis.classification}</strong><p>Your proposed price is {Math.abs(analysis.priceDifferencePct ?? 0).toFixed(1)}% {((analysis.priceDifferencePct ?? 0) > 0) ? "above" : ((analysis.priceDifferencePct ?? 0) < 0) ? "below" : "at"} the marketplace median.</p></div>
              <span>{(analysis.priceDifferencePct ?? 0) > 0 ? "+" : ""}{analysis.priceDifferencePct?.toFixed(1)}%</span>
            </div>}

            <div className="management-card price-comparison-card">
              <div className="card-heading"><div><h2>Price comparison</h2><p>Actual listing statistics compared with your proposed price (₹/kg).</p></div></div>
              <div className="price-comparison-bars">{chartRows.map((row) => <div className="price-comparison-row" key={row.label}><span>{row.label}</span><div className="price-bar-track"><i className={`price-bar-fill ${row.tone}`} style={{ width: `${Math.max(1.5, row.value / chartMax * 100)}%` }}/></div><strong>{formatPrice(row.value)}</strong></div>)}</div>
              <div className="price-distribution"><div className="price-subheading"><strong>Price distribution</strong><span>{analysis.statistics.count} listings</span></div><div className="price-distribution-grid">{analysis.statistics.distribution.map((bin) => <div key={bin.label}><span>{bin.label}</span><div><i style={{ height: `${Math.max(4, bin.count / analysis.statistics!.count * 100)}%` }}/></div><strong>{bin.count}</strong></div>)}</div></div>
            </div>

            {analysis.sufficient && analysis.recommendations && <div className="management-card price-recommendations">
              <div className="card-heading"><div><h2>Price suggestions</h2><p>All three use the observed marketplace median as their base.</p></div><span className="price-data-badge sufficient">Indicative</span></div>
              <div className="price-suggestion-grid">
                <Suggestion label="Competitive price" value={analysis.recommendations.competitive} note="At the marketplace median" tone="competitive"/>
                <Suggestion label="Premium price" value={analysis.recommendations.premium} note={`${analysis.recommendations.premiumUpliftPct}% above the median`} tone="premium"/>
                <Suggestion label="Quick-sale price" value={analysis.recommendations.quickSale} note={`${analysis.recommendations.quickSaleDiscountPct}% below the median`} tone="quick"/>
              </div>
            </div>}

            <div className="price-context-grid">
              <div className="management-card price-context-card"><span className="price-context-icon"><MapPin size={17}/></span><div><small>COMPARISON SCOPE</small><strong>{analysis.scopeLabel}</strong><p>{analysis.matchDescription}</p></div></div>
              <div className="management-card price-context-card"><span className="price-context-icon"><Package size={17}/></span><div><small>VISIBLE LOCAL SUPPLY</small><strong>{analysis.supply?.level === "high" ? "High" : analysis.supply?.level === "moderate" ? "Moderate" : "Low / limited evidence"}</strong><p>{analysis.supply?.comparableListings ?? analysis.count} comparable listings · {analysis.supply?.totalAvailableKg.toLocaleString("en-IN")} kg available{analysis.supply?.farmerLotSharePct !== null && analysis.supply?.farmerLotSharePct !== undefined ? ` · your lot is ${analysis.supply.farmerLotSharePct}% of visible stock` : ""}</p></div></div>
            </div>

            <section className="management-card price-explanation">
              <div className="price-explanation-title"><span><Sparkles size={18}/></span><div><p className="eyebrow">FARMLINK PRICE INSIGHT</p><h2>What the marketplace data tells you</h2></div></div>
              <p>{analysis.explanation}</p>
              <small>This explanation is generated deterministically from the verified Supabase listing results and calculated statistics. No AI model can add or invent market figures.</small>
            </section>
          </>}

          <section className="management-card price-history-card">
            <div className="card-heading"><div><h2>30-day historical price trend</h2><p>Average and median prices from actual listing creation dates.</p></div><span className="price-history-label"><Clock3 size={13}/> Last 30 days</span></div>
            {analysis.history.sufficient ? <>
              {analysis.history.movementPct !== null && <p className="price-history-movement">Average listing price movement: <strong className={analysis.history.movementPct > 0 ? "up" : analysis.history.movementPct < 0 ? "down" : ""}>{analysis.history.movementPct > 0 ? "+" : ""}{analysis.history.movementPct.toFixed(1)}%</strong> across populated periods.</p>}
              <TrendChart points={analysis.history.points}/>
            </> : <div className="price-history-empty">Not enough real listing history for a 30-day trend yet. FarmLink needs at least 5 active listing records across 2 time periods; no historical values are generated.</div>}
          </section>

          <p className="price-advisor-disclaimer">{analysis.benchmarkNote} Suggestions are indicative decision support, not guaranteed market prices. Check freshness, grade, packaging, transport and your own costs before setting a final selling price. Analysis time: {new Date(analysis.analyzedAt).toLocaleString("en-IN")}.</p>
        </section>
      )}
    </main>
  );
}

function PriceStat({ label, value, note, tone }: { label: string; value: string; note: string; tone: string }) {
  return <article className={`price-stat-card ${tone}`}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>;
}

function Suggestion({ label, value, note, tone }: { label: string; value: number; note: string; tone: string }) {
  return <article className={`price-suggestion ${tone}`}><span>{label}</span><strong>{formatPrice(value)}<small> / kg</small></strong><p>{note}</p></article>;
}

function ExternalMandiPanel({ data, proposedPrice }: { data: ExternalMandiAnalysis; proposedPrice: number }) {
  const stats = data.statistics;
  const rows = stats ? [
    { label: "Lowest market modal", value: stats.modalMin, tone: "min" },
    { label: "External mandi median", value: stats.median, tone: "median" },
    { label: "External mandi average", value: stats.average, tone: "average" },
    { label: "Highest market modal", value: stats.modalMax, tone: "max" },
    { label: "Your proposed price", value: proposedPrice, tone: "proposed" },
  ] : [];
  const maxValue = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section className="management-card external-mandi-card">
      <div className="external-mandi-heading">
        <div>
          <p className="eyebrow">EXTERNAL WHOLESALE MARKET DATA</p>
          <h2>AGMARKNET mandi prices</h2>
          <p>Government-reported AGMARKNET wholesale prices, retrieved through a clearly identified daily mirror and kept separate from FarmLink asking prices.</p>
        </div>
        <span className={data.sufficient ? "price-data-badge sufficient" : "price-data-badge insufficient"}>
          {data.sufficient ? "Current external benchmark" : data.notConfigured ? "Setup required" : data.fresh === false ? "Historical data only" : data.available ? "Small external sample" : "External data unavailable"}
        </span>
      </div>

      {!stats ? (
        <div className="price-history-empty">
          <strong>{data.notConfigured ? "Connect the official government price dataset" : "No external mandi price summary available"}</strong>
          <p>{data.explanation}</p>
          {data.notConfigured && <div className="external-mandi-setup">
            <ol>
              <li>Sign in to the <a href="https://data.gov.in" target="_blank" rel="noreferrer">Open Government Data Platform</a> and generate an API key from your account.</li>
              <li>Add <code>DATA_GOV_IN_API_KEY=your_key</code> to the root <code>.env.local</code> file on the server.</li>
              <li>Restart Next.js. Keep the key server-side; never add a <code>NEXT_PUBLIC_</code> prefix.</li>
            </ol>
          </div>}
        </div>
      ) : <>
        <div className="external-mandi-meta">
          <span><MapPin size={13}/> {data.scopeLabel}</span>
          <span><Clock3 size={13}/> Report date: {data.latestReportDate ? new Date(`${data.latestReportDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Not reported"}</span>
          <span>{data.count} mandi market reports</span>
          {data.latestAgeDays !== null && data.latestAgeDays !== undefined && <span>{data.latestAgeDays === 0 ? "Reported today" : `Reported ${data.latestAgeDays} days ago`}</span>}
        </div>
        {!data.fresh && <div className="external-mandi-note"><CircleAlert size={13}/>This dataset snapshot is older than seven days. It is displayed as historical context only; FarmLink will not use it to classify or recommend a current selling price.</div>}
        <div className="price-overview-grid external-mandi-stats">
          <PriceStat label="AGMARKNET median modal" value={formatPrice(stats.median)} note="₹ / kg · primary benchmark" tone="median"/>
          <PriceStat label="Average modal price" value={formatPrice(stats.average)} note="₹ / kg across reporting mandis" tone="average"/>
          <PriceStat label="Market reported minimum" value={formatPrice(stats.min)} note="Lowest min-price report · ₹ / kg" tone="proposed"/>
          <PriceStat label="Market reported maximum" value={formatPrice(stats.max)} note="Highest max-price report · ₹ / kg" tone="suggested"/>
        </div>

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

        <div className="external-mandi-chart">
          <div className="price-subheading"><strong>External market comparison (₹ / kg)</strong><span>Modal price is the representative reported price</span></div>
          <div className="price-comparison-bars">{rows.map((row) => <div className="price-comparison-row" key={row.label}><span>{row.label}</span><div className="price-bar-track"><i className={`price-bar-fill ${row.tone}`} style={{ width: `${Math.max(1.5, row.value / maxValue * 100)}%` }}/></div><strong>{formatPrice(row.value)}</strong></div>)}</div>
        </div>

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
          <span>Feed retrieved: {data.retrievedAt ? new Date(data.retrievedAt).toLocaleString("en-IN") : "time not supplied"}</span>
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
