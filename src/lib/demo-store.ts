"use client";

export type DemoListingStatus = "draft" | "active" | "paused" | "sold";
export type DemoQuoteStatus = "pending" | "accepted" | "declined";

export type DemoListing = {
  id: string;
  crop: string;
  variety: string;
  grade: string;
  description?: string;
  cultivationMethod?: string;
  harvestDate?: string;
  packaging?: string;
  shelfLifeDays?: number | null;
  availableFrom?: string;
  availableUntil?: string;
  location: string;
  quantity: number;
  unit: string;
  pricePerUnit: number;
  imageDataUrl?: string | null;
  isSampleData?: boolean;
  farmerFullName?: string;
  farmerBusinessName?: string;
  status: DemoListingStatus;
  createdAt: string;
  updatedAt: string;
};

export type DemoQuote = {
  id: string;
  listingId: string;
  crop: string;
  farmerName: string;
  buyerName: string;
  quantity: number;
  unit: string;
  proposedPrice: number;
  message: string;
  status: DemoQuoteStatus;
  createdAt: string;
};

export type DemoOrder = {
  id: string;
  quotationId: string;
  status: string;
  totalAmount: number;
  pickupLocation: string;
  deliveryLocation: string;
  createdAt: string;
  crop: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  farmerName: string;
  buyerName: string;
};

export type DemoRequirement = {
  id: string;
  crop: string;
  quantity: number;
  unit: string;
  targetPrice: number | null;
  location: string;
  message: string;
  status: "open" | "closed";
  createdAt: string;
};

export type DemoStore = {
  listings: DemoListing[];
  quotes: DemoQuote[];
  orders: DemoOrder[];
  requirements: DemoRequirement[];
};

export type DemoListingInput = Omit<DemoListing, "id" | "createdAt" | "updatedAt" | "status"> & { status?: DemoListingStatus };

const STORAGE_KEY = "farmlink.demo.v1";
const CHANGE_EVENT = "farmlink-demo-store-changed";
const EMPTY: DemoStore = { listings: [], quotes: [], orders: [], requirements: [] };

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function readDemoStore(): DemoStore {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<DemoStore>;
    return {
      listings: Array.isArray(parsed.listings) ? parsed.listings : [],
      quotes: Array.isArray(parsed.quotes) ? parsed.quotes : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      requirements: Array.isArray(parsed.requirements) ? parsed.requirements : [],
    };
  } catch {
    return EMPTY;
  }
}

function commit(next: DemoStore) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

const SAMPLE_SEED_KEY = "farmlink.demo.sample-listings.v1";
const SAMPLE_DETAILS_UPGRADE_KEY = "farmlink.demo.sample-crop-details.v1";

export function ensureDemoListingsSeeded() {
  if (typeof window === "undefined") return;

  // Backfill only the built-in demo listings created by earlier app versions.
  // Farmer-created listings and any details they already entered are untouched.
  if (!window.localStorage.getItem(SAMPLE_DETAILS_UPGRADE_KEY)) {
    const defaults: Record<string, Partial<DemoListing>> = {
      "sample-tomato-kolar": { description: "Firm, uniform tomatoes suitable for retail and food-service use. Sample description for the demo marketplace.", cultivationMethod: "integrated", harvestDate: new Date().toISOString().slice(0, 10), packaging: "20 kg ventilated crates", shelfLifeDays: 5 },
      "sample-alphonso-ramanagara": { description: "Premium Alphonso mangoes with uniform size and colour. Sample description for the demo marketplace.", cultivationMethod: "natural", harvestDate: new Date().toISOString().slice(0, 10), packaging: "5 kg corrugated cartons", shelfLifeDays: 6 },
      "sample-red-onion-chitradurga": { description: "Firm red onions sorted for size. Sample description for the demo marketplace.", cultivationMethod: "conventional", packaging: "25 kg mesh bags", shelfLifeDays: 30 },
      "sample-potato-hassan": { description: "Sorted table potatoes with a consistent medium size. Sample description for the demo marketplace.", cultivationMethod: "conventional", packaging: "50 kg ventilated sacks", shelfLifeDays: 21 },
      "sample-cauliflower-chikkaballapur": { description: "Compact white cauliflower heads selected for fresh retail. Sample description for the demo marketplace.", cultivationMethod: "integrated", packaging: "Reusable ventilated crates", shelfLifeDays: 5 },
      "sample-green-chilli-haveri": { description: "Fresh green chillies sorted for uniform colour and size. Sample description for the demo marketplace.", cultivationMethod: "natural", packaging: "10 kg ventilated crates", shelfLifeDays: 7 },
    };
    const current = readDemoStore();
    let changed = false;
    const listings = current.listings.map((item) => {
      const fallback = item.isSampleData ? defaults[item.id] : undefined;
      if (!fallback) return item;
      const updated = {
        ...item,
        description: item.description || fallback.description || "",
        cultivationMethod: item.cultivationMethod || fallback.cultivationMethod || "",
        harvestDate: item.harvestDate || fallback.harvestDate || "",
        packaging: item.packaging || fallback.packaging || "",
        shelfLifeDays: item.shelfLifeDays ?? fallback.shelfLifeDays ?? null,
      };
      if (updated.description !== item.description || updated.cultivationMethod !== item.cultivationMethod || updated.harvestDate !== item.harvestDate || updated.packaging !== item.packaging || updated.shelfLifeDays !== item.shelfLifeDays) changed = true;
      return updated;
    });
    if (changed) commit({ ...current, listings });
    window.localStorage.setItem(SAMPLE_DETAILS_UPGRADE_KEY, "true");
  }

  if (window.localStorage.getItem(SAMPLE_SEED_KEY)) return;
  window.localStorage.setItem(SAMPLE_SEED_KEY, "true");

  const store = readDemoStore();
  const now = new Date().toISOString();
  const samples: DemoListing[] = [
    {
      id: "sample-tomato-kolar",
      crop: "Tomato",
      variety: "Arka Rakshak",
      grade: "A",
      description: "Firm, uniform tomatoes suitable for retail and food-service use. Sample description for the demo marketplace.",
      cultivationMethod: "integrated",
      harvestDate: now.slice(0, 10),
      packaging: "20 kg ventilated crates",
      shelfLifeDays: 5,
      location: "Kolar, Karnataka",
      quantity: 480,
      unit: "kg",
      pricePerUnit: 28,
      imageDataUrl: "/demo-listings/tomatoes.jpg",
      isSampleData: true,
      farmerFullName: "Ramesh Gowda",
      farmerBusinessName: "Kolar Fresh Farms",
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sample-alphonso-ramanagara",
      crop: "Mango",
      variety: "Alphonso",
      grade: "Premium",
      description: "Premium Alphonso mangoes with uniform size and colour. Sample description for the demo marketplace.",
      cultivationMethod: "natural",
      harvestDate: now.slice(0, 10),
      packaging: "5 kg corrugated cartons",
      shelfLifeDays: 6,
      location: "Ramanagara, Karnataka",
      quantity: 160,
      unit: "kg",
      pricePerUnit: 110,
      imageDataUrl: "/demo-listings/mangoes.jpg",
      isSampleData: true,
      farmerFullName: "Suresh Patil",
      farmerBusinessName: "Malnad Orchard Collective",
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sample-red-onion-chitradurga",
      crop: "Red Onion",
      variety: "Local Red",
      grade: "A",
      location: "Chitradurga, Karnataka",
      quantity: 750,
      unit: "kg",
      pricePerUnit: 24,
      imageDataUrl: "/demo-listings/onions.jpg",
      isSampleData: true,
      farmerFullName: "Manjunath K",
      farmerBusinessName: "Chitradurga Growers",
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sample-potato-hassan",
      crop: "Potato",
      variety: "Kufri Jyoti",
      grade: "A",
      location: "Hassan, Karnataka",
      quantity: 1000,
      unit: "kg",
      pricePerUnit: 22,
      imageDataUrl: "/demo-listings/potatoes.jpg",
      isSampleData: true,
      farmerFullName: "Naveen Kumar",
      farmerBusinessName: "Hassan Valley Produce",
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sample-cauliflower-chikkaballapur",
      crop: "Cauliflower",
      variety: "Snowball",
      grade: "A",
      location: "Chikkaballapur, Karnataka",
      quantity: 320,
      unit: "kg",
      pricePerUnit: 34,
      imageDataUrl: "/demo-listings/cauliflower.jpg",
      isSampleData: true,
      farmerFullName: "Lakshmi Devi",
      farmerBusinessName: "Nandi Hills Farm Produce",
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sample-green-chilli-haveri",
      crop: "Green Chilli",
      variety: "Byadagi Green",
      grade: "A",
      location: "Haveri, Karnataka",
      quantity: 180,
      unit: "kg",
      pricePerUnit: 72,
      imageDataUrl: "/demo-listings/green-chillies.jpg",
      isSampleData: true,
      farmerFullName: "Basavaraj M",
      farmerBusinessName: "Haveri Spice Growers",
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
  ];

  const existingIds = new Set(store.listings.map((listing) => listing.id));
  const toAdd = samples.filter((listing) => !existingIds.has(listing.id));
  if (toAdd.length > 0) commit({ ...store, listings: [...toAdd, ...store.listings] });
}

export function subscribeDemoStore(listener: () => void) {
  if (typeof window === "undefined") return () => undefined;
  const onLocalChange = () => listener();
  const onStorageChange = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener(CHANGE_EVENT, onLocalChange);
  window.addEventListener("storage", onStorageChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onLocalChange);
    window.removeEventListener("storage", onStorageChange);
  };
}

export function saveDemoListing(input: DemoListingInput, existingId?: string) {
  const store = readDemoStore();
  const now = new Date().toISOString();
  const crop = input.crop.trim();
  const location = input.location.trim();
  if (!crop || !location) throw new Error("Crop name and location are required.");
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) throw new Error("Quantity must be greater than zero.");
  if (!Number.isFinite(input.pricePerUnit) || input.pricePerUnit < 0) throw new Error("Enter a valid price.");
  if (input.imageDataUrl && input.imageDataUrl.length > 1_350_000) throw new Error("Crop photo is too large. Choose a smaller image.");
  if ((input.description ?? "").length > 1000) throw new Error("Crop description must be 1,000 characters or fewer.");
  if ((input.packaging ?? "").length > 120) throw new Error("Packaging details must be 120 characters or fewer.");
  if (input.shelfLifeDays != null && (!Number.isInteger(input.shelfLifeDays) || input.shelfLifeDays < 1 || input.shelfLifeDays > 365)) {
    throw new Error("Expected shelf life must be between 1 and 365 days.");
  }
  const cultivationMethods = ["conventional", "natural", "organic", "integrated", "other"];
  if (input.cultivationMethod && !cultivationMethods.includes(input.cultivationMethod)) {
    throw new Error("Choose a valid cultivation method.");
  }
  const existing = existingId ? store.listings.find((item) => item.id === existingId) : undefined;
  const listing: DemoListing = {
    ...input,
    crop,
    variety: input.variety.trim(),
    grade: input.grade.trim(),
    description: input.description === undefined ? existing?.description ?? "" : input.description.trim(),
    cultivationMethod: input.cultivationMethod === undefined ? existing?.cultivationMethod ?? "" : input.cultivationMethod,
    harvestDate: input.harvestDate === undefined ? existing?.harvestDate ?? "" : input.harvestDate,
    packaging: input.packaging === undefined ? existing?.packaging ?? "" : input.packaging.trim(),
    shelfLifeDays: input.shelfLifeDays === undefined ? existing?.shelfLifeDays ?? null : input.shelfLifeDays,
    availableFrom: input.availableFrom === undefined ? existing?.availableFrom ?? "" : input.availableFrom,
    availableUntil: input.availableUntil === undefined ? existing?.availableUntil ?? "" : input.availableUntil,
    location,
    imageDataUrl: input.imageDataUrl === undefined ? existing?.imageDataUrl ?? null : input.imageDataUrl,
    id: existing?.id ?? makeId(),
    status: input.status ?? existing?.status ?? "active",
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  commit({
    ...store,
    listings: existing
      ? store.listings.map((item) => item.id === existing.id ? listing : item)
      : [listing, ...store.listings],
  });
  return listing;
}

export function setDemoListingStatus(id: string, status: DemoListingStatus) {
  const store = readDemoStore();
  commit({
    ...store,
    listings: store.listings.map((item) =>
      item.id === id ? { ...item, status, updatedAt: new Date().toISOString() } : item
    ),
  });
}

export function deleteDemoListing(id: string) {
  const store = readDemoStore();
  commit({
    listings: store.listings.filter((item) => item.id !== id),
    quotes: store.quotes.filter((quote) => quote.listingId !== id),
    orders: store.orders,
    requirements: store.requirements,
  });
}

export function createDemoQuote(input: Omit<DemoQuote, "id" | "status" | "createdAt">) {
  const store = readDemoStore();
  const listing = store.listings.find((item) => item.id === input.listingId && item.status === "active");
  if (!listing) throw new Error("This product is no longer available.");
  if (!Number.isFinite(input.quantity) || input.quantity <= 0 || input.quantity > listing.quantity) {
    throw new Error("Requested quantity is no longer available.");
  }
  if (!Number.isFinite(input.proposedPrice) || input.proposedPrice < 0) {
    throw new Error("Enter a valid proposed price.");
  }
  const quote: DemoQuote = {
    ...input,
    id: makeId(),
    buyerName: input.buyerName.trim(),
    message: input.message.trim(),
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  commit({ ...store, quotes: [quote, ...store.quotes] });
  return quote;
}

export function setDemoQuoteStatus(id: string, status: DemoQuoteStatus) {
  const store = readDemoStore();
  commit({
    ...store,
    quotes: store.quotes.map((quote) => quote.id === id ? { ...quote, status } : quote),
  });
}

export function resetDemoStore() {
  commit(EMPTY);
}


export function createDemoOrder(quotationId: string, deliveryLocation: string) {
  const store = readDemoStore();
  const quotation = store.quotes.find((item) => item.id === quotationId && item.status === "accepted");
  if (!quotation) throw new Error("Only accepted quotations can be confirmed.");
  if (store.orders.some((item) => item.quotationId === quotationId)) throw new Error("This quotation already has an order.");
  const listingIndex = store.listings.findIndex((item) => item.id === quotation.listingId && item.status === "active");
  if (listingIndex < 0) throw new Error("The farmer listing is no longer active.");
  const listing = store.listings[listingIndex];
  if (quotation.quantity > listing.quantity) throw new Error("The listing no longer has enough available quantity.");
  const remaining = listing.quantity - quotation.quantity;
  const nextListings = store.listings.map((item, index) => index === listingIndex
    ? { ...item, quantity: remaining, status: remaining <= 0 ? "sold" as const : "active" as const, updatedAt: new Date().toISOString() }
    : item);
  const order: DemoOrder = {
    id: makeId(),
    quotationId,
    status: "confirmed",
    totalAmount: quotation.quantity * quotation.proposedPrice,
    pickupLocation: listing?.location ?? "Farmer location",
    deliveryLocation: deliveryLocation.trim(),
    createdAt: new Date().toISOString(),
    crop: quotation.crop,
    quantity: quotation.quantity,
    unit: quotation.unit,
    unitPrice: quotation.proposedPrice,
    farmerName: quotation.farmerName,
    buyerName: quotation.buyerName,
  };
  commit({ ...store, listings: nextListings, orders: [order, ...store.orders] });
  return order;
}

export function createDemoRequirement(input: {
  crop: string;
  quantity: number;
  unit: string;
  targetPrice?: number | null;
  location: string;
  message?: string;
}) {
  const crop = input.crop.trim();
  const location = input.location.trim();
  if (!crop || !location) throw new Error("Crop and preferred location are required.");
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) throw new Error("Required quantity must be greater than zero.");
  if (input.targetPrice !== null && input.targetPrice !== undefined && (!Number.isFinite(input.targetPrice) || input.targetPrice < 0)) {
    throw new Error("Enter a valid target price.");
  }
  const requirement: DemoRequirement = {
    id: makeId(),
    crop,
    quantity: input.quantity,
    unit: input.unit.trim() || "kg",
    targetPrice: input.targetPrice ?? null,
    location,
    message: (input.message ?? "").trim(),
    status: "open",
    createdAt: new Date().toISOString(),
  };
  const store = readDemoStore();
  commit({ ...store, requirements: [requirement, ...store.requirements] });
  return requirement;
}

export function setDemoRequirementStatus(id: string, status: "open" | "closed") {
  const store = readDemoStore();
  commit({
    ...store,
    requirements: store.requirements.map((item) => item.id === id ? { ...item, status } : item),
  });
}
