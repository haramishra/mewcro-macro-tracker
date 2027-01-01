import { caloriesLookOff, labelNote, NUTRIENTS, scaleItem, type Nutrient, type Totals } from "./nutrition";
import { foodSchema, type Item, type NewFood } from "./schemas";

/**
 * Packaged food by barcode, from Open Food Facts. It's free, needs no key and can be called from the browser.
 * People type its numbers in from the packet, so they can be missing or wrong. See caloriesLookOff.
 */

export type Product = {
  code: string;
  /** 100 g or ml of it. Other amounts are scaled from this. */
  per100: Item;
  /** The same numbers, with null where the packet doesn't say. */
  label: Record<Nutrient, number | null>;
  unit: "g" | "ml";
  /** What one serving weighs, when the packet says. */
  serving: number | null;
};
export type ProductResult = { ok: true; product: Product } | { ok: false; error: string };

export const productPage = (code: string) => `https://world.openfoodfacts.org/product/${code}`;

/** The last digit is worked out from the others, so a mistyped number is caught. */
function checksOut(digits: string): boolean {
  const sum = [...digits].reverse().reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0);
  return sum % 10 === 0 && Number(digits) > 0;
}

/**
 * The product number in what was scanned or typed, or null. Striped barcodes are only the number. A QR code
 * on a packet has it when it follows GS1, as in "https://id.gs1.org/01/08901058851298" or "(01)08901058851298".
 */
export function readBarcode(text: string): string | null {
  const plain = text.replace(/[\s-]/g, "");
  const digits = /^\d+$/.test(plain) && plain.length <= 14 ? plain : /(?:\/(?:01|gtin)\/|^\(01\)|^\]?(?:Q3|d2)?01)(\d{14}|\d{8,13}(?!\d))/i.exec(plain)?.[1];
  if (!digits || ![8, 12, 13, 14].includes(digits.length) || !checksOut(digits)) return null;
  return digits.length === 14 ? digits.replace(/^0/, "") : digits;
}

const FIELDS = "product_name,product_name_en,brands,serving_quantity,serving_quantity_unit,nutrition_data_per,nutriments";
const NOT_FOUND = "Open Food Facts doesn't have this product yet. You can enter the numbers from the packet by hand.";

export async function findProduct(code: string): Promise<ProductResult> {
  if (!navigator.onLine) return { ok: false, error: "You're offline, and looking up a barcode needs a connection." };
  try {
    const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}?fields=${FIELDS}`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 404) return { ok: false, error: NOT_FOUND };
    if (!response.ok) throw new Error(`Open Food Facts answered ${response.status}`);
    return toProduct(code, await response.json());
  } catch {
    return { ok: false, error: "Couldn't reach Open Food Facts. Try again in a moment." };
  }
}

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null;
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
/** Some numbers arrive as text. */
function amount(value: unknown): number | null {
  const number = typeof value === "string" && value.trim() ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) && number >= 0 ? number : null;
}

export function toProduct(code: string, body: unknown): ProductResult {
  const found = isFields(body) && isFields(body.product) ? body.product : null;
  if (!found) return { ok: false, error: NOT_FOUND };

  const numbers = isFields(found.nutriments) ? found.nutriments : {};
  const per100 = (name: string) => amount(numbers[`${name}_100g`]);
  const kilojoules = per100("energy");
  const sodium = per100("sodium");
  const label: Record<Nutrient, number | null> = {
    calories: per100("energy-kcal") ?? (kilojoules === null ? null : kilojoules / 4.184),
    protein_g: per100("proteins"),
    carbs_g: per100("carbohydrates"),
    fat_g: per100("fat"),
    fiber_g: per100("fiber"),
    sugar_g: per100("sugars"),
    saturated_fat_g: per100("saturated-fat"),
    sodium_mg: sodium === null ? null : sodium * 1000,
  };
  const name = productName(found);
  if ([label.calories, label.protein_g, label.carbs_g, label.fat_g].includes(null)) {
    return {
      ok: false,
      error: `Open Food Facts has ${name}, but not all of its calories, protein, carbs and fat. You can enter the numbers from the packet by hand.`,
    };
  }

  const servingUnit = text(found.serving_quantity_unit);
  const serving = ["", "g", "ml"].includes(servingUnit) ? amount(found.serving_quantity) : null;
  return {
    ok: true,
    product: {
      code,
      label,
      unit: servingUnit === "ml" || found.nutrition_data_per === "100ml" ? "ml" : "g",
      serving: serving && serving <= 5000 ? serving : null,
      per100: {
        name,
        quantity: "100 g",
        grams: 100,
        ...(Object.fromEntries(NUTRIENTS.map((key) => [key, label[key] ?? 0])) as Totals),
        assumption: ["From Open Food Facts", labelNote(label)].filter(Boolean).join(" · "),
      },
    },
  };
}

const UNNAMED = "This product";

/** With the brand in front, unless the name has it already. */
function productName(found: Fields): string {
  const name = text(found.product_name_en) || text(found.product_name);
  const brand = text(found.brands).split(",")[0].trim();
  const full = name.toLowerCase().includes(brand.toLowerCase()) ? name : `${brand} ${name}`;
  return full.trim().slice(0, 100) || UNNAMED;
}

export function productItem({ per100, serving, unit }: Product, grams: number): Item {
  const servings = serving && Number((grams / serving).toFixed(2));
  return {
    ...scaleItem(per100, grams),
    quantity: servings ? `${servings} ${servings === 1 ? "serving" : "servings"}` : `${grams} ${unit}`,
  };
}

/** The packet as a saved food. Null when it has no name, or numbers that can't be right and would be used again. */
export function productFood({ code, per100, label, serving }: Product): NewFood | null {
  if (per100.name === UNNAMED || caloriesLookOff(per100)) return null;
  const grams = serving ?? 100;
  const perServing = (value: number | null) => value === null ? null : Math.round(value * grams) / 100;
  const food = foodSchema.safeParse({
    name: per100.name,
    serving_name: "serving",
    serving_grams: grams,
    ...Object.fromEntries(NUTRIENTS.map((key) => [key, perServing(label[key])])),
    source: "scan",
    barcode: code,
    said: null,
  });
  return food.success ? food.data : null;
}
