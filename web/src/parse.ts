export interface ParsedItem {
  /** What to put on the list, with amounts and prep notes trimmed off. */
  name: string;
  /** The line it came from. */
  source: string;
  /** False when it looks more like a sentence than an item. */
  likely: boolean;
}

const NUMBER = String.raw`(?:\d+\s*[½⅓⅔¼¾⅛⅜⅝⅞]|\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?|[½⅓⅔¼¾⅛⅜⅝⅞])`;
const UNIT =
  "(?:(?:cup|tablespoon|teaspoon|tbsp|tbs|tsp|ounce|oz|pound|lb|gram|kilogram|kg|milliliter|millilitre|ml|liter|litre|" +
  "pint|pt|quart|qt|gallon|gal|clove|handful|sprig|stalk|stick|slice|piece|jar|package|pkg|packet|pack|bag|" +
  "bottle|head|carton|container|tub|inch|can|tin)s?|pinch(?:es)?|dash(?:es)?|bunch(?:es)?|box(?:es)?|loaf|loaves|" +
  "dozen|fluid|fl|c|g|l|x)";
const SIZE = "(?:extra[- ]large|large|medium|small|big|heaping|level|scant|few|couple)";
const PREP =
  "(?:finely|freshly|roughly|coarsely|thinly|thickly|lightly|chopped|diced|minced|sliced|grated|shredded|peeled|" +
  "melted|softened|beaten|cubed|halved|quartered|trimmed|rinsed|drained|packed|cooked|uncooked|toasted|divided|" +
  "optional|boneless|skinless|ripe|fresh|cored|seeded|pitted|crumbled|washed)";

const BULLET = /^\s*(?:(?:[-–—*•·▢☐☑✓✔◦○●]+|\[[ xX]?\]|\d+[.)](?=\s))\s*)+/;
// The lookahead keeps names such as "7-Up" and "2% milk" whole.
const AMOUNT = new RegExp(
  `^(?:about\\s+)?${NUMBER}(?:\\s*(?:-|–|to)\\s*${NUMBER})?(?=\\s|$|-?${UNIT}\\b)[\\s-]*`,
  "i",
);
const ARTICLE = new RegExp(`^an?\\s+(?=(?:${SIZE}|${UNIT})\\b)`, "i");
const LEADING_UNIT = new RegExp(`^${UNIT}\\b\\.?(?:\\s+of\\b)?\\s+`, "i");
const LEADING_SIZE = new RegExp(`^${SIZE}\\s+`, "i");
const LEADING_PREP = new RegExp(`^(?:${PREP}(?:\\s+and)?)(?:\\s+|$)`, "i");
const TRAILING_PREP = new RegExp(`\\s+(?:and\\s+)?${PREP}$`, "i");
const TRAILING_NOTE =
  /\s*\b(?:to taste|as needed|if needed|if desired|at room temperature|plus (?:more|extra)\b.*|for (?:the|serving|garnish|garnishing|frying|greasing|dusting|brushing|topping|drizzling)\b.*)$/i;

const HEADING =
  /^(?:(?:my |our )?(?:ingredients?|shopping list|grocery list|groceries)|(?:serves|servings|yield|makes|prep time|cook time|total time)\b.*)$/i;
const STEPS = /^(?:directions?|instructions?|method|steps|preparation)\b[^a-z]*$/i;

function startsWithAmount(text: string): boolean {
  return AMOUNT.test(text) || ARTICLE.test(text);
}

/** Trims one item down to its name; empty if nothing but notes is left. */
function cleanName(text: string): string {
  let name = text.trim();
  let measured = false;
  let canned = false;

  // "1 14-ounce can", "2 large cloves", "a small bunch of": peel off amounts,
  // units and sizes until none are left.
  for (let before = ""; before !== name; ) {
    before = name;
    if (startsWithAmount(name)) {
      measured = true;
      name = name.replace(AMOUNT, "").replace(ARTICLE, "");
    }
    if (measured) {
      canned ||= /^(?:can|tin)s?\b/i.test(name) && LEADING_UNIT.test(name);
      name = name.replace(LEADING_UNIT, "").replace(LEADING_SIZE, "");
    }
    name = name.replace(LEADING_PREP, "");
  }
  for (let before = ""; before !== name; ) {
    before = name;
    name = name.replace(TRAILING_NOTE, "").replace(TRAILING_PREP, "");
  }
  name = name.replace(/^of\s+/i, "").replace(/[\s.;:,]+$/, "").trim();
  if (canned && name !== "" && !/^canned\b/i.test(name)) {
    name = `canned ${name}`;
  }
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Turns one line into item names. */
function parseLine(line: string): string[] {
  const parts = line
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .split(/[,;]\s+/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
  if (parts.length === 0) {
    return [];
  }
  // "1 onion, finely chopped" is one item with a note, but "milk, eggs" and
  // "2 onions, 3 carrots" are several.
  const isOneItem =
    startsWithAmount(parts[0]) && !parts.slice(1).some(startsWithAmount);
  const names = parts.map(cleanName).filter((name) => name !== "");
  return isOneItem ? names.slice(0, 1) : names;
}

/** Finds grocery items in a pasted shopping list or recipe. */
export function parseList(text: string): ParsedItem[] {
  const found = new Map<string, ParsedItem>();
  for (const raw of text.split(/\r?\n/)) {
    const source = raw.replace(BULLET, "").trim();
    if (STEPS.test(source)) {
      break;
    }
    if (source === "" || source.endsWith(":") || HEADING.test(source)) {
      continue;
    }
    for (const name of parseLine(source)) {
      const key = name.toLowerCase();
      if (/\p{L}/u.test(name) && !found.has(key)) {
        found.set(key, { name, source, likely: name.split(" ").length <= 6 });
      }
    }
  }
  return [...found.values()];
}
