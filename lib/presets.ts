export type Preset = {
  id: string;
  country: string;
  flag: string;
  document: string;
  width: number;
  height: number;
  head?: [number, number];
  pixels?: [number, number];
  background: string;
  color: string;
  source: string;
  sourceName: string;
  note: string;
  noEdits?: boolean;
  digitalOnly?: boolean;
  maxKB?: number;
  minKB?: number;
};
export const REVIEWED = '8 September 2026';
export const presets: Preset[] = [
  {
    id: 'us-passport',
    country: 'United States',
    flag: '🇺🇸',
    document: 'Passport · printed',
    width: 50.8,
    height: 50.8,
    head: [25.4, 34.925],
    background: 'White or off-white',
    color: '#ffffff',
    source:
      'https://travel.state.gov/content/travel/en/passports/how-apply/photos.html',
    sourceName: 'U.S. Department of State',
    note: 'For paper applications. Online renewal uses a different upload process. Use a recent, unaltered photo with no glasses.',
    noEdits: true,
  },
  {
    id: 'us-visa',
    country: 'United States',
    flag: '🇺🇸',
    document: 'Visa · digital',
    width: 50.8,
    height: 50.8,
    head: [25.4, 35.05],
    pixels: [600, 600],
    background: 'White or off-white',
    color: '#ffffff',
    source:
      'https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos.html',
    sourceName: 'U.S. Department of State',
    note: 'Head height: 50–69% of the image. JPEG, no more than 240 KB. Check the specific visa application for submission rules.',
    noEdits: true,
    maxKB: 240,
  },
  {
    id: 'ca-passport',
    country: 'Canada',
    flag: '🇨🇦',
    document: 'Passport · printed',
    width: 50,
    height: 70,
    head: [31, 36],
    background: 'White or light-coloured',
    color: '#ffffff',
    source:
      'https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-passports/photos.html',
    sourceName: 'Immigration, Refugees and Citizenship Canada',
    note: 'Requires an in-person commercial photographer, professional printing and details on the back. No home prints or digital alterations. This preset is a framing reference.',
    noEdits: true,
  },
  {
    id: 'uk-passport',
    country: 'United Kingdom',
    flag: '🇬🇧',
    document: 'Passport · printed',
    width: 35,
    height: 45,
    head: [29, 34],
    background: 'Light grey or cream',
    color: '#e6e6e6',
    source: 'https://www.gov.uk/photos-for-passports',
    sourceName: 'HM Passport Office',
    note: 'Two identical photos taken in the last month. Must be unaltered and not cut down from a larger picture. Online applications need digital photos.',
    noEdits: true,
  },
  {
    id: 'au-passport',
    country: 'Australia',
    flag: '🇦🇺',
    document: 'Passport · printed',
    width: 35,
    height: 45,
    head: [32, 36],
    background: 'White or light grey',
    color: '#ffffff',
    source: 'https://www.passports.gov.au/PhotoGuidelines',
    sourceName: 'Australian Passport Office',
    note: 'Official range: 35–40 mm wide × 45–50 mm high. This preset uses 35 × 45 mm. Photos must be under 6 months old; no retouching.',
    noEdits: true,
  },
  {
    id: 'fr-id',
    country: 'France',
    flag: '🇫🇷',
    document: 'Passport / national ID',
    width: 35,
    height: 45,
    head: [32, 36],
    background: 'Light grey or light blue',
    color: '#e6e6e6',
    source:
      'https://www.diplomatie.gouv.fr/files/files/le-ministere/missions/note-verbale-2024-0499409_cle0e1fce.pdf',
    sourceName: 'French Ministry for Europe and Foreign Affairs',
    note: 'White backgrounds are not accepted. Use a professional photographer or approved booth. This preset is a framing reference.',
    noEdits: true,
  },
  {
    id: 'fr-visa',
    country: 'France',
    flag: '🇫🇷',
    document: 'Schengen visa',
    width: 35,
    height: 45,
    head: [32, 36],
    background: 'Plain, light-coloured',
    color: '#e6e6e6',
    source: 'https://france-visas.gouv.fr/en-US/web/france-visas/faq',
    sourceName: 'France-Visas',
    note: 'Uses a 35 × 45 mm frame within the stated 35–40 mm width. Head should occupy about 70–80%. Check your consulate’s instructions.',
  },
  {
    id: 'sg-passport',
    country: 'Singapore',
    flag: '🇸🇬',
    document: 'Passport / ID · digital',
    width: 35,
    height: 45,
    pixels: [400, 514],
    background: 'White (light grey for white hair)',
    color: '#ffffff',
    source: 'https://www.ica.gov.sg/photo-guidelines',
    sourceName: 'Immigration & Checkpoints Authority',
    note: '400 × 514 pixels, up to 8 MB. Do not alter or enhance the photograph. The head guide here is a framing aid, not a published numerical requirement.',
    noEdits: true,
    digitalOnly: true,
    maxKB: 8000,
  },
  {
    id: 'in-evisa',
    country: 'India',
    flag: '🇮🇳',
    document: 'e-Visa · digital',
    width: 50.8,
    height: 50.8,
    pixels: [600, 600],
    background: 'White or light-coloured',
    color: '#ffffff',
    source: 'https://indianvisaonline.gov.in/evisa/',
    sourceName: 'Indian Visa Online',
    note: 'Square JPEG, 10 KB–1 MB. Full head visible, centred, no glasses. 600 × 600 is our export size; the head guide is a framing aid, not a published numerical requirement.',
    digitalOnly: true,
    minKB: 10,
    maxKB: 1024,
  },
  {
    id: 'custom',
    country: 'Custom size',
    flag: '⊞',
    document: 'Custom ID photo',
    width: 35,
    height: 45,
    head: [29, 34],
    background: 'Your choice',
    color: '#ffffff',
    source: '',
    sourceName: '',
    note: 'Set the photo and head dimensions to match the instructions from your issuing authority. Custom values are not verified requirements.',
  },
];
export const countries = [...new Set(presets.map((p) => p.country))];
export function outputSize(p: Preset, dpi = 300): [number, number] {
  return (
    p.pixels ?? [
      Math.round((p.width / 25.4) * dpi),
      Math.round((p.height / 25.4) * dpi),
    ]
  );
}
export function headRatio(p: Preset) {
  return p.head ? (p.head[0] + p.head[1]) / 2 / p.height : 0.68;
}
export function ratio(p: Preset) {
  return p.pixels ? p.pixels[0] / p.pixels[1] : p.width / p.height;
}
