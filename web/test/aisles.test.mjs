import assert from "node:assert/strict";
import test from "node:test";
import { guessAisle } from "../public/aisles.js";

const cases = {
  Bananas: "Produce",
  "cherry tomatoes": "Produce",
  Potatoes: "Produce",
  "potato chips": "Snacks",
  "Chicken thighs": "Meat & fish",
  "chicken broth": "Pantry",
  "2 lbs ground beef": "Meat & fish",
  "Orange juice": "Drinks",
  "peanut butter": "Pantry",
  Butter: "Dairy & eggs",
  Eggs: "Dairy & eggs",
  "ice cream": "Frozen",
  "frozen peas": "Frozen",
  "canned corn": "Pantry",
  cookies: "Snacks",
  Strawberries: "Produce",
  "toilet paper": "Household",
  "dog food": "Household",
  Bread: "Bakery",
  "birthday card": "Other",
};

for (const [name, want] of Object.entries(cases)) {
  test(`${name} goes in ${want}`, () => assert.equal(guessAisle(name), want));
}
