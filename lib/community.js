// Words and small helpers shared by the Community pages and the Messages page.

export const JOIN_MODES = [
  { id: "open", label: "Open", note: "Anyone the rules fit joins at once" },
  { id: "request", label: "Ask to join", note: "They ask; a host or you approve" },
  { id: "invite", label: "Invite only", note: "Hidden; you invite people" },
];
/** Who may write in a group inside a community. */
export const CHAT_MODES = [
  { id: "everyone", label: "Everyone", note: "Members and the team write" },
  { id: "staff", label: "Team only", note: "Announcements: only the team writes" },
];
export const GOALS = { lose: "Lose weight", maintain: "Stay fit", gain: "Gain weight" };
export const SEXES = { female: "Women", male: "Men", other: "Other" };
export const DIETS = { vegetarian: "Vegetarian", non_vegetarian: "Non-vegetarian", eggetarian: "Eggetarian", vegan: "Vegan" };

export const joinLabel = (id) => JOIN_MODES.find((m) => m.id === id)?.label ?? id;
export const joinTone = (id) => (id === "open" ? "brand" : id === "request" ? "sky" : "warn");

/** The rules in plain words: "Women · Lose weight · Kerala · 25–40". `names` resolves dietitian and plan ids. */
export function audienceSummary(a, names = {}) {
  if (!a) return "All members";
  const parts = [];
  if (a.sexes?.length) parts.push(a.sexes.map((s) => SEXES[s] ?? s).join(", "));
  if (a.goals?.length) parts.push(a.goals.map((g) => GOALS[g] ?? g).join(", "));
  if (a.ageMin != null || a.ageMax != null) parts.push(a.ageMin != null && a.ageMax != null ? `${a.ageMin}–${a.ageMax}` : a.ageMin != null ? `${a.ageMin}+` : `up to ${a.ageMax}`);
  if (a.states?.length) parts.push(a.states.join(", "));
  if (a.cities?.length) parts.push(a.cities.join(", "));
  if (a.gym === true) parts.push("Goes to a gym");
  if (a.gym === false) parts.push("Trains at home");
  if (a.diets?.length) parts.push(a.diets.map((d) => DIETS[d] ?? d).join(", "));
  if (a.dietitians?.length) parts.push(`Clients of ${a.dietitians.map((id) => names.dietitians?.[id] ?? "a dietitian").join(", ")}`);
  if (a.plans?.length) parts.push(`On ${a.plans.map((id) => names.plans?.[id] ?? "a plan").join(", ")}`);
  return parts.length ? parts.join(" · ") : "All members";
}

/** Still muted now? (The server sends the time it ends.) */
export const mutedNow = (until) => !!until && new Date(until).getTime() > Date.now();
/** "Muted until 9 Dec", or "Muted" for a mute with no end (the server stores it as a date in year 9999). */
export const mutedText = (until) => (new Date(until).getFullYear() >= 9000 ? "Muted" : `Muted until ${shortDate(until)}`);

export const shortDate = (iso) => (iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso)) : "–");
