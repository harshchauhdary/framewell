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
  jpegOnly?: boolean;
  maxKB?: number;
  minKB?: number;
};
export const REVIEWED = '26 December 2026';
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
    source: 'https://travel.state.gov/en/passports/apply/help/photos.html',
    sourceName: 'U.S. Department of State',
    note: 'Use an unaltered photo taken in the last 6 months, without glasses. Online renewal has different requirements.',
    noEdits: true,
  },
  {
    id: 'us-visa',
    country: 'United States',
    flag: '🇺🇸',
    document: 'Visa · digital',
    width: 50.8,
    height: 50.8,
    head: [25.4, 50.8 * 0.69],
    pixels: [600, 600],
    background: 'White or off-white',
    color: '#ffffff',
    source:
      'https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos.html',
    sourceName: 'U.S. Department of State',
    note: 'Use an unaltered photo. Check the upload instructions for your visa category.',
    noEdits: true,
    digitalOnly: true,
    jpegOnly: true,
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
    note: 'Framing reference only. A commercial photographer must take the photo in person. Professional prints with details on the back are required.',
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
    source: 'https://www.gov.uk/photos-for-passports/photo-requirements',
    sourceName: 'HM Passport Office',
    note: 'Provide two identical, unaltered photos taken in the last month. Do not cut them from a larger picture.',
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
    note: 'Accepted sizes range from 35–40 mm wide and 45–50 mm high. Use an unaltered photo less than 6 months old.',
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
      'https://www.service-public.gouv.fr/particuliers/vosdroits/F10619?lang=fr',
    sourceName: 'Service Public',
    note: 'Framing reference only. Use an approved photographer or booth. White backgrounds are not accepted.',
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
    note: 'Measure from chin to forehead, excluding hair. Check the dimensions with your consulate.',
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
    note: 'Use an unaltered photo. The head guide is an estimate.',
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
    note: 'Centre the full head, with eyes open and no glasses. The head guide is an estimate.',
    digitalOnly: true,
    minKB: 10,
    jpegOnly: true,
    maxKB: 1000,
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
    note: 'Check these measurements against the issuing authority’s requirements.',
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
  // Preview, guides and crop checks must use the same rounded raster as export.
  const [w, h] = outputSize(p);
  return w / h;
}

export const defaultCustom = {
  width: '35',
  height: '45',
  min: '29',
  max: '34',
};
export function customPreset(fields: typeof defaultCustom): Preset | string {
  const width = Number(fields.width),
    height = Number(fields.height);
  const min = Number(fields.min),
    max = Number(fields.max);
  if (!(width >= 1 && width <= 100 && height >= 1 && height <= 100))
    return 'Width and height must be between 1 and 100 mm.';
  if (!(min >= 1 && max >= 1))
    return 'Both head heights must be at least 1 mm.';
  if (min > max) return 'Minimum head height cannot exceed the maximum.';
  if (max > height)
    return 'Maximum head height cannot exceed the photo height.';
  return {
    ...presets.find((p) => p.id === 'custom')!,
    width,
    height,
    head: [min, max],
  };
}
