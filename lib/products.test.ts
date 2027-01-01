import { describe, expect, it } from "vitest";
import { caloriesLookOff } from "./nutrition";
import { productFood, productItem, readBarcode, toProduct, type Product } from "./products";

describe("readBarcode", () => {
  it("takes the number from a striped barcode", () => {
    expect(readBarcode("8901058851298")).toBe("8901058851298");
    expect(readBarcode("049000006346")).toBe("049000006346");
    expect(readBarcode(" 8901058 851298 ")).toBe("8901058851298");
  });
  it("takes the number from a GS1 QR code", () => {
    expect(readBarcode("https://id.gs1.org/01/08901058851298")).toBe("8901058851298");
    expect(readBarcode("https://brand.example/gtin/8901058851298?lot=12")).toBe("8901058851298");
    expect(readBarcode("https://id.gs1.org/01/08901058851298/10/ABC123")).toBe("8901058851298");
    expect(readBarcode("(01)08901058851298(17)270131")).toBe("8901058851298");
    expect(readBarcode("010890105885129817270131")).toBe("8901058851298");
  });
  it("refuses a mistyped number and anything else", () => {
    for (const text of ["8901058851299", "890105885129", "0000000000000", "", "https://example.com", "upi://pay?pa=shop@bank", "12345"]) {
      expect(readBarcode(text)).toBeNull();
    }
  });
});

// As Open Food Facts returned them in December 2026.
const maggi = {
  product: {
    product_name: "Maggi Noodles Masala 70Grm Pc",
    brands: "Maggi",
    serving_quantity: 70,
    serving_quantity_unit: "g",
    nutrition_data_per: "100g",
    nutriments: {
      "energy-kcal_100g": 437,
      energy_100g: 1545.4,
      proteins_100g: 10.4,
      carbohydrates_100g: 44.5,
      fat_100g: 15.7,
      fiber_100g: 3.9,
      sugars_100g: 5,
      "saturated-fat_100g": 6.8,
      sodium_100g: 1.2322,
    },
  },
};
const change = (product: object, nutriments: object = {}) => ({
  product: { ...maggi.product, ...product, nutriments: { ...maggi.product.nutriments, ...nutriments } },
});
const read = (body: unknown): Product => {
  const result = toProduct("8901058851298", body);
  if (!result.ok) throw new Error(result.error);
  return result.product;
};

describe("toProduct", () => {
  it("reads the label, with sodium in milligrams", () => {
    const { per100, serving, unit } = read(maggi);
    expect({ serving, unit }).toEqual({ serving: 70, unit: "g" });
    expect(per100).toMatchObject({ calories: 437, protein_g: 10.4, sodium_mg: 1232.2, assumption: "From Open Food Facts" });
  });
  it("puts the brand first unless the name has it", () => {
    expect(read(maggi).per100.name).toBe("Maggi Noodles Masala 70Grm Pc");
    expect(read(change({ product_name: "Aloo Sev", brands: "Balaji, Balaji Wafers" })).per100.name).toBe("Balaji Aloo Sev");
  });
  it("works calories out from kilojoules, and reads numbers sent as text", () => {
    expect(read(change({}, { "energy-kcal_100g": undefined, energy_100g: "418.4" })).per100.calories).toBeCloseTo(100);
  });
  it("says what the label leaves out", () => {
    const { per100 } = read(change({}, { fiber_100g: null, sodium_100g: "" }));
    expect(per100).toMatchObject({ fiber_g: 0, sodium_mg: 0 });
    expect(per100.assumption).toBe("From Open Food Facts · The label doesn't give fiber or sodium");
  });
  it("refuses a product without its macros, or one that isn't there", () => {
    expect(toProduct("1", change({}, { proteins_100g: undefined }))).toMatchObject({ ok: false });
    expect(toProduct("1", { status: 0 })).toMatchObject({ ok: false });
    expect(toProduct("1", null)).toMatchObject({ ok: false });
  });
  it("lets impossible calories be flagged, as for Parle-G", () => {
    const wrong = { "energy-kcal_100g": 3.4, proteins_100g: 6.9, carbohydrates_100g: 77.3, fat_100g: 13 };
    expect(caloriesLookOff(read(change({}, wrong)).per100)).toBe(true);
  });
});

describe("productFood", () => {
  it("is one serving, and keeps what the packet leaves out empty", () => {
    const kcal = { "energy-kcal_100g": 361 };
    expect(productFood(read(change({}, { ...kcal, fiber_100g: null })))).toMatchObject({
      name: "Maggi Noodles Masala 70Grm Pc", serving_name: "serving", serving_grams: 70, calories: 252.7, fiber_g: null,
      source: "scan", barcode: "8901058851298",
    });
    expect(productFood(read(change({ serving_quantity: null }, kcal)))).toMatchObject({ serving_grams: 100, calories: 361 });
  });
  it("isn't kept with impossible numbers or without a name", () => {
    expect(productFood(read(change({}, { "energy-kcal_100g": 3.4 })))).toBeNull();
    expect(productFood(read(change({ product_name: "", brands: "" })))).toBeNull();
  });
});

describe("productItem", () => {
  it("scales to what was eaten and counts servings", () => {
    expect(productItem(read(maggi), 70)).toMatchObject({ grams: 70, calories: 305.9, quantity: "1 serving" });
    expect(productItem(read(maggi), 105)).toMatchObject({ calories: 458.9, quantity: "1.5 servings" });
  });
  it("uses the weight when the serving isn't known", () => {
    expect(productItem(read(change({ serving_quantity: null })), 30)).toMatchObject({ grams: 30, quantity: "30 g" });
    expect(productItem(read(change({ serving_quantity: 0, nutrition_data_per: "100ml" })), 200).quantity).toBe("200 ml");
  });
});
