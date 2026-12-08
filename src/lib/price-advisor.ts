export type PriceListing = {
  id: string;
  crop_name: string;
  variety: string | null;
  grade: string | null;
  quantity_kg: number | string;
  available_quantity_kg: number | string;
  price_per_kg: number | string;
  district: string;
  state: string;
  status: string;
  created_at: string;
};

export type PriceAdvisorInput = {
  crop: string;
  variety?: string;
  grade: string;
  district: string;
  state: string;
  quantityKg: number;
  proposedPricePerKg: number;
};

export type PriceAdvisorRules = {
  minComparables: number;
  competitiveThresholdPct: number;
  premiumUpliftPct: number;
  quickSaleDiscountPct: number;
  highSupplyCount: number;
};

const DEFAULT_RULES: PriceAdvisorRules = {
  minComparables: 3,
  competitiveThresholdPct: 5,
  premiumUpliftPct: 10,
  quickSaleDiscountPct: 5,
  highSupplyCount: 10,
};

const normalize = (value: string | null | undefined) => (value ?? "").trim().toLocaleLowerCase("en-IN");
const numeric = (value: number | string) => Number(value);
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

type Scope = "district" | "state";
type FilterTier = "variety_and_grade" | "variety" | "grade" | "crop";

function summarizeRows(rows: PriceListing[]) {
  const prices = rows.map((row) => numeric(row.price_per_kg)).filter((price) => Number.isFinite(price) && price > 0);
  if (prices.length === 0) return null;
  const sorted = [...prices].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const average = prices.reduce((sum, price) => sum + price, 0) / prices.length;
  const mid = median(prices);
  const distribution = min === max
    ? [{ label: `₹${round2(min).toLocaleString("en-IN")}`, min: round2(min), max: round2(max), count: prices.length }]
    : Array.from({ length: 5 }, (_, index) => {
        const lower = min + ((max - min) * index) / 5;
        const upper = index === 4 ? max : min + ((max - min) * (index + 1)) / 5;
        return {
          label: `₹${round2(lower).toLocaleString("en-IN")}–₹${round2(upper).toLocaleString("en-IN")}`,
          min: round2(lower),
          max: round2(upper),
          count: prices.filter((price) => index === 4 ? price >= lower && price <= upper : price >= lower && price < upper).length,
        };
      });
  return {
    average: round2(average),
    median: round2(mid),
    min: round2(min),
    max: round2(max),
    count: prices.length,
    p25: round2(median(sorted.slice(0, Math.ceil(sorted.length / 2)))),
    p75: round2(median(sorted.slice(Math.floor(sorted.length / 2)))),
    distribution,
  };
}

function getHistorical(rows: PriceListing[], now: Date) {
  const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const bins = Array.from({ length: 5 }, (_, index) => {
    const start = new Date(since.getTime() + index * 7 * 24 * 60 * 60 * 1000);
    const end = new Date(Math.min(since.getTime() + (index + 1) * 7 * 24 * 60 * 60 * 1000, now.getTime() + 1));
    return { start, end, prices: [] as number[] };
  });

  for (const row of rows) {
    const created = new Date(row.created_at);
    const price = numeric(row.price_per_kg);
    if (!Number.isFinite(created.getTime()) || created < since || created > now || !Number.isFinite(price) || price <= 0) continue;
    const index = Math.min(4, Math.floor((created.getTime() - since.getTime()) / (7 * 24 * 60 * 60 * 1000)));
    if (index >= 0) bins[index].prices.push(price);
  }

  const populated = bins.filter((bin) => bin.prices.length > 0);
  const recordCount = populated.reduce((sum, bin) => sum + bin.prices.length, 0);
  if (recordCount < 5 || populated.length < 2) {
    return { sufficient: false, days: 30, recordCount, points: [], movementPct: null as number | null };
  }
  const points = populated.map((bin) => ({
    period: bin.start.toISOString().slice(0, 10),
    average: round2(bin.prices.reduce((sum, value) => sum + value, 0) / bin.prices.length),
    median: round2(median(bin.prices)),
    listings: bin.prices.length,
  }));
  const first = points[0].average;
  const last = points[points.length - 1].average;
  return {
    sufficient: true,
    days: 30,
    recordCount,
    points,
    movementPct: first > 0 ? round2(((last - first) / first) * 100) : null,
  };
}

export function analyzePrice(
  allListings: PriceListing[],
  input: PriceAdvisorInput,
  overrides: Partial<PriceAdvisorRules> = {},
  now = new Date(),
) {
  const rules = { ...DEFAULT_RULES, ...overrides };
  const cropRows = allListings.filter((row) =>
    normalize(row.crop_name) === normalize(input.crop) &&
    normalize(row.state) === normalize(input.state) &&
    normalize(row.status as string) === "active" &&
    numeric(row.available_quantity_kg) > 0 &&
    numeric(row.price_per_kg) > 0,
  );
  const localRows = cropRows.filter((row) => normalize(row.district) === normalize(input.district));
  const hasVariety = Boolean(input.variety?.trim());
  const hasGrade = Boolean(input.grade.trim());

  const filterRows = (rows: PriceListing[], tier: FilterTier) => rows.filter((row) => {
    if ((tier === "variety_and_grade" || tier === "variety") && hasVariety && normalize(row.variety) !== normalize(input.variety)) return false;
    if ((tier === "variety_and_grade" || tier === "grade") && hasGrade && normalize(row.grade) !== normalize(input.grade)) return false;
    return true;
  });

  const tiers: FilterTier[] = [
    ...(hasVariety && hasGrade ? ["variety_and_grade" as const] : []),
    ...(hasVariety ? ["variety" as const] : []),
    ...(hasGrade ? ["grade" as const] : []),
    "crop",
  ];
  const candidates: Array<{ rows: PriceListing[]; scope: Scope; tier: FilterTier; specificity: number }> = [];
  const addCandidate = (rows: PriceListing[], scope: Scope, tier: FilterTier, specificity: number) => {
    candidates.push({ rows: filterRows(rows, tier), scope, tier, specificity });
  };

  // Preserve crop/variety/grade specificity first. For each product-match tier,
  // check the district and then expand to the rest of the state if local data is short.
  for (const tier of tiers) {
    const specificity = tiers.length - tiers.indexOf(tier);
    addCandidate(localRows, "district", tier, specificity);
    addCandidate(cropRows, "state", tier, specificity);
  }

  const selected = candidates.find((candidate) => candidate.rows.length >= rules.minComparables)
    ?? [...candidates].sort((a, b) =>
      b.rows.length - a.rows.length ||
      b.specificity - a.specificity ||
      (a.scope === "district" ? -1 : 1),
    )[0];

  const selectedRows = selected?.rows ?? [];
  const stats = summarizeRows(selectedRows);
  const sufficient = Boolean(stats && stats.count >= rules.minComparables);
  const totalAvailableKg = round2(selectedRows.reduce((sum, row) => sum + Math.max(0, numeric(row.available_quantity_kg)), 0));
  const supplyLevel = selectedRows.length >= rules.highSupplyCount ? "high" : selectedRows.length >= 5 ? "moderate" : "low";
  const scopeLabel = selected?.scope === "district"
    ? `${input.district}, ${input.state}`
    : input.state;
  const matchedVariety = Boolean(input.variety?.trim()) && selected?.tier !== "grade" && selected?.tier !== "crop";
  const matchedGrade = Boolean(input.grade.trim()) && selected?.tier !== "variety" && selected?.tier !== "crop";
  const matchDescription = [
    normalize(input.crop),
    matchedVariety ? input.variety : null,
    matchedGrade ? input.grade : null,
    scopeLabel,
  ].filter(Boolean).join(" · ");

  if (!stats || !selected) {
    return {
      input,
      sufficient: false,
      minimumComparableListings: rules.minComparables,
      count: 0,
      scope: null,
      scopeLabel: null,
      matchDescription: null,
      statistics: null,
      recommendations: null,
      classification: null,
      priceDifferencePct: null,
      supply: null,
      history: { sufficient: false, days: 30, recordCount: 0, points: [], movementPct: null },
      explanation: `No active listings with available stock for ${input.crop} were found in ${input.state}. FarmLink cannot calculate a marketplace benchmark yet. Try again when comparable farmers have active listings in this state.`,
    };
  }

  const proposedDifference = ((input.proposedPricePerKg - stats.median) / stats.median) * 100;
  const threshold = rules.competitiveThresholdPct;
  const classification = !sufficient ? null
    : proposedDifference < -threshold ? "Below Market"
      : proposedDifference > threshold ? "Above Market"
        : "Competitive";

  // Keep the median dominant; use the mean only as a light balancing factor.
  // Supply changes the premium/quick-sale spread, not the observed market median.
  const farmerLotSharePct = totalAvailableKg > 0 ? round2((input.quantityKg / totalAvailableKg) * 100) : null;
  const premiumUpliftPct = rules.premiumUpliftPct + (supplyLevel === "low" ? 2 : 0);
  const quickSaleDiscountPct = rules.quickSaleDiscountPct
    + (supplyLevel === "high" ? 2 : 0)
    + (farmerLotSharePct !== null && farmerLotSharePct >= 25 ? 1 : 0);
  const competitivePrice = round2((stats.median * 0.8) + (stats.average * 0.2));

  const recommendations = sufficient ? {
    competitive: competitivePrice,
    premium: round2(stats.median * (1 + premiumUpliftPct / 100)),
    quickSale: round2(stats.median * (1 - quickSaleDiscountPct / 100)),
    premiumUpliftPct,
    quickSaleDiscountPct,
  } : null;

  const history = getHistorical(selectedRows, now);
  const supplyText = supplyLevel === "high" ? "Relatively many comparable active listings suggest stronger supply competition; the quick-sale option is discounted a little further."
    : supplyLevel === "moderate" ? "A moderate number of comparable listings are currently visible."
      : "Only a few comparable listings are visible, so local supply evidence is limited; the premium option has a slightly wider allowance.";
  const lotText = farmerLotSharePct === null
    ? ""
    : ` Your quantity is approximately ${farmerLotSharePct.toFixed(1)}% of the visible comparable stock.`;
  const explanation = sufficient
    ? `The competitive suggestion is ₹${competitivePrice.toLocaleString("en-IN")}/kg, using an 80% marketplace-median and 20% average blend so the median remains the primary anchor. The median of ${stats.count} comparable active listings is ₹${stats.median.toLocaleString("en-IN")}/kg; the average is ₹${stats.average.toLocaleString("en-IN")}/kg and observed prices range from ₹${stats.min.toLocaleString("en-IN")} to ₹${stats.max.toLocaleString("en-IN")}/kg. Your proposed price is ${Math.abs(proposedDifference).toFixed(1)}% ${proposedDifference > 0 ? "above" : proposedDifference < 0 ? "below" : "at"} the median (${classification}). ${supplyText}${lotText} The selected comparison set uses the crop and, where sufficient data exists, the same variety and quality grade. Compare freshness, size, harvest date, packaging and transport costs before changing your price; these listings are asking prices, not completed sale prices.`
    : `Only ${stats.count} comparable active listing(s) matched ${matchDescription}. At least ${rules.minComparables} are required for a responsible recommendation. The displayed statistics are a small-sample summary only; FarmLink is not classifying your price or presenting a suggested benchmark. ${supplyText}${lotText}`;

  return {
    input,
    sufficient,
    minimumComparableListings: rules.minComparables,
    count: stats.count,
    scope: selected.scope,
    scopeLabel,
    matchDescription,
    matchedFilters: {
      crop: true,
      variety: matchedVariety,
      grade: matchedGrade,
    },
    statistics: stats,
    recommendations,
    classification,
    priceDifferencePct: round2(proposedDifference),
    supply: { level: supplyLevel, comparableListings: selectedRows.length, totalAvailableKg, farmerLotSharePct },
    history,
    explanation,
    rules: {
      competitiveThresholdPct: rules.competitiveThresholdPct,
      premiumUpliftPct: rules.premiumUpliftPct,
      quickSaleDiscountPct: rules.quickSaleDiscountPct,
    },
  };
}
