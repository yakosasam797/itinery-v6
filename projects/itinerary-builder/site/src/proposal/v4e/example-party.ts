import type { Traveller } from "../l-types";

/**
 * V4 · E: the designer's two-family party, shared by the "Edge cases" proposal and the four customer
 * template examples so every E example has the same families and ages.
 * The agency records family names only, never each traveller's name: travellers have no name and are labelled by
 * category and age (`traveller-labels.ts`). Maya's family: 2 adults, and children of 13, 9 and 4. Arjun's family:
 * 3 adults (one is 68), a child of 7 and an infant of 1. The 13-year-old is saved as a child; the occupancy engine
 * prices them as an adult (12+). Ids keep the designer's names so room plans stay readable in code.
 */
const person = (id: string, category: Traveller["category"], age: number, familyId: string, needs = ""): Traveller =>
  ({ id, name: "", category, age, needs, familyId });

export function twoFamilyTravellers(): Traveller[] {
  return [
    person("edge-maya", "Adult", 41, "maya"),
    person("edge-rohan", "Adult", 43, "maya"),
    person("edge-isha", "Child", 13, "maya"),
    person("edge-kabir", "Child", 9, "maya"),
    person("edge-tara", "Child", 4, "maya", "Shares a bed with the older children."),
    person("edge-arjun", "Adult", 39, "arjun"),
    person("edge-neha", "Adult", 37, "arjun"),
    person("edge-vikram", "Adult", 68, "arjun", "Prefers a quiet room of their own when possible."),
    person("edge-riya", "Child", 7, "arjun"),
    person("edge-ved", "Infant", 1, "arjun", "Cot requested."),
  ];
}

export const twoFamilies = [
  { id: "maya", name: "Maya's family", payerTravellerId: "edge-maya" },
  { id: "arjun", name: "Arjun's family", payerTravellerId: "edge-arjun" },
];
