import { groupInvite } from "./whatsapp.ts";
import { registrationThemes } from "./registration-themes.ts";
import { defaultRegistrationDisplay, registrationBuiltIns, type RegistrationConfiguration, type RegistrationExtraField } from "./registration-fields.ts";
export const roles = ["Batsman", "Bowler", "All-Rounder", "Wicket Keeper"];
export type Settings = RegistrationConfiguration & {
  whatsappGroup: string;
  banner: string;
  logo: string;
  registrationTheme: string;
  registrationBackground: string;
  date: string;
  venue: string;
  fee: number;
  paymentName: string;
  paymentPhone: string;
  upi: string;
  qr: string;
  availability: string;
  terms: string;
  registrationOpen: boolean;
  liveEnabled: boolean;
  basePrice: number;
  teamBudget: number;
  archived: boolean;
};
export const defaults: Settings = {
  whatsappGroup: "",
  banner: "",
  logo: "",
  registrationTheme: "midnight",
  registrationBackground: "",
  hiddenRegistrationFields: [],
  registrationDisplay: defaultRegistrationDisplay,
  registrationFields: [],
  date: "",
  venue: "",
  fee: 222,
  paymentName: "",
  paymentPhone: "",
  upi: "",
  qr: "",
  availability: "Full tournament,Partial availability",
  terms:
    "Registration fees are non-refundable. Players must follow the tournament rules and organizer instructions.",
  registrationOpen: false,
  liveEnabled: false,
  basePrice: 3000,
  teamBudget: 100000,
  archived: false,
};
export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function text(value: unknown, max = 300, required = false) {
  const s = String(value ?? "").trim();
  if (s.length > max || (required && !s))
    throw new AppError(`Enter a valid value (maximum ${max} characters).`);
  return s;
}
export function amount(v: unknown, min = 0) {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < min || n > 1000000000)
    throw new AppError("Enter a valid amount.");
  return n;
}
export function settingsOf(value: any): Settings {
  const s = { ...defaults, ...value };
  for (const key of [
    "date",
    "venue",
    "paymentName",
    "paymentPhone",
    "upi",
    "availability",
  ] as const)
    s[key] = text(s[key], 500);
  try { s.whatsappGroup = groupInvite(s.whatsappGroup); } catch (e: any) { throw new AppError(e.message); }
  s.terms = text(s.terms, 6000);
  s.qr = text(s.qr, 250);
  s.banner = text(s.banner, 250);
  s.logo = text(s.logo, 250);
  s.registrationBackground = text(s.registrationBackground, 250);
  if (s.registrationBackground && !/^\/api\/assets\/[a-zA-Z0-9-]+$/.test(s.registrationBackground))
    throw new AppError("Upload a registration background image first.");
  if (!Array.isArray(s.hiddenRegistrationFields) || s.hiddenRegistrationFields.length > registrationBuiltIns.length || s.hiddenRegistrationFields.some((id: string) => !registrationBuiltIns.some(field => field.id === id)))
    throw new AppError("Choose valid registration fields.");
  s.hiddenRegistrationFields = [...new Set(s.hiddenRegistrationFields)];
  if (!s.registrationDisplay || typeof s.registrationDisplay !== 'object' || Array.isArray(s.registrationDisplay)) throw new AppError("Invalid registration display options.");
  s.registrationDisplay = Object.fromEntries(Object.entries(defaultRegistrationDisplay).map(([key, value]) => [key, typeof s.registrationDisplay[key] === 'boolean' ? s.registrationDisplay[key] : value]));
  if (!Array.isArray(s.registrationFields) || s.registrationFields.length > 12) throw new AppError("Add up to 12 custom registration features.");
  const featureIds = new Set();
  s.registrationFields = s.registrationFields.map((field: any) => {
    if (!field || typeof field !== 'object' || !/^[a-zA-Z0-9_-]{1,40}$/.test(field.id) || ['__proto__','constructor','prototype'].includes(field.id) || featureIds.has(field.id) || !['text','textarea','number','date','select','checkbox','info'].includes(field.type)) throw new AppError("Invalid or duplicate registration feature.");
    featureIds.add(field.id);
    const rawOptions = field.type === 'select' ? field.options : [];
    if (!Array.isArray(rawOptions) || rawOptions.length > 25) throw new AppError("Dropdown features need 1–20 options.");
    const options = [...new Set(rawOptions.map((value: unknown) => text(value, 120)).filter(Boolean))];
    if (options.length > 20 || (field.type === 'select' && !options.length)) throw new AppError("Dropdown features need 1–20 options.");
    return { id: field.id, label: text(field.label, 100, true), type: field.type, required: field.type !== 'info' && field.required === true, options, content: text(field.content, 2000) };
  });
  s.registrationTheme = text(s.registrationTheme, 40, true);
  if (!registrationThemes.some(theme => theme.id === s.registrationTheme))
    throw new AppError("Choose one of the available registration themes.");
  if (s.logo && !/^\/api\/assets\/[a-zA-Z0-9-]+$/.test(s.logo))
    throw new AppError("Upload a tournament logo first.");
  if (s.banner && !/^\/api\/assets\/[a-zA-Z0-9-]+$/.test(s.banner))
    throw new AppError("Upload a tournament banner first.");
  if (s.qr && !/^\/api\/assets\/[a-zA-Z0-9-]+$/.test(s.qr))
    throw new AppError("Upload a QR image first.");
  for (const key of ["fee", "basePrice", "teamBudget"] as const)
    s[key] = amount(s[key]);
  for (const key of ["registrationOpen", "liveEnabled", "archived"] as const)
    s[key] = s[key] === true;
  if (s.registrationOpen && s.fee > 0 && !s.upi && !s.paymentPhone && !s.qr)
    throw new AppError("Add payment details before opening paid registration.");
  if (s.archived) s.registrationOpen = false;
  return s;
}
export function registrationAnswers(fields: RegistrationExtraField[] = [], input: unknown): Record<string, string | number | boolean> {
  let answers: any = input || {};
  if (typeof answers === 'string') { try { answers = JSON.parse(answers); } catch { throw new AppError("Invalid registration answers."); } }
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw new AppError("Invalid registration answers.");
  const saved: Record<string, string | number | boolean> = Object.create(null);
  for (const field of fields) {
    if (field.type === 'info') continue;
    const value = answers[field.id];
    if (field.type === 'checkbox') { const checked = value === true || value === 'on'; if (field.required && !checked) throw new AppError(`Confirm ${field.label}.`); saved[field.id] = checked; continue; }
    const response = text(value, field.type === 'textarea' ? 2000 : 500, field.required);
    if (!response) { saved[field.id] = ''; continue; }
    if (field.type === 'select' && !field.options.includes(response)) throw new AppError(`Choose a valid ${field.label}.`);
    if (field.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(response) || !Number.isFinite(Date.parse(response)) || new Date(response).toISOString().slice(0,10) !== response)) throw new AppError(`Enter a valid ${field.label}.`);
    if (field.type === 'number') { const n = Number(response); if (!Number.isFinite(n) || Math.abs(n) > 1e9) throw new AppError(`Enter a valid ${field.label}.`); saved[field.id] = n; }
    else saved[field.id] = response;
  }
  return saved;
}
export function normalizeAuction(
  teams: any[],
  state: any[],
  registrations: any[],
) {
  if (
    !Array.isArray(teams) ||
    !Array.isArray(state) ||
    teams.length > 100 ||
    state.length > 10000
  )
    throw new AppError("Invalid auction data.");
  const ids = new Set();
  const playerIds = new Set();
  const ts = teams.map((t) => {
    const id = text(t.id, 80, true);
    if (!/^[a-zA-Z0-9_-]+$/.test(id) || ids.has(id))
      throw new AppError("Invalid or duplicate team.");
    ids.add(id);
    if (!/^#[0-9a-f]{6}$/i.test(t.color))
      throw new AppError("Invalid team color.");
    const logo = text(t.logo, 250);
    if (logo && !/^\/api\/assets\/[a-zA-Z0-9-]+$/.test(logo))
      throw new AppError("Upload a team logo first.");
    return {
      id,
      name: text(t.name, 80, true),
      color: t.color,
      initialBudget: amount(t.initialBudget),
      logo,
      budget: 0,
    };
  });
  const ps = state.map((p) => {
    const id = text(p.id, 80, true);
    if (playerIds.has(id)) throw new AppError("Duplicate player.");
    playerIds.add(id);
    const reg = registrations.find((r) => r.RegID === id);
    if (!reg)
      throw new AppError("Player is no longer registered. Refresh and retry.");
    if (!["pending", "sold", "unsold"].includes(p.status))
      throw new AppError("Invalid auction status.");
    if (p.status === "sold" && reg.Status !== "Verified")
      throw new AppError("Only verified players can be sold.");
    const soldTo = p.status === "sold" ? text(p.soldTo, 80, true) : null;
    if (soldTo && !ids.has(soldTo))
      throw new AppError(
        "A sold player must belong to an existing team. Reset the player before removing the team.",
      );
    const basePrice = amount(p.basePrice),
      soldPrice = p.status === "sold" ? amount(p.soldPrice) : 0;
    if (p.status === "sold" && !p.isFree && soldPrice < basePrice)
      throw new AppError("Bid is below the base price.");
    return {
      id,
      name: reg.Name,
      phone: reg.Phone,
      role: reg.PlayerType,
      cricNum: reg.CricHeroesNum,
      availability: reg.Availability,
      basePrice,
      status: p.status,
      soldTo,
      soldPrice,
      isFree: !!p.isFree,
      comment: text(p.comment, 1000),
    };
  });
  ts.forEach((t) => {
    t.budget =
      t.initialBudget -
      ps.filter((p) => p.soldTo === t.id).reduce((s, p) => s + p.soldPrice, 0);
    if (t.budget < 0) throw new AppError(`${t.name} has insufficient budget.`);
  });
  return { teams: ts, state: ps };
}
