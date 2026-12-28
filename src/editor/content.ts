export const photos = {
  "house-exterior": { label: "House", alt: "Sablefern House against the wooded hills" },
  "guest-room": { label: "Room", alt: "A guest room with a wide window facing the pine hills" },
  terrace: { label: "Terrace", alt: "A long dining table in the shade on the stone terrace" },
  "house-table": { label: "Table", alt: "Shared dishes and ceramics on the dining table at Sablefern House" },
};

export const pageLabels = {
  home: "Homepage",
  "the-house": "Rooms & spaces",
  gatherings: "Private gatherings",
  "food-and-table": "Food & table",
  "plan-your-visit": "Plan your visit",
  reservations: "Reservations",
};

export const sectionLabels = {
  hero: "Opening image",
  intro: "Introduction",
  rooms: "Guest rooms",
  terrace: "Terrace",
  visit: "Visitor information",
};

export type Photo = keyof typeof photos;
export type Page = keyof typeof pageLabels;
export type PageSlug = Exclude<Page, "home">;
export type SectionId = keyof typeof sectionLabels;

export interface Theme {
  accent: string;
  paper: string;
  font: "classic" | "modern" | "literary";
  logo: "house" | "monogram" | "wordmark";
  header: "standard" | "centered";
  footer: "standard" | "compact";
}

export interface Section {
  id: SectionId;
  title: string;
  text: string;
  photo: Photo | null;
  hidden: boolean;
}

export interface PageContent {
  title: string;
  excerpt: string;
  photo: Photo | null;
}

export interface SiteContent {
  theme: Theme;
  sections: Section[];
  pages: Record<PageSlug, PageContent>;
}

// Published venue copy and appearance live in revisions. These values seed new workspaces and offline previews.
export const defaultContent: SiteContent = {
  theme: {
    accent: "#21372b",
    paper: "#d9e5dc",
    font: "modern",
    logo: "wordmark",
    header: "standard",
    footer: "standard",
  },
  sections: [
    {
      id: "hero",
      title: "A house to share.",
      text: "A country house in the hills for private gatherings and overnight stays.",
      photo: "house-exterior",
      hidden: false,
    },
    {
      id: "intro",
      title: "Time around the table.",
      text: "Take lunch out to the stone terrace or gather indoors for a longer evening. We’ll plan the meal around your guests.",
      photo: null,
      hidden: false,
    },
    {
      id: "rooms",
      title: "A room above the garden.",
      text: "Find a window seat and a view of the hills upstairs. Downstairs, there’s a sitting room and a long table where the whole group can meet.",
      photo: "guest-room",
      hidden: false,
    },
    {
      id: "terrace",
      title: "A day together.",
      text: "Spread out workshop notes on the dining table, then take a break under the trees. For a celebration, start outside before gathering for dinner.",
      photo: "terrace",
      hidden: false,
    },
    {
      id: "visit",
      title: "Before you visit.",
      text: "Before you share plans with your guests, check when to arrive and which rooms everyone can reach.",
      photo: null,
      hidden: false,
    },
  ],
  pages: {
    "the-house": {
      title: "The house",
      excerpt: "A place to spend time together.",
      photo: "guest-room",
    },
    gatherings: {
      title: "Make time\nto get together.",
      excerpt: "Take your workshop out to the terrace or bring everyone in for a meal around the long table.",
      photo: "terrace",
    },
    "food-and-table": {
      title: "Food & table",
      excerpt: "Shared meals indoors or on the terrace.",
      photo: "house-table",
    },
    "plan-your-visit": {
      title: "Plan your visit",
      excerpt: "Arrange your date, arrival and access with the venue team.",
      photo: null,
    },
    reservations: {
      title: "Reservations",
      excerpt: "Tell us what you have in mind.",
      photo: "terrace",
    },
  },
};

function luminance(hex: string) {
  const channels = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

export function paletteError(theme: Pick<Theme, "accent" | "paper">): string | null {
  const paper = luminance(theme.paper);
  const accent = luminance(theme.accent);
  if ((paper + 0.05) / (luminance("#575d51") + 0.05) < 4.5) {
    return "Choose a lighter background so the smaller text stays readable.";
  }
  if ((paper + 0.05) / (accent + 0.05) < 4.5 || (luminance("#fffdf7") + 0.05) / (accent + 0.05) < 4.5) {
    return "Choose a darker accent so links and buttons stay readable.";
  }
  return null;
}

function hasKeys(value: unknown, example: object): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    && Object.keys(example).length === Object.keys(value).length
    && Object.keys(example).every((key) => Object.hasOwn(value, key));
}

function validTheme(value: unknown) {
  const hex = (color: unknown): color is string => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color);
  return hasKeys(value, defaultContent.theme)
    && hex(value.accent) && hex(value.paper)
    && !paletteError({ accent: value.accent, paper: value.paper })
    && (value.font === "classic" || value.font === "modern" || value.font === "literary")
    && (value.logo === "house" || value.logo === "monogram" || value.logo === "wordmark")
    && (value.header === "standard" || value.header === "centered")
    && (value.footer === "standard" || value.footer === "compact");
}

function validText(value: unknown, limit: number) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit && !value.includes("\0");
}

function validPhoto(value: unknown, original: Photo | null) {
  return original === null ? value === null : typeof value === "string" && Object.hasOwn(photos, value);
}

export function isSiteContent(value: unknown): value is SiteContent {
  if (!hasKeys(value, defaultContent) || !validTheme(value.theme)) return false;
  const { pages, sections } = value;
  if (!hasKeys(pages, defaultContent.pages) || !Array.isArray(sections)) return false;
  for (const [slug, original] of Object.entries(defaultContent.pages)) {
    const page = pages[slug];
    if (!hasKeys(page, original) || !validText(page.title, 100)
      || !validText(page.excerpt, 500) || !validPhoto(page.photo, original.photo)) return false;
  }
  if (sections.length !== defaultContent.sections.length) return false;
  const remaining = new Map<string, Section>(defaultContent.sections.map((section) => [section.id, section]));
  for (const [index, section] of sections.entries()) {
    if (!hasKeys(section, defaultContent.sections[0]!) || typeof section.id !== "string") return false;
    const original = remaining.get(section.id);
    if (!original || !validText(section.title, 100) || !validText(section.text, 1200)
      || !validPhoto(section.photo, original.photo) || typeof section.hidden !== "boolean") return false;
    if (section.id === "hero" && (index !== 0 || section.hidden)) return false;
    remaining.delete(section.id);
  }
  return remaining.size === 0;
}
