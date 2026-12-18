import assert from "node:assert/strict";
import test from "node:test";
import { parseList } from "../public/parse.js";

const names = (text) => parseList(text).map((item) => item.name);

const lines = {
  milk: ["Milk"],
  "- [ ] Eggs": ["Eggs"],
  "• paper towels": ["Paper towels"],
  "1. Bread": ["Bread"],
  "milk, eggs, bread": ["Milk", "Eggs", "Bread"],
  "2 onions, 3 carrots": ["Onions", "Carrots"],
  "2 cups chopped onions": ["Onions"],
  "1 onion, finely chopped": ["Onion"],
  "3 cloves garlic, minced": ["Garlic"],
  "1 1/2 lbs. ground beef": ["Ground beef"],
  "1½ cups all-purpose flour": ["All-purpose flour"],
  "½ tsp salt": ["Salt"],
  "500g spaghetti": ["Spaghetti"],
  "2-3 tablespoons olive oil, plus more for drizzling": ["Olive oil"],
  "1 (14 oz) can diced tomatoes": ["Canned tomatoes"],
  "1 14-ounce can black beans, rinsed and drained": ["Canned black beans"],
  "2 lbs boneless, skinless chicken thighs": ["Chicken thighs"],
  "a pinch of salt": ["Salt"],
  "a small bunch of fresh cilantro": ["Cilantro"],
  "Salt and pepper to taste": ["Salt and pepper"],
  "4 tbsp unsalted butter, melted": ["Unsalted butter"],
  "1 head of lettuce": ["Lettuce"],
  "6 eggs": ["Eggs"],
  "2% milk": ["2% milk"],
  "7-Up": ["7-Up"],
  "half and half": ["Half and half"],
  "Canned corn": ["Canned corn"],
  "2 cloves": ["Cloves"],
  Apples: ["Apples"],
  "Grapes": ["Grapes"],
  "Cheddar cheese": ["Cheddar cheese"],
};

for (const [line, want] of Object.entries(lines)) {
  test(`"${line}"`, () => assert.deepEqual(names(line), want));
}

test("a recipe keeps its ingredients and skips the rest", () => {
  const recipe = `Ingredients
Serves 4

For the sauce:
2 tbsp olive oil
1 onion, diced
1 Onion

Directions
1. Heat the oil in a pan.
2. Add the onion.`;
  assert.deepEqual(names(recipe), ["Olive oil", "Onion"]);
});

test("sentences are flagged as unlikely", () => {
  const [item] = parseList("Cook the pasta until it is just tender then drain");
  assert.equal(item.likely, false);
});

test("nothing to find", () => assert.deepEqual(names(" \n---\n12\n"), []));
