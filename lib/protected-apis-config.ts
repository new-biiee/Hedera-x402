/**
 * Central config for all x402-protected API routes.
 * Imported by middleware.ts (payment gating) and /api/pricing (frontend display).
 */

export interface ProtectedApiDef {
  /** Route path, e.g. "/api/protected/weather" */
  path: string;
  /** Human-readable name */
  name: string;
  /** Price in tinybars (HBAR payments) */
  price: string;
  /** Price in micro-units of the HTS token (USDC, 6 decimals) */
  priceToken: string;
  /** Short description shown in the UI */
  description: string;
  /** Emoji icon for the UI */
  icon: string;
  /** Category tag */
  category: string;
}

export const PROTECTED_APIS: ProtectedApiDef[] = [
  {
    path: "/api/protected/weather",
    name: "Weather",
    price: "100",
    priceToken: "100",
    description: "Real-time weather and 5-day forecast for any city worldwide — pass ?location=London",
    icon: "🌤️",
    category: "Environment",
  },
  {
    path: "/api/protected/openmeteo",
    name: "Open-Meteo Forecast",
    price: "250000",
    priceToken: "250000",
    description: "High-resolution weather forecast from Open-Meteo",
    icon: "🌦️",
    category: "Environment",
  },
  {
    path: "/api/protected/random",
    name: "Random Data",
    price: "1000000",
    priceToken: "1000000",
    description: "Random numbers, UUIDs and inspirational quotes",
    icon: "🎲",
    category: "Utility",
  },
  {
    path: "/api/protected/jsonplaceholder",
    name: "JSONPlaceholder",
    price: "500000",
    priceToken: "500000",
    description: "Fake REST API — posts, users, todos for prototyping",
    icon: "📋",
    category: "Data",
  },
  {
    path: "/api/protected/dogs",
    name: "Dog Images",
    price: "300000",
    priceToken: "300000",
    description: "Random dog breed images from the Dog API",
    icon: "🐕",
    category: "Fun",
  },
  {
    path: "/api/protected/catfacts",
    name: "Cat Facts",
    price: "200000",
    priceToken: "200000",
    description: "Random educational facts about cats",
    icon: "🐈",
    category: "Fun",
  },
  {
    path: "/api/protected/randomuser",
    name: "Random User",
    price: "400000",
    priceToken: "400000",
    description: "Realistic generated user profiles with avatars",
    icon: "👤",
    category: "Data",
  },
  {
    path: "/api/protected/countries",
    name: "Countries",
    price: "600000",
    priceToken: "600000",
    description: "Country data — capital, population, flag, currencies",
    icon: "🌍",
    category: "Data",
  },
  {
    path: "/api/protected/hackernews",
    name: "Hacker News",
    price: "250000",
    priceToken: "250000",
    description: "Top stories from Hacker News",
    icon: "📰",
    category: "News",
  },
  {
    path: "/api/protected/worldtime",
    name: "World Time",
    price: "200000",
    priceToken: "200000",
    description: "Current time for any timezone worldwide",
    icon: "🕐",
    category: "Utility",
  },
  {
    path: "/api/protected/github",
    name: "GitHub Repos",
    price: "400000",
    priceToken: "400000",
    description: "Public repository metadata from GitHub",
    icon: "🐙",
    category: "Dev",
  },
  {
    path: "/api/protected/exchangerate",
    name: "Exchange Rates",
    price: "300000",
    priceToken: "300000",
    description: "Live currency exchange rates and conversions",
    icon: "💱",
    category: "Finance",
  },
  {
    path: "/api/protected/jokes",
    name: "Programming Jokes",
    price: "150000",
    priceToken: "150000",
    description: "Random programming and developer jokes",
    icon: "😄",
    category: "Fun",
  },
  {
    path: "/api/protected/quotes",
    name: "Inspirational Quotes",
    price: "200000",
    priceToken: "200000",
    description: "Curated inspirational and motivational quotes",
    icon: "💬",
    category: "Fun",
  },
  {
    path: "/api/protected/dictionary",
    name: "Dictionary",
    price: "250000",
    priceToken: "250000",
    description: "Word definitions, phonetics and example sentences",
    icon: "📖",
    category: "Language",
  },
  {
    path: "/api/protected/ipgeolocation",
    name: "IP Geolocation",
    price: "300000",
    priceToken: "300000",
    description: "Geolocate any IP address — country, city, ISP",
    icon: "📍",
    category: "Utility",
  },
  {
    path: "/api/protected/holidays",
    name: "Public Holidays",
    price: "250000",
    priceToken: "250000",
    description: "Public holidays for any country and year",
    icon: "🗓️",
    category: "Data",
  },
];

/** Lookup by path for O(1) access in middleware */
export const PROTECTED_APIS_BY_PATH = Object.fromEntries(
  PROTECTED_APIS.map((api) => [api.path, api])
);

/** Format tinybars as a human-readable HBAR string */
export function formatHbar(tinybars: string): string {
  const tb = Number(tinybars);
  if (tb < 1000) return `${tb} ℏ-t`;          // tiny: show raw tinybars
  const hbar = tb / 100_000_000;
  if (hbar < 0.001) return `${(hbar * 1000).toFixed(3)} mℏ`;
  return `${hbar.toFixed(6).replace(/\.?0+$/, "")} ℏ`;
}

/** Format micro-USDC (6 decimals) as $0.00 */
export function formatUsdc(microUsdc: string): string {
  const usdc = Number(microUsdc) / 1_000_000;
  if (usdc < 0.000_01) return `<$0.00001`;
  return `$${usdc.toFixed(usdc < 0.01 ? 5 : 2)}`;
}
