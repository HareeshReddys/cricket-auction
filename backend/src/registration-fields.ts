export const registrationBuiltIns = [
  { id: 'name', label: 'Player name' }, { id: 'cricHeroesNum', label: 'CricHeroes registered number' },
  { id: 'cricHeroesProfileURL', label: 'CricHeroes profile link' }, { id: 'phone', label: 'Phone number' },
  { id: 'altPhone', label: 'Alternate phone' }, { id: 'address', label: 'Private address' },
  { id: 'hometown', label: 'Town / village' }, { id: 'playerType', label: 'Player role' },
  { id: 'availability', label: 'Availability' }, { id: 'photo', label: 'Player photo' },
] as const;
export const registrationFacts = [
  { id: 'tournamentName', label: 'Tournament name' }, { id: 'date', label: 'Tournament date' },
  { id: 'venue', label: 'Venue' }, { id: 'fee', label: 'Entry fee' }, { id: 'basePrice', label: 'Player base price' },
] as const;
export type RegistrationDisplay = { tournamentName: boolean; date: boolean; venue: boolean; fee: boolean; basePrice: boolean };
export const defaultRegistrationDisplay: RegistrationDisplay = { tournamentName: true, date: true, venue: true, fee: true, basePrice: false };
export type RegistrationExtraField = { id: string; label: string; type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox' | 'info'; required: boolean; options: string[]; content: string };
export type RegistrationConfiguration = { hiddenRegistrationFields: string[]; registrationDisplay: RegistrationDisplay; registrationFields: RegistrationExtraField[] };
export function registrationFieldEnabled(settings: { hiddenRegistrationFields?: string[] } | undefined, id: string) {
  return !settings?.hiddenRegistrationFields?.includes(id);
}
