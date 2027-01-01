import { addDays } from "./dates";
import { scaleItem } from "./nutrition";
import type { Item, MealInput, MealType } from "./schemas";

/**
 * Reads everyday meals such as "200g rice, 1 katori dal and 2 eggs" without AI.
 * quickLog only answers when it can account for every word. For a word it doesn't know, or
 * a text that can be read two ways, splitLog picks out the foods it's sure of, and Gemini gets the rest.
 */

/** A food whose numbers are already known, from the person's own meals or the starter list. The starter list is stored in this form. */
export type KnownFood = {
  /** From foodKey. One food can go by several names. */
  keys: string[];
  /** Any weight. Other weights are scaled from it. */
  item: Item;
  /** Edible grams in one of each unit. "piece" is what a bare count means, as in "2 eggs". */
  units: Record<string, number>;
  /** Used when no amount is given. */
  usual: { count: number; unit: string } | { grams: number; quantity: string };
  /** Shown with the food, so it's clear where the numbers come from. */
  note: string;
};

export type FoodIndex = { foods: Map<string, KnownFood>; words: Set<string> };

/** From { word: "spelling spelling" } to each spelling with its word. */
const spellings = (words: Record<string, string>) =>
  new Map(Object.entries(words).flatMap(([word, all]) => all.split(" ").map((spelling) => [spelling, word] as const)));

const UNITS = spellings(
  {
    g: "g gm gms gram grams gr",
    kg: "kg kgs kilo",
    ml: "ml mls",
    katori: "katori katoris",
    bowl: "bowl bowls",
    plate: "plate plates",
    cup: "cup cups",
    glass: "glass glasses",
    tbsp: "tbsp tablespoon tablespoons",
    tsp: "tsp teaspoon teaspoons",
    spoon: "spoon spoons",
    piece: "piece pieces pc pcs",
    slice: "slice slices",
    scoop: "scoop scoops",
    handful: "handful handfuls",
    packet: "packet packets pack packs",
    serving: "serving servings portion portions",
  }
);

const NUMBERS = new Map(
  Object.entries({
    a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    half: 0.5, quarter: 0.25,
  })
);

const MEALS = new Map<string, MealType>([
  ["breakfast", "breakfast"], ["lunch", "lunch"], ["dinner", "dinner"], ["supper", "dinner"], ["snack", "snack"], ["snacks", "snack"],
]);

const SAME_WORD = spellings(
  {
    dal: "daal dhal dahl",
    roti: "chapati chapathi chappati phulka fulka chapatti chappatti",
    rice: "chawal bhaat bhat",
    egg: "anda ande",
    potato: "aloo alu",
    curd: "dahi yogurt yoghurt",
    milk: "doodh",
    chicken: "murgh murgi",
    sabzi: "sabji subji subzi",
    cabbage: "pattagobhi pattagobi",
    bhindi: "okra",
    banana: "kela",
    onion: "pyaz pyaaz",
    tomato: "tamatar",
    cucumber: "kheera",
    puri: "poori",
    paratha: "parotha parota",
    pakoda: "pakora pakore pakode bhajiya bhajia bhajji",
    bhatura: "bhature bhatoora",
    falooda: "faluda",
    chai: "tea",
    omelet: "omelette omlette omlet",
    biryani: "biriyani briyani",
    ladoo: "laddu laddoo",
    butter: "makhan",
    carrot: "gajar",
    coconut: "nariyal",
    mango: "aam",
    papaya: "papita",
    grape: "angoor",
    guava: "amrood",
    pomegranate: "anar anaar",
    watermelon: "tarbooz",
    raw: "uncooked kaccha kacha",
    boiled: "ubla uble",
    matar: "pea mutter muttar mattar",
    cauliflower: "gobi gobhi phoolgobi phoolgobhi",
    chole: "chhole choley",
    chana: "channa",
    toor: "tur arhar tuvar",
    moong: "mung",
    masoor: "masur",
    suji: "sooji rava semolina",
    dalia: "daliya",
    soybean: "soyabean",
    palak: "spinach",
    baingan: "brinjal eggplant aubergine",
    radish: "mooli muli",
    beetroot: "beet chukandar",
    corn: "makka bhutta",
    mushroom: "khumb",
    garlic: "lahsun lehsun",
    ginger: "adrak",
    bonein: "boned bone",
  }
);

/** Words that change nothing. "Cooked" is what every number assumes unless the text says raw. */
const FILLER = new Set(
  "i we ate eat eaten had have having took my of the for in at today just also then about around approx cooked plain".split(" ")
);

const tidy = (text: string) =>
  text
    .toLowerCase()
    .replace(/\b(?:without|no) bones?\b|\bbone[- ]less\b/g, " boneless ")
    .replace(/\bwith (?:the )?bones?\b|\bbone[- ]?in\b/g, " bonein ")
    // Curry cut is always sold with the bone.
    .replace(/\bcurry[- ]cut\b(?: (?:boned|bonein))?/g, " bonein ")
    .replace(/\b(?:patta|band) gob(?:h)?i\b/g, " cabbage ")
    .replace(/\bph(?:oo|u)l gobh?i\b/g, " cauliflower ")
    // "Dried peas" are dry peas, but dried fruit is raisins and dates, and dry fruit is mostly nuts.
    .replace(/\bdried (?!fruits?\b)/g, " dry ")
    // One dish, where "with" would otherwise split it into two foods. Chai has both counted already.
    .replace(/\bpav (?:with|and|&) bhaji\b/g, " pav bhaji ")
    .replace(/\b(tea|chai) with (?:milk and sugar|sugar and milk|milk|sugar)\b/g, " $1 ")
    .replace(/["'’!?()~:-]/g, " ");

function singular(word: string): string {
  if (word.length < 4 || /(?:ss|us)$/.test(word)) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.endsWith("oes")) return word.slice(0, -2);
  return word.endsWith("s") ? word.slice(0, -1) : word;
}

const sameWord = (word: string) => SAME_WORD.get(word) ?? SAME_WORD.get(singular(word)) ?? singular(word);
const joinKey = (words: string[]) => [...new Set(words)].sort().join(" ");

/** The same for "Daal", "dal" and "the dal". Word order doesn't matter. Pass known words to also fix typos. */
export function foodKey(name: string, known: Set<string> = new Set()): string {
  const words = tidy(name).split(/[^\p{L}\p{N}%]+/u).filter((word) => word && !FILLER.has(word));
  return joinKey(words.map((word) => fixTypo(sameWord(word), known)));
}

export function indexFoods(list: KnownFood[]): FoodIndex {
  const foods = new Map(list.flatMap((food) => food.keys.map((key) => [key, food] as const)));
  return { foods, words: new Set([...foods.keys()].flatMap((key) => key.split(" "))) };
}

/** Edits to get from a to b, where swapping two neighbouring letters is one edit. */
function edits(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Short words are left alone: "pear" and "peas" are one letter apart and both food. */
function fixTypo(word: string, known: Set<string>): string {
  if (known.has(word) || word.length < 5) return word;
  let fixed = fixedTypos.get(known);
  if (!fixed) fixedTypos.set(known, (fixed = new Map()));
  let answer = fixed.get(word);
  if (answer === undefined) fixed.set(word, (answer = closestWord(word, known)));
  return answer;
}

/** The same words come up in meal after meal, and each search goes through every known word. */
const fixedTypos = new WeakMap<Set<string>, Map<string, string>>();

function closestWord(word: string, known: Set<string>): string {
  const allowed = word.length < 7 ? 1 : 2;
  const close = [...known]
    .filter((other) => other.length >= 5 && other[0] === word[0] && Math.abs(other.length - word.length) <= allowed)
    .map((other) => ({ other, distance: edits(word, other) }))
    .filter(({ distance }) => distance <= allowed)
    .sort((a, b) => a.distance - b.distance);
  const isClear = close.length === 1 || (close.length > 1 && close[0].distance < close[1].distance);
  return isClear ? close[0].other : word;
}

type Token = { number: number } | { unit: string } | { word: string };
type Amount = { count: number; unit: string };
type Entry = { food: KnownFood; key: string; amount: Amount | null };

const NUMBER = /^\d+(?:\.\d+)?$/;

function readNumbers(text: string): string {
  return text
    .replace(/½/g, " 1/2").replace(/¼/g, " 1/4").replace(/¾/g, " 3/4")
    .replace(/(?:(\d+) +)?\b(\d)\/([2-9])\b/g, (_, whole, top, bottom) => ` ${Number(whole ?? 0) + top / bottom} `)
    .replace(/\b(\d+|one|two|three) and (?:a )?half\b/g, (_, whole) => ` ${(NUMBERS.get(whole) ?? Number(whole)) + 0.5} `)
    .replace(/\bhalf an? /g, "half ")
    // "200g" is a number and a unit. "7up" is neither.
    .replace(/(\d)([a-z]+)\b/g, (all, digit, letters) => (UNITS.has(letters) ? `${digit} ${letters}` : all));
}

const toToken = (raw: string, known: Set<string>): Token => {
  if (NUMBER.test(raw)) return { number: Number(raw) };
  const number = NUMBERS.get(raw);
  if (number) return { number };
  const unit = UNITS.get(raw);
  if (unit) return { unit };
  return { word: fixTypo(sameWord(raw), known) };
};

function amountAt(tokens: Token[], at: number): { amount: Amount; next: number } | null {
  const token = tokens[at];
  if (!token || "word" in token) return null;
  if ("unit" in token) return { amount: { count: 1, unit: token.unit }, next: at + 1 };
  const after = tokens[at + 1];
  if (after && "unit" in after) return { amount: { count: token.number, unit: after.unit }, next: at + 2 };
  return { amount: { count: token.number, unit: "piece" }, next: at + 1 };
}

const gramsOf = ({ units }: KnownFood, { count, unit }: Amount): number | undefined => {
  const each = unit === "kg" ? units.g && units.g * 1000 : units[unit];
  return each && each * count;
};

/** Every way to read the tokens as foods with amounts, before or after the food. */
function readings(tokens: Token[], index: FoodIndex, at = 0, afterFood = false): Entry[][] {
  if (at === tokens.length) return [[]];
  const before = amountAt(tokens, at);
  // Two foods in a row with nothing between them may be one dish, such as "butter chicken".
  if (!before && afterFood) return [];

  const found: Entry[][] = [];
  const start = before?.next ?? at;
  const words: string[] = [];
  for (let end = start; end < tokens.length; end++) {
    const token = tokens[end];
    if (!("word" in token)) break;
    words.push(token.word);
    const key = joinKey(words);
    const food = index.foods.get(key);
    if (!food) continue;
    const add = (amount: Amount | null, next: number, endsWithFood: boolean) => {
      if (amount && !gramsOf(food, amount)) return;
      for (const rest of readings(tokens, index, next, endsWithFood)) found.push([{ food, key, amount }, ...rest]);
    };
    add(before?.amount ?? null, end + 1, true);
    const after = before ? null : amountAt(tokens, end + 1);
    if (after) add(after.amount, after.next, false);
  }
  return found;
}

const round1 = (value: number) => Math.round(value * 10) / 10;
const describe = ({ count, unit }: Amount) =>
  unit === "piece" ? `${round1(count)} ${count === 1 ? "piece" : "pieces"}` : `${+count.toFixed(2)} ${unit}`;

function toItem({ food, key, amount }: Entry): Item | null {
  const usual = "grams" in food.usual ? food.usual : { grams: gramsOf(food, food.usual), quantity: describe(food.usual) };
  const grams = amount ? gramsOf(food, amount) : usual.grams;
  if (!grams || grams > 5000) return null;
  return {
    ...scaleItem(food.item, round1(grams)),
    quantity: amount ? describe(amount) : usual.quantity,
    said: key,
    assumption: amount ? food.note : `${food.note}. No amount given, so ${"grams" in food.usual ? "the last one is used" : "one serving is used"}`,
  };
}

/** What a text says. The meal and the day are null when it doesn't name them. */
type Reading = { items: Item[]; meal_type: MealType | null; eaten_on: string | null };

/** Null when there is a word it can't account for. */
function readText(text: string, index: FoodIndex, today: string): Reading | null {
  const meals = new Set<MealType>();
  let eaten_on: string | null = null;
  const items: Item[] = [];

  for (const part of readNumbers(tidy(text)).split(/[,;+&\n]|\.(?!\d)|\b(?:and|with|plus)\b/)) {
    const tokens: Token[] = [];
    for (const raw of part.split(/\s+/)) {
      if (!raw || FILLER.has(raw)) continue;
      const meal = MEALS.get(raw);
      if (meal) meals.add(meal);
      else if (raw === "yesterday") eaten_on = addDays(today, -1);
      else tokens.push(toToken(raw, index.words));
    }
    if (tokens.length === 0) continue;
    if (tokens.length > 24) return null;
    const found = readings(tokens, index);
    if (found.length !== 1) return null;
    for (const entry of found[0]) {
      const item = toItem(entry);
      if (!item) return null;
      items.push(item);
    }
  }

  return meals.size > 1 ? null : { items, meal_type: [...meals][0] ?? null, eaten_on };
}

type Now = { today: string; mealType: MealType };

/** The meal described, ready to save, or null when it takes AI to understand it. */
export function quickLog(text: string, index: FoodIndex, { today, mealType }: Now): MealInput | null {
  const read = readText(text, index, today);
  if (!read || read.items.length === 0 || read.items.length > 60) return null;
  return {
    title: read.items.map((item) => item.name).join(", ").slice(0, 200),
    raw_text: text.trim(),
    meal_type: read.meal_type ?? mealType,
    eaten_on: read.eaten_on ?? today,
    items: read.items,
  };
}

/** The foods in a text that are known, and the rest of it in the person's own words. */
export type SplitLog = Reading & { rest: string };

/** Not inside brackets, in "1,000" or in "one and a half". */
const SEPARATOR =
  /((?:\n|;|\+|&|(?<!\d),|,(?!\d)|\.(?!\d)|\b(?:and|with|plus)\b(?!\s+(?:an?\s+)?half\b))(?![^()]*\)))/i;
/** These can be about more than the food next to them, so the text is only understood as a whole. */
const ABOUT_ALL =
  /\b(?:morning|afternoon|evening|night|tonight|noon|midnight|brunch|tiffin|(?:mon|tues|wednes|thurs|fri|satur|sun)?day|then|later|before|after|last|ago|each|both|all|every|everything|total|same|rest|half of|shared?|split|\d+ ?[ap]m)\b/i;
/** Says more about the food before it, as in "2 eggs, no oil". */
const ABOUT_LAST = /^\s*(?:no|not|without|but|except|only|extra|less|on|in|of|from)\b/i;
/** What follows can be what the food is made of, as in "salad with cucumber, tomato". */
const LISTS_PARTS = /\bwith\b|(?<!breakfast|lunch|dinner|supper|snacks?):/i;

const isAmount = (word: string) => NUMBER.test(word) || NUMBERS.has(word) || UNITS.has(word);

/**
 * Separates the known foods from the ones that need AI. Null when there's nothing to gain, or when taking the
 * text apart could change what it means. "Mac and cheese" is one dish and "sandwich with cheese" has its cheese
 * counted, so "and" only separates foods when an amount follows, and "with" never does.
 */
export function splitLog(text: string, index: FoodIndex, today: string): SplitLog | null {
  if (ABOUT_ALL.test(text)) return null;
  const meals = tidy(text).split(/[^\p{L}]+/u).flatMap((word) => MEALS.get(word) ?? []);
  if (new Set(meals).size > 1) return null;

  // Parts and the separators between them take turns.
  const [first, ...others] = text.split(SEPARATOR);
  const groups = [first];
  for (let i = 0; i < others.length; i += 2) {
    const [separator, part] = [others[i], others[i + 1]];
    const words = wordsOf(part);
    const group = groups[groups.length - 1];
    const isApart = /^with$/i.test(separator)
      ? false
      : /^(?:and|plus|[&+])$/i.test(separator)
        ? words.length > 0 && isAmount(words[0])
        : words.some(isAmount) || !LISTS_PARTS.test(group) || readText(group, index, today) !== null;
    if (isApart && !ABOUT_LAST.test(part)) groups.push(part);
    else groups[groups.length - 1] += separator + part;
  }

  const known: Reading = { items: [], meal_type: null, eaten_on: null };
  const rest: string[] = [];
  for (const group of groups) {
    const words = wordsOf(group);
    // An amount on its own, as in "rice, 200g". It belongs to one of its neighbours.
    if (words.length > 0 && words.every(isAmount)) return null;
    const read = readText(group, index, today);
    if (!read) {
      rest.push(group.trim());
      continue;
    }
    known.items.push(...read.items);
    known.meal_type ??= read.meal_type;
    known.eaten_on ??= read.eaten_on;
  }
  if (known.items.length === 0 || rest.length === 0) return null;
  return { ...known, rest: rest.join(", ") };
}

const wordsOf = (part: string) =>
  readNumbers(tidy(part)).split(/[^\p{L}\p{N}.%]+/u).filter((word) => word && !FILLER.has(word) && !MEALS.has(word));

/** Puts the known foods back with the meals AI read from the rest. With more than one meal, they go in the first. */
export function joinLog(known: SplitLog, [first, ...others]: MealInput[], text: string, { today, mealType }: Now): MealInput[] {
  const raw_text = text.trim();
  return [
    {
      title: [...known.items.map((item) => item.name), ...(first ? [first.title] : [])].join(", ").slice(0, 200),
      raw_text,
      meal_type: known.meal_type ?? first?.meal_type ?? mealType,
      eaten_on: known.eaten_on ?? first?.eaten_on ?? today,
      items: [...known.items, ...(first?.items ?? [])],
    },
    ...others.map((meal) => ({ ...meal, raw_text })),
  ];
}

/** Reads the amount of a logged item, such as "2 eggs" or "1 katori". Null when there isn't exactly one. */
export function readQuantity(quantity: string): Amount | null {
  const tokens = readNumbers(tidy(quantity)).split(/[\s,]+/).filter(Boolean).map((raw) => toToken(raw, new Set()));
  const numbers = tokens.flatMap((token) => ("number" in token ? [token.number] : []));
  const units = tokens.flatMap((token) => ("unit" in token ? [token.unit] : []));
  if (numbers.length !== 1 || numbers[0] <= 0 || units.length > 1) return null;
  return { count: numbers[0], unit: units[0] ?? "piece" };
}
