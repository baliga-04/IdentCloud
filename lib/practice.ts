import { catalog, type Cloud } from "./catalog";

const pairs: Record<string, string> = {
  Cirrus: "Cirrostratus", Cirrostratus: "Cirrus",
  Cirrocumulus: "Altocumulus", Altocumulus: "Cirrocumulus",
  Cumulonimbus: "Cumulus", Cumulus: "Cumulonimbus",
  Altostratus: "Nimbostratus", Nimbostratus: "Altostratus",
  Stratus: "Stratocumulus", Stratocumulus: "Stratus",
};

export function pairFor(names: string[]) {
  const unique = [...new Set(names.filter(name => catalog.some(c => c.name === name)))];
  const first = unique[0] ?? "Cirrus";
  return [first, unique[1] ?? pairs[first]];
}

function shuffle<T>(items: T[]) {
  const deck = [...items];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export type Question = { answer: Cloud; choices: string[]; image: string };

export function makeQuiz(practice: string[] = []): Question[] {
  const focus = practice.length ? pairFor(practice) : [];
  const deck = shuffle(catalog).sort((a,b) => Number(focus.includes(b.name)) - Number(focus.includes(a.name)));
  const sources = shuffle(["practice/", "practice/", "practice/", "", ""]);
  return shuffle(deck.slice(0, 5)).map((answer, i) => {
    const choices = focus.includes(answer.name) ? focus : pairFor([answer.name]);
    const others = shuffle(catalog.map(c => c.name).filter(name => !choices.includes(name)));
    const image = "/clouds/" + sources[i] + answer.name.toLowerCase() + ".webp";
    return {answer, choices: shuffle([...choices, ...others.slice(0, 2)]), image};
  });
}
