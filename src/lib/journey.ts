/**
 * The order the site is meant to be read in.
 *
 * Eight navigation items in no stated order left a reader to guess which
 * page answered what, and why one followed another. These six are a path:
 * each answers a question raised by the one before it, so the same
 * definition drives the numbers in the navigation, the diagram on the
 * overview, and the next step at the foot of each page. One source, so the
 * three cannot drift apart.
 */

export interface Stage {
  n: number;
  page: string;
  label: string;
  /** What a reader comes to this page to find out. */
  question: string;
  /** What they leave with. */
  gives: string;
  /** Why the next stage follows from this one. */
  leadsTo: string;
}

export const STAGES: Stage[] = [
  {
    n: 1, page: "system", label: "The system",
    question: "How does food reach people?",
    gives: "The five links between a field and a household, and what can go wrong at each.",
    leadsTo: "Once you know the links, you can look at what the figures say about them.",
  },
  {
    n: 2, page: "commodities", label: "The indicators",
    question: "Where do things stand now?",
    gives: "Who buys from abroad, who they buy from, what is held in store, and how prices are moving.",
    leadsTo: "Which disruptions could put these supplies under pressure?",
  },
  {
    n: 3, page: "watch", label: "The threats",
    question: "What could interrupt supply?",
    gives: "Conditions and events that could disturb the system, ordered by how much warning each gives.",
    leadsTo: "A threat on its own says little. The question is what it would do here.",
  },
  {
    n: 4, page: "stress", label: "Possible timelines",
    question: "How would a shipment delay affect supply?",
    gives: "An interruption worked through month by month, with the cost of acting early against acting late.",
    leadsTo: "Look back at a past event to see what people could have known at the time.",
  },
  {
    n: 5, page: "replay", label: "Historical replay",
    question: "What was known at the time?",
    gives: "Past episodes replayed as they were known at the time, including ones that did not become crises.",
    leadsTo: "Now check what the available evidence tells us about one country.",
  },
  {
    n: 6, page: "briefs", label: "Country briefs",
    question: "What does this mean for one country?",
    gives: "The figures for one country and food in one place, with the questions to answer before acting.",
    leadsTo: "Every figure traces back to a published source and a stated method.",
  },
];

/** Pages outside the path: a front door and a reference shelf. */
export const ASIDES = new Set(["home", "how"]);

export function stageOf(page: string): Stage | null {
  return STAGES.find(s => s.page === page) ?? null;
}

export function nextStage(page: string): Stage | null {
  const s = stageOf(page);
  return s ? STAGES.find(x => x.n === s.n + 1) ?? null : null;
}

export function prevStage(page: string): Stage | null {
  const s = stageOf(page);
  return s ? STAGES.find(x => x.n === s.n - 1) ?? null : null;
}
