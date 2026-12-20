import { queries, type TravelQuery } from "./direction-model";

export const queryStorageKey = "parya.queries.l.v1";
export const queryStages = [
  "Unassigned",
  "New",
  "Quoting",
  "Negotiation",
  "Won",
] as const;
export type QueryStage = (typeof queryStages)[number];
export const queryCategories = [
  { id: "Trip", label: "Trip", icon: "route" },
  { id: "Flight", label: "Flight", icon: "plane" },
  { id: "Stay", label: "Accommodation", icon: "bed" },
  { id: "Visa", label: "Visa", icon: "passport" },
  { id: "Ferry", label: "Cruise", icon: "ship" },
  { id: "Transfer", label: "Transport", icon: "car" },
] as const;
export type QueryCategory = (typeof queryCategories)[number]["id"];
export const queryOwners = [
  { id: "VS", name: "Vikram Shah" },
  { id: "PN", name: "Priya Nair" },
  { id: "RV", name: "Rohan Verma" },
  { id: "AS", name: "Ananya Sharma" },
] as const;
export interface PipelineQuery extends TravelQuery {
  title: string;
  category: QueryCategory;
  stage: QueryStage;
  priority: "High" | "Medium" | "Low";
  owners: string[];
  pinned: boolean;
  createdAt: string;
  followUp: string;
  customerId: string;
}
export function seedPipeline(): PipelineQuery[] {
  const now = Date.now();
  const from = (q: TravelQuery, i: number): PipelineQuery => ({
    ...q,
    title: `${q.destination.split(",")[0]} · ${new Date(`${q.start}T12:00:00`).toLocaleDateString("en-IN", { month: "short" })}`,
    category: q.kind,
    stage: i === 0 ? "Quoting" : "New",
    priority: i === 0 ? "High" : "Medium",
    owners: [i % 2 ? "VS" : "PN"],
    pinned: false,
    createdAt: new Date(now - (i + 1) * 86400000).toISOString(),
    followUp: i === 0 ? "Follow up today" : "",
    customerId: `CUS-${String(i + 1).padStart(4, "0")}`,
  });
  const rows: PipelineQuery[] = queries.map(from);
  rows.unshift({
    ...from(
      {
        id: "QRY-L-BALI",
        client: "Rahul Sharma",
        initials: "RS",
        destination: "Bali, Indonesia",
        start: "2027-01-17",
        nights: 6,
        travelers: 4,
        kind: "Trip",
        budget: 450000,
        note: "Relaxed vegetarian holiday; Seminyak 3N and Ubud 3N. Private transfers, 2 rooms, child age 8 with a proper bed, senior easy access.",
        received: "Today",
        party: { adults: 3, childAges: [8], rooms: 2 },
      },
      0,
    ),
    title: "Bali Family Holiday · Jan",
    stage: "Quoting",
  });
  const trips = [
    [
      "Kashmir valley · Jan",
      "Unnamed caller",
      "Srinagar, Kashmir",
      "Unassigned",
      "Medium",
    ],
    [
      "Andaman island hopping · Feb",
      "Joshi family",
      "Port Blair, Andaman",
      "Unassigned",
      "Medium",
    ],
    [
      "Andaman island hopping · Feb",
      "Sanjay & Shilpa Sidhwani",
      "Port Blair, Andaman",
      "Unassigned",
      "Medium",
    ],
    [
      "Goa honeymoon · Dec",
      "Rohan Bhatia",
      "Goa, India",
      "Unassigned",
      "Medium",
    ],
    [
      "Kerala backwaters · Feb",
      "Nair family",
      "Kochi, Kerala",
      "Unassigned",
      "High",
    ],
    [
      "Rajasthan royal circuit · Dec",
      "Anil Ahuja",
      "Jaipur, Rajasthan",
      "New",
      "Medium",
    ],
    [
      "Shimla & Manali · Dec",
      "Manish Arora",
      "Manali, Himachal Pradesh",
      "New",
      "High",
    ],
    [
      "Phuket & Bangkok · Dec",
      "Orbit Fintech",
      "Phuket, Thailand",
      "New",
      "Medium",
    ],
    [
      "Jaipur & Udaipur · Nov",
      "Reddy family",
      "Udaipur, Rajasthan",
      "New",
      "High",
    ],
    [
      "Rajasthan royal circuit · Dec",
      "Wadhwa family",
      "Jaipur, Rajasthan",
      "Quoting",
      "High",
    ],
    [
      "Kashmir valley · Dec",
      "Khan family",
      "Srinagar, Kashmir",
      "Quoting",
      "Medium",
    ],
    [
      "Kashmir valley · Nov",
      "Kapoor family",
      "Srinagar, Kashmir",
      "Quoting",
      "Medium",
    ],
    [
      "Kerala backwaters & hills · Feb",
      "Sharma family",
      "Munnar, Kerala",
      "Quoting",
      "Medium",
    ],
    [
      "Phuket & Bangkok · Dec",
      "Bansal family",
      "Phuket, Thailand",
      "Negotiation",
      "Medium",
    ],
    [
      "Goa beach escape · Feb",
      "Mehta family",
      "Goa, India",
      "Negotiation",
      "Medium",
    ],
    [
      "Maldives island escape · Nov",
      "Orbit Fintech",
      "Malé, Maldives",
      "Negotiation",
      "Medium",
    ],
    [
      "Jaisalmer desert & Jodhpur · Nov",
      "Seth family",
      "Jaisalmer, Rajasthan",
      "Negotiation",
      "Medium",
    ],
    [
      "Kashmir valley · Jan",
      "Desai family",
      "Srinagar, Kashmir",
      "Won",
      "Medium",
    ],
    [
      "Goa beach escape · Dec",
      "Krishnan family",
      "Goa, India",
      "Won",
      "Medium",
    ],
    [
      "Rajasthan royal circuit · Dec",
      "Rahul Patil",
      "Jaipur, Rajasthan",
      "Won",
      "Medium",
    ],
    [
      "Andaman island hopping · Feb",
      "Chopra family",
      "Port Blair, Andaman",
      "Won",
      "Low",
    ],
  ];
  trips.forEach(([title, client, destination, stage, priority], i) => {
    const hours =
      stage === "Unassigned"
        ? [1 / 6, 0.55, 1, 1.5, 2][i]
        : stage === "New"
          ? (i - 4) * 2
          : (i - 6) * 24;
    rows.push({
      ...queries[0],
      id: `QRY-${1119 - i * 3}`,
      title,
      client,
      initials: client
        .split(/\s+/)
        .map((w) => w[0])
        .slice(0, 2)
        .join(""),
      destination,
      start: title.includes("Feb")
        ? "2027-02-14"
        : title.includes("Jan")
          ? "2027-01-10"
          : title.includes("Nov")
            ? "2026-11-20"
            : "2026-12-15",
      nights: 5,
      travelers: i % 4 === 0 ? 4 : 2,
      kind: "Trip",
      category: "Trip",
      budget: 80000 + i * 5000,
      note: `Plan a ${i % 4 === 0 ? "family" : "leisure"} trip to ${destination}. Confirm travel dates, room preferences, and transport requirements with ${client}.`,
      received: "Example query",
      stage: stage as QueryStage,
      priority: priority as PipelineQuery["priority"],
      owners:
        stage === "Unassigned" ? [] : [queryOwners[i % queryOwners.length].id],
      pinned: false,
      createdAt: new Date(now - hours * 3600000).toISOString(),
      followUp:
        stage === "Negotiation" && i % 2 === 0
          ? "Follow up today"
          : stage === "Quoting" && i % 2 === 0
            ? "Follow up tomorrow"
            : "",
      customerId: `CUS-${String(97 - i).padStart(4, "0")}`,
    });
  });
  (
    [
      ["Stay", "A quiet stay in Udaipur", "Leela Desai", "Udaipur, Rajasthan"],
      ["Stay", "Beachfront stay in Goa", "Raj Malhotra", "Goa, India"],
      ["Flight", "Delhi to Singapore", "Neha Shah", "Delhi to Singapore"],
      ["Visa", "Japan tourist visa", "Amit Sinha", "Tokyo, Japan"],
      ["Ferry", "Singapore cruise getaway", "Suri family", "Singapore"],
      ["Transfer", "Airport transfer in Bali", "Isha Rao", "Bali, Indonesia"],
    ] as const
  ).forEach(([category, title, client, destination], i) =>
    rows.push({
      ...queries[0],
      id: `QRY-${1000 - i}`,
      title,
      client,
      destination,
      initials: client
        .split(" ")
        .map((v) => v[0])
        .slice(0, 2)
        .join(""),
      category,
      kind: category === "Ferry" ? "Trip" : category,
      stage: i % 2 ? "Quoting" : "New",
      priority: "Medium",
      owners: [queryOwners[i % queryOwners.length].id],
      pinned: false,
      createdAt: new Date(now - (i + 1) * 86400000).toISOString(),
      followUp: "",
      customerId: `CUS-${200 + i}`,
      note: `Prepare ${title.toLowerCase()} for ${client}.`,
      nights: category === "Stay" || category === "Ferry" ? 3 : 0,
    }),
  );
  return rows;
}
function validQuery(v: unknown): v is PipelineQuery {
  if (!v || typeof v !== "object") return false;
  const q = v as PipelineQuery;
  return (
    [
      "id",
      "client",
      "title",
      "destination",
      "start",
      "initials",
      "note",
      "received",
      "followUp",
      "customerId",
    ].every((key) => typeof q[key as keyof PipelineQuery] === "string") &&
    queryCategories.some((c) => c.id === q.category) &&
    ["Trip", "Flight", "Stay", "Visa", "Transfer"].includes(q.kind) &&
    queryStages.includes(q.stage) &&
    ["High", "Medium", "Low"].includes(q.priority) &&
    Array.isArray(q.owners) &&
    q.owners.every((o) => queryOwners.some((p) => p.id === o)) &&
    typeof q.pinned === "boolean" &&
    Number.isFinite(Date.parse(q.createdAt)) &&
    Number.isFinite(Date.parse(q.start)) &&
    Number.isInteger(q.travelers) &&
    q.travelers >= 1 &&
    q.travelers <= 100 &&
    Number.isInteger(q.nights) &&
    q.nights >= 0 &&
    q.nights <= 59 &&
    Number.isFinite(q.budget) &&
    q.budget >= 0
  );
}
export function loadPipeline(): { rows: PipelineQuery[]; recovered: boolean } {
  try {
    const raw = localStorage.getItem(queryStorageKey);
    if (!raw) return { rows: seedPipeline(), recovered: false };
    const rows: unknown = JSON.parse(raw);
    if (
      Array.isArray(rows) &&
      rows.every(validQuery) &&
      new Set(rows.map((q) => q.id)).size === rows.length
    )
      return { rows, recovered: false };
  } catch {
    /* Preserve the saved copy for explicit recovery. */
  }
  return { rows: seedPipeline(), recovered: true };
}
export function queryAge(created: string): string {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - Date.parse(created)) / 60000),
  );
  return minutes < 1
    ? "Just now"
    : minutes < 60
      ? `${minutes}m ago`
      : minutes < 1440
        ? `${Math.floor(minutes / 60)}h ago`
        : `${Math.floor(minutes / 1440)}d ago`;
}
