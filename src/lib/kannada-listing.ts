export type KannadaListingFields = {
  crop?: string | null;
  variety?: string | null;
  quality_grade?: string | null;
  quantity?: number | null;
  unit?: string | null;
  price_per_unit?: number | null;
  location?: string | null;
  description?: string | null;
  cultivation_method?: string | null;
  harvest_date?: string | null;
  packaging?: string | null;
  shelf_life_days?: number | null;
  available_from?: string | null;
  available_until?: string | null;
};

const CROPS: Array<[string, string[]]> = [
  ["tomato", ["tomato", "ಟೊಮೇಟೊ", "ಟೊಮೆಟೊ", "ಟೊಮ್ಯಾಟೊ", "ಟಮೋಟೊ"]],
  ["mango", ["mango", "ಮಾವು", "ಮಾವಿನಹಣ್ಣು", "ಮಾವಿನ ಹಣ್ಣು"]],
  ["potato", ["potato", "ಆಲೂಗಡ್ಡೆ", "ಆಲೂಗಡೆ"]],
  ["onion", ["onion", "ಈರುಳ್ಳಿ", "ಈರುಳಿ"]],
  ["rice", ["rice", "ಅಕ್ಕಿ"]],
  ["paddy", ["paddy", "ಭತ್ತ"]],
  ["wheat", ["wheat", "ಗೋಧಿ"]],
  ["banana", ["banana", "ಬಾಳೆಹಣ್ಣು", "ಬಾಳೆ"]],
  ["orange", ["orange", "ಕಿತ್ತಳೆ"]],
  ["grape", ["grape", "grapes", "ದ್ರಾಕ್ಷಿ"]],
  ["chilli", ["chilli", "chili", "ಮೆಣಸಿನಕಾಯಿ", "ಮೆಣಸಿನಕಾಯಿ"]],
  ["coconut", ["coconut", "ತೆಂಗಿನಕಾಯಿ", "ತೆಂಗಿನಕಾಯ"]],
  ["coffee", ["coffee", "ಕಾಫಿ"]],
  ["arecanut", ["arecanut", "ಅಡಿಕೆ"]],
  ["pepper", ["pepper", "ಕರಿಮೆಣಸು", "ಮೆಣಸು"]],
  ["maize", ["maize", "corn", "ಮೆಕ್ಕೆಜೋಳ", "ಜೋಳ"]],
  ["groundnut", ["groundnut", "ಕಡಲೆಕಾಯಿ", "ಶೇಂಗಾ"]],
  ["turmeric", ["turmeric", "ಅರಿಶಿನ"]],
  ["ginger", ["ginger", "ಶುಂಠಿ"]],
  ["garlic", ["garlic", "ಬೆಳ್ಳುಳ್ಳಿ"]],
  ["brinjal", ["brinjal", "eggplant", "ಬದನೆಕಾಯಿ", "ಬದನೆ"]],
  ["okra", ["okra", "ladyfinger", "ಬೆಂಡೆಕಾಯಿ"]],
  ["cauliflower", ["cauliflower", "ಹೂಕೋಸು"]],
  ["cabbage", ["cabbage", "ಎಲೆಕೋಸು"]],
  ["papaya", ["papaya", "ಪಪ್ಪಾಯಿ"]],
  ["pineapple", ["pineapple", "ಅನಾನಸ್"]],
  ["watermelon", ["watermelon", "ಕಲ್ಲಂಗಡಿ"]],
  ["pomegranate", ["pomegranate", "ದಾಳಿಂಬೆ"]],
];

const VARIETIES: Array<[string, string[]]> = [
  ["Alphonso", ["alphonso", "ಆಲ್ಫೋನ್ಸೋ", "ಅಲ್ಫೋನ್ಸೋ", "ಆಪೂಸ್"]],
  ["Badami", ["badami", "ಬಾದಾಮಿ"]],
  ["Rasapuri", ["rasapuri", "ರಸಪುರಿ"]],
  ["Totapuri", ["totapuri", "ತೋತಾಪುರಿ"]],
  ["Neelam", ["neelam", "ನೀಲಂ"]],
  ["Kesar", ["kesar", "ಕೇಸರ್"]],
  ["Hybrid", ["hybrid", "ಹೈಬ್ರಿಡ್"]],
  ["Local", ["local", "ಸ್ಥಳೀಯ"]],
];

const NUMBER_WORDS: Array<[string, number]> = [
  ["ಒಂದೂವರೆ", 1.5], ["ಅರ್ಧ", 0.5], ["ನೂರೈವತ್ತು", 150], ["ನೂರು", 100],
  ["ಇನ್ನೂರು", 200], ["ಇನ್ನೂರ", 200], ["ಮುನ್ನೂರು", 300], ["ಮುನ್ನೂರ", 300],
  ["ನಾನೂರು", 400], ["ನಾಲ್ಕುನೂರು", 400], ["ಐನೂರು", 500], ["ಐನೂರ", 500],
  ["ಆರುನೂರು", 600], ["ಏಳುನೂರು", 700], ["ಎಂಟುನೂರು", 800], ["ಒಂಬೈನೂರು", 900],
  ["ಸಾವಿರ", 1000], ["ಒಂದುಸಾವಿರ", 1000],
  ["ತೊಂಬತ್ತೊಂಬತ್ತು", 99], ["ತೊಂಬತ್ತೆಂಟು", 98], ["ತೊಂಬತ್ತೇಳು", 97], ["ತೊಂಬತ್ತಾರು", 96],
  ["ತೊಂಬತ್ತೈದು", 95], ["ತೊಂಬತ್ತನಾಲ್ಕು", 94], ["ತೊಂಬತ್ತಮೂರು", 93], ["ತೊಂಬತ್ತೆರಡು", 92],
  ["ತೊಂಬತ್ತೊಂದು", 91], ["ತೊಂಬತ್ತು", 90],
  ["ಎಂಬತ್ತೊಂಬತ್ತು", 89], ["ಎಂಬತ್ತೆಂಟು", 88], ["ಎಂಬತ್ತೇಳು", 87], ["ಎಂಬತ್ತಾರು", 86],
  ["ಎಂಬತ್ತೈದು", 85], ["ಎಂಬತ್ತನಾಲ್ಕು", 84], ["ಎಂಬತ್ತಮೂರು", 83], ["ಎಂಬತ್ತೆರಡು", 82],
  ["ಎಂಬತ್ತೊಂದು", 81], ["ಎಂಬತ್ತು", 80],
  ["ಎಪ್ಪತ್ತೊಂಬತ್ತು", 79], ["ಎಪ್ಪತ್ತೆಂಟು", 78], ["ಎಪ್ಪತ್ತೇಳು", 77], ["ಎಪ್ಪತ್ತಾರು", 76],
  ["ಎಪ್ಪತ್ತೈದು", 75], ["ಎಪ್ಪತ್ತನಾಲ್ಕು", 74], ["ಎಪ್ಪತ್ತಮೂರು", 73], ["ಎಪ್ಪತ್ತೆರಡು", 72],
  ["ಎಪ್ಪತ್ತೊಂದು", 71], ["ಎಪ್ಪತ್ತು", 70],
  ["ಅರವತ್ತೊಂಬತ್ತು", 69], ["ಅರವತ್ತೆಂಟು", 68], ["ಅರವತ್ತೇಳು", 67], ["ಅರವತ್ತಾರು", 66],
  ["ಅರವತ್ತೈದು", 65], ["ಅರವತ್ತನಾಲ್ಕು", 64], ["ಅರವತ್ತಮೂರು", 63], ["ಅರವತ್ತೆರಡು", 62],
  ["ಅರವತ್ತೊಂದು", 61], ["ಅರವತ್ತು", 60],
  ["ಐವತ್ತೊಂಬತ್ತು", 59], ["ಐವತ್ತೆಂಟು", 58], ["ಐವತ್ತೇಳು", 57], ["ಐವತ್ತಾರು", 56],
  ["ಐವತ್ತೈದು", 55], ["ಐವತ್ತನಾಲ್ಕು", 54], ["ಐವತ್ತಮೂರು", 53], ["ಐವತ್ತೆರಡು", 52],
  ["ಐವತ್ತೊಂದು", 51], ["ಐವತ್ತು", 50],
  ["ನಲವತ್ತೊಂಬತ್ತು", 49], ["ನಲವತ್ತೆಂಟು", 48], ["ನಲವತ್ತೇಳು", 47], ["ನಲವತ್ತಾರು", 46],
  ["ನಲವತ್ತೈದು", 45], ["ನಲವತ್ತನಾಲ್ಕು", 44], ["ನಲವತ್ತಮೂರು", 43], ["ನಲವತ್ತೆರಡು", 42],
  ["ನಲವತ್ತೊಂದು", 41], ["ನಲವತ್ತು", 40],
  ["ಮೂವತ್ತೊಂಬತ್ತು", 39], ["ಮೂವತ್ತೆಂಟು", 38], ["ಮೂವತ್ತೇಳು", 37], ["ಮೂವತ್ತಾರು", 36],
  ["ಮೂವತ್ತೈದು", 35], ["ಮೂವತ್ತನಾಲ್ಕು", 34], ["ಮೂವತ್ತಮೂರು", 33], ["ಮೂವತ್ತೆರಡು", 32],
  ["ಮೂವತ್ತೊಂದು", 31], ["ಮೂವತ್ತು", 30],
  ["ಇಪ್ಪತ್ತೊಂಬತ್ತು", 29], ["ಇಪ್ಪತ್ತೆಂಟು", 28], ["ಇಪ್ಪತ್ತೇಳು", 27], ["ಇಪ್ಪತ್ತಾರು", 26],
  ["ಇಪ್ಪತ್ತೈದು", 25], ["ಇಪ್ಪತ್ತನಾಲ್ಕು", 24], ["ಇಪ್ಪತ್ತಮೂರು", 23], ["ಇಪ್ಪತ್ತೆರಡು", 22],
  ["ಇಪ್ಪತ್ತೊಂದು", 21], ["ಇಪ್ಪತ್ತು", 20],
  ["ಹತ್ತೊಂಬತ್ತು", 19], ["ಹತ್ತೆಂಟು", 18], ["ಹದಿನೇಳು", 17], ["ಹದಿನಾರು", 16],
  ["ಹದಿನೈದು", 15], ["ಹದಿನಾಲ್ಕು", 14], ["ಹದಿಮೂರು", 13], ["ಹನ್ನೆರಡು", 12],
  ["ಹನ್ನೊಂದು", 11], ["ಹತ್ತು", 10], ["ಒಂಬತ್ತು", 9], ["ಎಂಟು", 8], ["ಏಳು", 7],
  ["ಆರು", 6], ["ಐದು", 5], ["ನಾಲ್ಕು", 4], ["ಮೂರು", 3], ["ಮೂರ", 3],
  ["ಎರಡು", 2], ["ಒಂದು", 1], ["ಒಂದ", 1],
];



function findNumber(token: string): number | null {
  const digitMap: Record<string, string> = { "೦": "0", "೧": "1", "೨": "2", "೩": "3", "೪": "4", "೫": "5", "೬": "6", "೭": "7", "೮": "8", "೯": "9" };
  const value = token.trim().replace(/,/g, "").replace(/[೦-೯]/g, (digit) => digitMap[digit] ?? digit);
  if (/^\d+(?:\.\d+)?$/.test(value)) return Number(value);
  const normalized = value.replace(/[.,!?]$/g, "");
  for (const [word, number] of NUMBER_WORDS) {
    if (normalized === word) return number;
  }
  return null;
}

function firstNumberBefore(text: string, suffix: RegExp): number | null {
  const tokens = text.match(/\d+(?:[.,]\d+)?|[\u0C80-\u0CFF]+/g) ?? [];
  for (const token of tokens) {
    const at = text.indexOf(token);
    const tail = text.slice(at + token.length, at + token.length + 32);
    if (suffix.test(tail)) {
      const parsed = findNumber(token);
      if (parsed !== null) return parsed;
    }
  }
  return null;
}

function normalizeUnit(text: string): string | null {
  if (/\b(?:kg|kgs|kilograms?|kilos?)\b|ಕೆ\.?ಜಿ\.?|ಕಿಲೋ(?:ಗ್ರಾಂ)?/i.test(text)) return "kg";
  if (/\b(?:qtl|quintals?)\b|ಕ್ವಿಂಟಾಲ್/i.test(text)) return "quintal";
  if (/\b(?:mt|tonnes?|tons?)\b|ಟನ್/i.test(text)) return "MT";
  if (/\b(?:crates?|bags?|boxes?|pieces?|bunches?)\b|ಕ್ರೇಟ್|ಚೀಲ|ಪೆಟ್ಟಿಗೆ|ಬಾಕ್ಸ್/i.test(text)) {
    const match = text.match(/\b(crates?|bags?|boxes?|pieces?|bunches?)\b|ಕ್ರೇಟ್|ಚೀಲ|ಪೆಟ್ಟಿಗೆ|ಬಾಕ್ಸ್/i);
    return match?.[0] ?? null;
  }
  return null;
}

function findLocation(text: string): string | null {
  const locations: Array<[string, string[]]> = [
    ["Kolar", ["ಕೋಲಾರ", "kolar"]],
    ["Bengaluru", ["ಬೆಂಗಳೂರು", "ಬೆಂಗ್ಳೂರು", "bengaluru", "bangalore"]],
    ["Mysuru", ["ಮೈಸೂರು", "mysuru", "mysore"]],
    ["Hassan", ["ಹಾಸನ", "hassan"]],
    ["Ramanagara", ["ರಾಮನಗರ", "ramanagara"]],
    ["Chikkaballapur", ["ಚಿಕ್ಕಬಳ್ಳಾಪುರ", "chikkaballapur"]],
    ["Tumakuru", ["ತುಮಕೂರು", "tumakuru", "tumkur"]],
    ["Mandya", ["ಮಂಡ್ಯ", "mandya"]],
    ["Chitradurga", ["ಚಿತ್ರದುರ್ಗ", "chitradurga"]],
    ["Haveri", ["ಹಾವೇರಿ", "haveri"]],
    ["Dharwad", ["ಧಾರವಾಡ", "dharwad"]],
    ["Belagavi", ["ಬೆಳಗಾವಿ", "belagavi", "belgaum"]],
    ["Hubballi", ["ಹುಬ್ಬಳ್ಳಿ", "hubballi", "hubli"]],
    ["Davanagere", ["ದಾವಣಗೆರೆ", "davanagere"]],
    ["Shivamogga", ["ಶಿವಮೊಗ್ಗ", "shivamogga", "shimoga"]],
    ["Ballari", ["ಬಳ್ಳಾರಿ", "ballari", "bellary"]],
    ["Bagalkote", ["ಬಾಗಲಕೋಟೆ", "bagalkote"]],
    ["Vijayapura", ["ವಿಜಯಪುರ", "vijayapura", "bijapur"]],
    ["Udupi", ["ಉಡುಪಿ", "udupi"]],
    ["Mangaluru", ["ಮಂಗಳೂರು", "mangaluru", "mangalore"]],
    ["Kodagu", ["ಕೊಡಗು", "kodagu", "coorg"]],
    ["Chamarajanagar", ["ಚಾಮರಾಜನಗರ", "chamarajanagar"]],
    ["Koppal", ["ಕೊಪ್ಪಳ", "koppal"]],
    ["Raichur", ["ರಾಯಚೂರು", "raichur"]],
    ["Yadgir", ["ಯಾದಗಿರಿ", "yadgir"]],
    ["Bidar", ["ಬೀದರ್", "bidar"]],
    ["Kalaburagi", ["ಕಲಬುರಗಿ", "kalaburagi", "gulbarga"]],
    ["Gadag", ["ಗದಗ", "gadag"]],
  ];
  for (const [name, terms] of locations) {
    if (terms.some((term) => text.toLocaleLowerCase().includes(term.toLocaleLowerCase()))) return name;
  }
  const place = text.match(/(?:ನಮ್ಮ ಊರು|ಊರು|ಗ್ರಾಮ|ಸ್ಥಳ|location)\s+([\u0C80-\u0CFF]{3,}|[A-Za-z]{3,})/i);
  return place?.[1] ?? null;
}

function indiaDate(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86400000);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function extractKannadaListing(text: string): KannadaListingFields {
  const value = text.trim();
  const lower = value.toLocaleLowerCase();
  const result: KannadaListingFields = {};

  for (const [crop, terms] of CROPS) {
    if (terms.some((term) => lower.includes(term.toLocaleLowerCase()))) {
      result.crop = crop;
      break;
    }
  }

  for (const [variety, terms] of VARIETIES) {
    if (terms.some((term) => lower.includes(term.toLocaleLowerCase()))) {
      result.variety = variety;
      break;
    }
  }

  const grade = value.match(/(?:grade|ಗ್ರೇಡ್|ದರ್ಜೆ)\s*[-:]?\s*([ABC])\b/i)
    ?? value.match(/\b([ABC])\s*(?:grade|ಗ್ರೇಡ್|ದರ್ಜೆ)\b/i);
  if (grade) result.quality_grade = grade[1].toUpperCase();

  const quantity = firstNumberBefore(
    value,
    /^\s*(?:(?:(?:kg|kgs|kilograms?|kilos?|qtl|quintals?|mt|tonnes?|tons?)\b|ಕೆ\.?ಜಿ\.?|ಕಿಲೋ(?:ಗ್ರಾಂ)?|ಕ್ವಿಂಟಾಲ್|ಟನ್)\s*(?!ಗೆ))/i,
  );
  if (quantity !== null) result.quantity = quantity;

  const unit = normalizeUnit(value);
  if (unit) result.unit = unit;

  const rupeeSymbol = value.match(/₹\s*(\d+(?:[.,]\d+)?)/);
  let price = rupeeSymbol ? findNumber(rupeeSymbol[1])
    : firstNumberBefore(value, /^\s*(?:ರೂಪಾಯಿ|ರೂ\.?|ರುಪಾಯಿ|(?:rupees?|rs\.?|inr)\b)/i);
  if (price === null) {
    const perUnit = value.match(/(?:ಕೆಜಿಗೆ|ಕಿಲೋಗೆ|ಪ್ರತಿ\s*ಕೆಜಿ(?:ಗೆ)?|per\s*kg)\s*(\d+(?:[.,]\d+)?)/i);
    if (perUnit) price = findNumber(perUnit[1]);
  }
  if (price !== null) result.price_per_unit = price;

  const location = findLocation(value);
  if (location) result.location = location;

  if (/ಸಾವಯವ|organic/i.test(value)) result.cultivation_method = "organic";
  else if (/ನೈಸರ್ಗಿಕ|natural/i.test(value)) result.cultivation_method = "natural";
  else if (/ಸಮಗ್ರ ಕೃಷಿ|integrated/i.test(value)) result.cultivation_method = "integrated";
  else if (/ಸಾಂಪ್ರದಾಯಿಕ|conventional/i.test(value)) result.cultivation_method = "conventional";

  if (/ಕ್ರೇಟ್|crates?/i.test(value)) result.packaging = "Crates";
  else if (/ಚೀಲ|bags?/i.test(value)) result.packaging = "Bags";
  else if (/ಪೆಟ್ಟಿಗೆ|ಬಾಕ್ಸ್|boxes?/i.test(value)) result.packaging = "Boxes";

  const shelf = firstNumberBefore(value, /^\s*(?:ದಿನಗಳು?|ದಿನ|(?:days?)\b)/i);
  if (shelf !== null && shelf >= 1 && shelf <= 365) result.shelf_life_days = shelf;

  if (/ಇಂದಿನಿಂದ|ಇವತ್ತಿನಿಂದ|ಇಂದು ಲಭ್ಯ|available\s+from\s+today/i.test(value)) {
    result.available_from = indiaDate();
  } else if (/ನಾಳೆಯಿಂದ|tomorrow onwards|available\s+from\s+tomorrow/i.test(value)) {
    result.available_from = indiaDate(1);
  }

  if (/ಇಂದೇ ಕೊಯ್ಲು|ಇಂದು ಕೊಯ್ಲು|ಇವತ್ತು ಕೊಯ್ಲು|harvested today/i.test(value)) {
    result.harvest_date = indiaDate();
  } else if (/ನಿನ್ನೆ ಕೊಯ್ಲು|ನಿನ್ನೆ ಕಟಾವು|harvested yesterday/i.test(value)) {
    result.harvest_date = indiaDate(-1);
  }

  const description = value.match(/(?:ವಿವರಣೆ|description)\s*[:：-]?\s*(.{8,})$/i);
  if (description) result.description = description[1].trim().slice(0, 1000);

  return result;
}

export const KANNADA_LISTING_QUESTIONS: Array<[keyof KannadaListingFields, string]> = [
  ["crop", "ಯಾವ ಬೆಳೆ ಮಾರಾಟಕ್ಕೆ ಇದೆ?"],
  ["variety", "ಇದು ಯಾವ ತಳಿ?"],
  ["quality_grade", "ಬೆಳೆಯ ಗ್ರೇಡ್ ಏನು? A, B ಅಥವಾ ಬೇರೆ ಯಾವುದು?"],
  ["quantity", "ಎಷ್ಟು ಪ್ರಮಾಣದ ಬೆಳೆ ಲಭ್ಯವಿದೆ?"],
  ["unit", "ಪ್ರಮಾಣವನ್ನು ಕೆಜಿ, ಕ್ವಿಂಟಾಲ್ ಅಥವಾ ಟನ್‌ನಲ್ಲಿ ಹೇಳುತ್ತೀರಾ?"],
  ["price_per_unit", "ಒಂದು ಕೆಜಿಗೆ ಎಷ್ಟು ರೂಪಾಯಿ ಬೆಲೆ ನಿರೀಕ್ಷಿಸುತ್ತೀರಿ?"],
  ["location", "ಬೆಳೆ ಈಗ ಎಲ್ಲಿದೆ? ಊರಿನ ಹೆಸರು ಹೇಳಿ."],
  ["description", "ಖರೀದಿದಾರರಿಗೆ ನಿಮ್ಮ ಬೆಳೆಯ ಬಗ್ಗೆ ಏನು ವಿಶೇಷವಾಗಿ ತಿಳಿಸಬೇಕು?"],
  ["cultivation_method", "ಬೆಳೆಯಲು ಯಾವ ವಿಧಾನ ಬಳಸಿದ್ದೀರಿ—ಸಾಂಪ್ರದಾಯಿಕ, ನೈಸರ್ಗಿಕ, ಸಾವಯವ ಅಥವಾ ಸಮಗ್ರ ಕೃಷಿಯೇ?"],
  ["harvest_date", "ಬೆಳೆಯನ್ನು ಯಾವಾಗ ಕೊಯ್ಲು ಮಾಡಿದ್ದೀರಿ?"],
  ["packaging", "ಬೆಳೆಯನ್ನು ಯಾವ ರೀತಿಯ ಪ್ಯಾಕಿಂಗ್‌ನಲ್ಲಿ ಕೊಡುತ್ತೀರಿ?"],
  ["shelf_life_days", "ಕೊಯ್ಲಿನ ನಂತರ ಇದು ಎಷ್ಟು ದಿನ ತಾಜಾ ಇರುತ್ತದೆ?"],
  ["available_from", "ಬೆಳೆ ಯಾವ ದಿನದಿಂದ ಮಾರಾಟಕ್ಕೆ ಸಿಗುತ್ತದೆ?"],
];

export function nextKannadaListingQuestion(draft: KannadaListingFields): string {
  const missing = KANNADA_LISTING_QUESTIONS.find(([key]) => {
    const item = draft[key];
    return item === null || item === undefined || String(item).trim() === "";
  });
  if (!missing) return "ವಿವರಗಳನ್ನು ತುಂಬಿಸಿದ್ದೇನೆ. ಒಮ್ಮೆ ಪರಿಶೀಲಿಸಿ ಪ್ರಕಟಿಸಲು Confirm & publish ಒತ್ತಿ.";
  if (missing[0] === "price_per_unit") {
    const unitLabel = draft.unit === "quintal" ? "ಕ್ವಿಂಟಾಲ್‌ಗೆ"
      : draft.unit === "MT" ? "ಟನ್‌ಗೆ"
        : draft.unit && draft.unit !== "kg" ? `${draft.unit}ಗೆ` : "ಕೆಜಿಗೆ";
    return `ಒಂದು ${unitLabel} ಎಷ್ಟು ರೂಪಾಯಿ ಬೆಲೆ ನಿರೀಕ್ಷಿಸುತ್ತೀರಿ?`;
  }
  return missing[1];
}
