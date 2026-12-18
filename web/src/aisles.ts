// Store sections, in the order they appear on the list.
export const AISLES = [
  "Produce",
  "Bakery",
  "Meat & fish",
  "Dairy & eggs",
  "Frozen",
  "Pantry",
  "Snacks",
  "Drinks",
  "Household",
  "Other",
] as const;

export type Aisle = (typeof AISLES)[number];

const KEYWORDS: Record<Exclude<Aisle, "Other">, string> = {
  Produce:
    "fruit, vegetable, veggie, apple, banana, orange, lemon, lime, grape, grapefruit, berry, strawberry, blueberry, " +
    "raspberry, blackberry, cherry, peach, pear, plum, nectarine, mango, pineapple, kiwi, melon, watermelon, " +
    "cantaloupe, avocado, tomato, potato, yam, onion, shallot, scallion, garlic, ginger, carrot, celery, lettuce, " +
    "spinach, kale, arugula, cabbage, broccoli, cauliflower, cucumber, zucchini, squash, pumpkin, pepper, jalapeno, " +
    "mushroom, corn, asparagus, green bean, pea, beet, radish, leek, eggplant, herb, basil, cilantro, parsley, mint, " +
    "dill, rosemary, thyme, salad, salad mix, sprout, clementine, mandarin, pomegranate, tofu",
  Bakery:
    "bread, bagel, bun, roll, baguette, croissant, muffin, english muffin, tortilla, pita, naan, cake, pie, donut, " +
    "doughnut, pastry, sourdough, loaf",
  "Meat & fish":
    "meat, chicken, beef, pork, turkey, ham, bacon, sausage, steak, lamb, ground beef, hot dog, brat, bratwurst, " +
    "salami, pepperoni, deli meat, lunch meat, fish, salmon, tilapia, cod, shrimp, crab, hamburger, rib, meatball",
  "Dairy & eggs":
    "milk, oat milk, almond milk, egg, butter, cheese, cream cheese, cottage cheese, sour cream, cream, creamer, " +
    "half and half, yogurt, yoghurt, cheddar, mozzarella, parmesan, feta, margarine, kefir",
  Frozen: "frozen, ice cream, popsicle, ice, waffle, pizza, tater tot, sorbet",
  Pantry:
    "rice, pasta, spaghetti, macaroni, mac and cheese, noodle, flour, sugar, salt, salt and pepper, black pepper, " +
    "spice, seasoning, cinnamon, cumin, paprika, vanilla, oil, vinegar, cereal, oatmeal, oat, granola, pancake mix, " +
    "syrup, honey, jam, jelly, peanut butter, almond butter, soup, broth, stock, bean, lentil, chickpea, sauce, " +
    "salsa, ketchup, mustard, mayo, mayonnaise, dressing, pickle, olive, canned, tuna, tomato paste, baking soda, " +
    "baking powder, yeast, breadcrumb, bread crumb, coconut milk, quinoa, ramen, applesauce, taco shell, raisin",
  Snacks:
    "snack, chip, cracker, cookie, candy, chocolate, popcorn, pretzel, nut, almond, cashew, peanut, walnut, pecan, " +
    "granola bar, protein bar, trail mix, gum, jerky, hummus",
  Drinks:
    "drink, water, juice, soda, pop, coke, pepsi, coffee, tea, beer, wine, seltzer, sparkling water, lemonade, " +
    "kombucha, gatorade, cider, hot chocolate, ginger ale",
  Household:
    "toilet paper, paper towel, tissue, napkin, paper plate, soap, dish soap, detergent, bleach, cleaner, sponge, " +
    "trash bag, garbage bag, ziploc, foil, aluminum foil, plastic wrap, parchment paper, shampoo, conditioner, " +
    "toothpaste, toothbrush, floss, deodorant, lotion, razor, battery, light bulb, candle, diaper, wipe, " +
    "dog food, cat food, cat litter, litter, vitamin, medicine, ibuprofen, sunscreen, band aid, coffee filter",
};

/** Reduces singular and plural spellings of a word to the same form. */
function stem(word: string): string {
  return word
    .replace(/(ies|ie|y)$/, "y")
    .replace(/(ch|sh|ss|x|o)es$/, "$1")
    .replace(/([^s])s$/, "$1");
}

function words(text: string): string[] {
  return (text.toLowerCase().replace(/['’]/g, "").match(/\p{L}+/gu) ?? []).map(
    stem,
  );
}

const LOOKUP = new Map<string, Aisle>();
for (const [aisle, list] of Object.entries(KEYWORDS)) {
  for (const keyword of list.split(", ")) {
    LOOKUP.set(words(keyword).join(" "), aisle as Aisle);
  }
}

/**
 * Guesses the section from an item's name. The last word usually says what a
 * thing is ("orange juice", "chicken broth"), so the match ending latest wins,
 * and longer phrases beat shorter ones.
 */
export function guessAisle(name: string): Aisle {
  const w = words(name);
  if (w.includes("frozen")) return "Frozen";
  if (w.includes("canned")) return "Pantry";
  for (let end = w.length; end > 0; end--) {
    for (let start = Math.max(0, end - 4); start < end; start++) {
      const aisle = LOOKUP.get(w.slice(start, end).join(" "));
      if (aisle) return aisle;
    }
  }
  return "Other";
}

export function isAisle(value: string | undefined): value is Aisle {
  return (AISLES as readonly (string | undefined)[]).includes(value);
}
