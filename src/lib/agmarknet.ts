const MANDI_API = "https://api.dharun.dev/v1/mandi";
const DATASET_URL = "https://www.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070";
const MIRROR_URL = "https://api.dharun.dev/v1/mandi";
const MIN_REPORTS = 3;

export type AgmarknetInput = {
  crop: string;
  variety?: string;
  grade: string;
  district: string;
  state: string;
  quantityKg: number;
  proposedPricePerKg: number;
};

export type AgmarknetReport = {
  date: string;
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string | null;
  grade: string | null;
  minPricePerQuintal: number;
  maxPricePerQuintal: number;
  modalPricePerQuintal: number;
};

type FeedMeta = {
  total?: number;
  source?: {
    name?: string;
    url?: string;
    licence?: string;
    retrieved?: string;
    attribution?: string;
  };
  note?: string;
};

type FeedResult = { reports: AgmarknetReport[]; meta: FeedMeta };

const normalize = (value: string | null | undefined) => (value ?? "").trim().toLocaleLowerCase("en-IN");
const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

export function normalizeAgmarknetRows(
  value: unknown,
  crop: string,
  state: string,
  district?: string,
): AgmarknetReport[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): AgmarknetReport[] => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const report: AgmarknetReport = {
      date: String(row.date ?? ""),
      state: String(row.state ?? ""),
      district: String(row.district ?? ""),
      market: String(row.market ?? ""),
      commodity: String(row.commodity ?? ""),
      variety: row.variety == null ? null : String(row.variety),
      grade: row.grade == null ? null : String(row.grade),
      minPricePerQuintal: Number(row.min_price),
      maxPricePerQuintal: Number(row.max_price),
      modalPricePerQuintal: Number(row.modal_price),
    };
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(report.date) ||
      normalize(report.commodity) !== normalize(crop) ||
      normalize(report.state) !== normalize(state) ||
      (district && normalize(report.district) !== normalize(district)) ||
      !report.market ||
      !Number.isFinite(report.modalPricePerQuintal) || report.modalPricePerQuintal <= 0 ||
      !Number.isFinite(report.minPricePerQuintal) || report.minPricePerQuintal < 0 ||
      !Number.isFinite(report.maxPricePerQuintal) || report.maxPricePerQuintal < report.minPricePerQuintal
    ) return [];
    return [report];
  });
}

export function selectComparableReports(reports: AgmarknetReport[], input: AgmarknetInput) {
  const hasVariety = Boolean(input.variety?.trim());
  const hasGrade = Boolean(input.grade.trim());
  const tiers = [
    ...(hasVariety && hasGrade ? ["both" as const] : []),
    ...(hasVariety ? ["variety" as const] : []),
    ...(hasGrade ? ["grade" as const] : []),
    "crop" as const,
  ];
  const candidates = tiers.map((tier) => ({
    tier,
    rows: reports.filter((report) => {
      if ((tier === "both" || tier === "variety") && hasVariety && normalize(report.variety) !== normalize(input.variety)) return false;
      if ((tier === "both" || tier === "grade") && hasGrade && normalize(report.grade) !== normalize(input.grade)) return false;
      return true;
    }),
  }));
  return candidates.find((candidate) => candidate.rows.length >= MIN_REPORTS)
    ?? [...candidates].sort((a, b) => b.rows.length - a.rows.length)[0];
}

type ComparableSelection = ReturnType<typeof selectComparableReports>;

export function shouldPreferStateReports(
  districtSelection: ComparableSelection | undefined,
  stateSelection: ComparableSelection | undefined,
  requestedSpecificity: "both" | "variety" | "grade" | "crop",
) {
  const districtCount = districtSelection?.rows.length ?? 0;
  const stateCount = stateSelection?.rows.length ?? 0;
  const districtIsReliable = districtCount >= MIN_REPORTS;
  const stateIsReliable = stateCount >= MIN_REPORTS;

  // Keep any state-level records visible when the requested district has no
  // matching reports. A small sample is still useful context, but not enough
  // to issue an external price recommendation.
  if (stateCount > 0 && districtCount === 0) return true;
  if (stateCount > districtCount && !districtIsReliable) return true;
  return Boolean(
    stateIsReliable &&
    !districtIsReliable &&
    districtSelection?.tier !== requestedSpecificity &&
    stateSelection?.tier === requestedSpecificity,
  );
}

export function summarizeAgmarknetReports(reports: AgmarknetReport[]) {
  const modal = reports.map((report) => report.modalPricePerQuintal / 100);
  if (!modal.length) return null;
  const min = Math.min(...reports.map((report) => report.minPricePerQuintal / 100));
  const max = Math.max(...reports.map((report) => report.maxPricePerQuintal / 100));
  const modalMin = Math.min(...modal);
  const modalMax = Math.max(...modal);
  const average = modal.reduce((sum, price) => sum + price, 0) / modal.length;
  const middle = median(modal);
  const distribution = modalMin === modalMax
    ? [{ label: `₹${round2(modalMin).toLocaleString("en-IN")}`, min: round2(modalMin), max: round2(modalMax), count: modal.length }]
    : Array.from({ length: 5 }, (_, index) => {
        const lower = modalMin + ((modalMax - modalMin) * index) / 5;
        const upper = index === 4 ? modalMax : modalMin + ((modalMax - modalMin) * (index + 1)) / 5;
        return {
          label: `₹${round2(lower).toLocaleString("en-IN")}–₹${round2(upper).toLocaleString("en-IN")}`,
          min: round2(lower),
          max: round2(upper),
          count: modal.filter((price) => index === 4 ? price >= lower && price <= upper : price >= lower && price < upper).length,
        };
      });
  return {
    average: round2(average),
    median: round2(middle),
    min: round2(min),
    max: round2(max),
    modalMin: round2(modalMin),
    modalMax: round2(modalMax),
    count: reports.length,
    distribution,
  };
}

export function buildAgmarknetHistory(currentRows: AgmarknetReport[], historicalRows: AgmarknetReport[][]) {
  const historyBuckets = [currentRows, ...historicalRows]
    .filter((rows) => rows.length > 0)
    .map((rows) => {
      const summary = summarizeAgmarknetReports(rows);
      return summary ? {
        period: rows[0].date,
        average: summary.average,
        median: summary.median,
        reports: summary.count,
      } : null;
    })
    .filter((point): point is { period: string; average: number; median: number; reports: number } => point !== null)
    .sort((a, b) => a.period.localeCompare(b.period));
  const recordCount = historyBuckets.reduce((sum, point) => sum + point.reports, 0);
  const sufficient = recordCount >= 5 && historyBuckets.length >= 2;
  const first = historyBuckets[0]?.average ?? 0;
  const last = historyBuckets[historyBuckets.length - 1]?.average ?? 0;
  return {
    sufficient,
    days: 30,
    recordCount,
    points: sufficient ? historyBuckets : [],
    movementPct: sufficient && first > 0 ? round2(((last - first) / first) * 100) : null,
  };
}

function indiaDate() {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function dateMinusDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() - days);
  return value.toISOString().slice(0, 10);
}

async function fetchReports(input: AgmarknetInput, district?: string, date?: string): Promise<FeedResult> {
  const url = new URL(MANDI_API);
  url.searchParams.set("commodity", input.crop.trim());
  url.searchParams.set("state", input.state.trim());
  url.searchParams.set("limit", "1000");
  if (district) url.searchParams.set("district", district.trim());
  if (date) url.searchParams.set("date", date);

  const response = await fetch(url, {
    headers: { "User-Agent": "FarmLink-Price-Advisor/1.0", Accept: "application/json" },
    cache: "force-cache",
    next: { revalidate: date ? 86_400 : 900 },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Mandi data source returned HTTP ${response.status}`);
  const payload = await response.json() as { data?: unknown; meta?: FeedMeta };
  return {
    reports: normalizeAgmarknetRows(payload.data, input.crop, input.state, district),
    meta: payload.meta ?? {},
  };
}

function unavailable(message: string) {
  return {
    available: false,
    sufficient: false,
    count: 0,
    minimumComparableReports: MIN_REPORTS,
    scope: null,
    scopeLabel: null,
    latestReportDate: null,
    retrievedAt: null,
    sourceName: "AGMARKNET · data.gov.in",
    sourceUrl: DATASET_URL,
    mirrorName: "Dharun daily cached mirror",
    mirrorUrl: MIRROR_URL,
    licence: "Government Open Data License - India",
    attribution: "Mandi prices from AGMARKNET, Directorate of Marketing & Inspection, Ministry of Agriculture and Farmers Welfare, Government of India.",
    sourceNote: "Official daily wholesale minimum, maximum and modal prices are reported in ₹ per quintal.",
    matchedFilters: { crop: true, variety: false, grade: false },
    varietyGradeNote: null,
    statistics: null,
    classification: null,
    priceDifferencePct: null,
    recommendations: null,
    markets: [],
    history: { sufficient: false, days: 30, recordCount: 0, points: [], movementPct: null },
    explanation: message,
    serviceError: true,
  };
}

export async function getAgmarknetReference(input: AgmarknetInput) {
  try {
    const districtResult = await fetchReports(input, input.district);
    let current = districtResult;
    let scope: "district" | "state" = "district";
    let selected = selectComparableReports(districtResult.reports, input);
    const requestedSpecificity = input.variety?.trim() && input.grade.trim()
      ? "both"
      : input.variety?.trim()
        ? "variety"
        : input.grade.trim()
          ? "grade"
          : "crop";
    // Expand to the state when the district has too few exact comparables, or
    // when it only supports a broader crop-level comparison despite requested attributes.
    if (
      !selected ||
      selected.rows.length < MIN_REPORTS ||
      selected.tier !== requestedSpecificity
    ) {
      const stateResult = await fetchReports(input);
      const stateSelected = selectComparableReports(stateResult.reports, input);
      const stateIsBetter = shouldPreferStateReports(selected, stateSelected, requestedSpecificity);
      if (stateIsBetter) {
        current = stateResult;
        selected = stateSelected;
        scope = "state";
      }
    }
    const latestDate = selected?.rows.reduce((latest, row) => row.date > latest ? row.date : latest, "") ?? "";
    const latestRows = (selected?.rows ?? []).filter((row) => row.date === latestDate);
    const stats = summarizeAgmarknetReports(latestRows);
    const today = indiaDate();
    const latestAgeDays = latestDate
      ? Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${latestDate}T00:00:00Z`)) / 86_400_000))
      : null;
    const fresh = latestAgeDays !== null && latestAgeDays <= 7;
    const sufficient = Boolean(stats && stats.count >= MIN_REPORTS);
    const differencePct = stats ? round2(((input.proposedPricePerKg - stats.median) / stats.median) * 100) : null;
    const threshold = Number(process.env.PRICE_ADVISOR_COMPETITIVE_THRESHOLD_PCT ?? 5);
    const classification = sufficient && fresh && differencePct !== null
      ? differencePct < -threshold ? "Below Market" : differencePct > threshold ? "Above Market" : "Competitive"
      : null;
    const premiumPct = Number(process.env.PRICE_ADVISOR_PREMIUM_UPLIFT_PCT ?? 10);
    const quickSalePct = Number(process.env.PRICE_ADVISOR_QUICK_SALE_DISCOUNT_PCT ?? 5);
    const recommendations = sufficient && fresh && stats ? {
      competitive: stats.median,
      premium: round2(stats.median * (1 + premiumPct / 100)),
      quickSale: round2(stats.median * (1 - quickSalePct / 100)),
      premiumUpliftPct: premiumPct,
      quickSaleDiscountPct: quickSalePct,
    } : null;

    const historyDates = [7, 14, 21, 29];
    const historyFetched = latestRows.length ? await Promise.all(historyDates.map(async (days) => {
      try {
        const result = await fetchReports(input, scope === "district" ? input.district : undefined, dateMinusDays(today, days));
        const selectedDay = selectComparableReports(result.reports, input);
        const latestDay = selectedDay?.rows.reduce((latest, row) => row.date > latest ? row.date : latest, "") ?? "";
        return (selectedDay?.rows ?? []).filter((row) => row.date === latestDay);
      } catch (error) {
        console.warn("[Price Advisor] Historical mandi report unavailable", days, error instanceof Error ? error.message : String(error));
        return [];
      }
    })) : [];

    const history = buildAgmarknetHistory(latestRows, historyFetched);
    const matchedVariety = Boolean(input.variety?.trim()) && selected?.tier !== "grade" && selected?.tier !== "crop";
    const matchedGrade = Boolean(input.grade.trim()) && selected?.tier !== "variety" && selected?.tier !== "crop";
    const source = current.meta.source ?? {};
    const statsCount = stats?.count ?? latestRows.length;
    const markets = latestRows.slice(0, 30).map((row) => ({
      date: row.date,
      market: row.market,
      district: row.district,
      variety: row.variety,
      grade: row.grade,
      minPricePerKg: round2(row.minPricePerQuintal / 100),
      maxPricePerKg: round2(row.maxPricePerQuintal / 100),
      modalPricePerKg: round2(row.modalPricePerQuintal / 100),
    }));

    return {
      available: latestRows.length > 0,
      sufficient: sufficient && fresh,
      count: statsCount,
      minimumComparableReports: MIN_REPORTS,
      scope,
      scopeLabel: scope === "district" ? `${input.district}, ${input.state}` : input.state,
      latestReportDate: latestDate || null,
      retrievedAt: source.retrieved ?? new Date().toISOString(),
      sourceName: source.name ?? "Current daily price of various commodities from various markets (Mandi)",
      sourceUrl: DATASET_URL,
      mirrorName: "Dharun daily cached mirror",
      mirrorUrl: MIRROR_URL,
      licence: source.licence ?? "Government Open Data License - India",
      attribution: source.attribution ?? "AGMARKNET, Directorate of Marketing & Inspection, Government of India, via data.gov.in.",
      sourceNote: current.meta.note ?? "Wholesale minimum, maximum and modal prices are reported in rupees per quintal.",
      matchedFilters: { crop: true, variety: matchedVariety, grade: matchedGrade },
      varietyGradeNote: (!matchedVariety && Boolean(input.variety?.trim())) || (!matchedGrade && Boolean(input.grade.trim()))
        ? "The external feed did not provide at least three rows with the exact variety/grade labels. Its crop-level market reports are used instead; compare each source-reported label."
        : null,
      statistics: stats ? { ...stats, count: statsCount } : null,
      classification,
      priceDifferencePct: differencePct,
      recommendations,
      markets,
      history,
      latestAgeDays,
      fresh,
      explanation: !latestRows.length
        ? `No AGMARKNET reports were returned for ${input.crop} in ${scope === "district" ? input.district + ", " : ""}${input.state}.`
        : !fresh
          ? `The latest AGMARKNET report is ${latestAgeDays} days old. It is shown as historical context only; current price recommendations are withheld.`
          : !sufficient
            ? `Only ${latestRows.length} mandi report(s) are available. At least ${MIN_REPORTS} are required before an external benchmark recommendation can be shown.`
            : `AGMARKNET reports ${statsCount} mandi market(s) for ${input.crop}. The median wholesale modal price is ₹${stats!.median.toFixed(2)}/kg and the average is ₹${stats!.average.toFixed(2)}/kg. Your proposed price is ${Math.abs(differencePct ?? 0).toFixed(1)}% ${(differencePct ?? 0) > 0 ? "above" : (differencePct ?? 0) < 0 ? "below" : "at"} this external median (${classification}). These are wholesale mandi prices, not FarmLink asking prices or a guaranteed farmgate sale price.`,
    };
  } catch (error) {
    console.error("[Price Advisor] AGMARKNET feed unavailable", error instanceof Error ? error.message : String(error));
    return unavailable("The external AGMARKNET mirror could not be reached. FarmLink marketplace statistics remain available separately.");
  }
}
