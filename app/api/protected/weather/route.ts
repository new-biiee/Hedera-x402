import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * WMO Weather interpretation codes → human-readable condition string.
 * https://open-meteo.com/en/docs#weathervariables
 */
const WMO_CONDITIONS: Record<number, string> = {
  0:  "Clear Sky",
  1:  "Mainly Clear",
  2:  "Partly Cloudy",
  3:  "Overcast",
  45: "Foggy",
  48: "Icy Fog",
  51: "Light Drizzle",
  53: "Moderate Drizzle",
  55: "Dense Drizzle",
  56: "Freezing Drizzle",
  57: "Heavy Freezing Drizzle",
  61: "Slight Rain",
  63: "Moderate Rain",
  65: "Heavy Rain",
  66: "Freezing Rain",
  67: "Heavy Freezing Rain",
  71: "Slight Snowfall",
  73: "Moderate Snowfall",
  75: "Heavy Snowfall",
  77: "Snow Grains",
  80: "Slight Rain Showers",
  81: "Moderate Rain Showers",
  82: "Violent Rain Showers",
  85: "Slight Snow Showers",
  86: "Heavy Snow Showers",
  95: "Thunderstorm",
  96: "Thunderstorm with Slight Hail",
  99: "Thunderstorm with Heavy Hail",
};

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function wmoToCondition(code: number): string {
  return WMO_CONDITIONS[code] ?? "Unknown";
}

/**
 * GET /api/protected/weather
 *
 * Real weather data for any city worldwide via Open-Meteo (free, no API key).
 *
 * Query params:
 *   - location | city  — city name, e.g. "London", "Tokyo", "New York" (default: San Francisco)
 *
 * Flow:
 *   1. Geocode the city name → lat/lon via Open-Meteo Geocoding API
 *   2. Fetch current weather + 5-day forecast from Open-Meteo Forecast API
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const location = (
    searchParams.get("location") ??
    searchParams.get("city") ??
    "San Francisco"
  ).trim();

  console.log("[Weather Route] Request URL:", request.url);
  console.log("[Weather Route] Resolved location:", location);

  // ── Step 1: Geocode the city name ──────────────────────────────────────────
  let latitude: number;
  let longitude: number;
  let cityName: string;
  let country: string;
  let timezone: string;

  try {
    const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
    geoUrl.searchParams.set("name", location);
    geoUrl.searchParams.set("count", "1");
    geoUrl.searchParams.set("language", "en");
    geoUrl.searchParams.set("format", "json");

    const geoRes = await fetch(geoUrl.toString(), {
      headers: { Accept: "application/json" },
    });

    if (!geoRes.ok) {
      throw new Error(`Geocoding service returned ${geoRes.status}`);
    }

    const geoData = await geoRes.json();

    if (!geoData.results?.length) {
      return NextResponse.json(
        {
          error: "Location not found",
          message: `No results found for "${location}". Try a different city name like "London" or "Tokyo".`,
        },
        { status: 404 }
      );
    }

    const place = geoData.results[0];
    latitude  = place.latitude;
    longitude = place.longitude;
    cityName  = place.name;
    country   = place.country ?? "";
    timezone  = place.timezone ?? "auto";
  } catch (error: any) {
    return NextResponse.json(
      { error: "Geocoding failed", message: error?.message ?? "Unknown error" },
      { status: 500 }
    );
  }

  // ── Step 2: Fetch weather ─────────────────────────────────────────────────
  try {
    const weatherUrl = new URL("https://api.open-meteo.com/v1/forecast");
    weatherUrl.searchParams.set("latitude",  String(latitude));
    weatherUrl.searchParams.set("longitude", String(longitude));
    weatherUrl.searchParams.set(
      "current",
      "temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code,precipitation"
    );
    weatherUrl.searchParams.set(
      "daily",
      "temperature_2m_max,temperature_2m_min,weather_code,precipitation_sum"
    );
    weatherUrl.searchParams.set("timezone", timezone);
    weatherUrl.searchParams.set("forecast_days", "5");

    const weatherRes = await fetch(weatherUrl.toString(), {
      headers: { Accept: "application/json" },
    });

    if (!weatherRes.ok) {
      throw new Error(`Open-Meteo returned ${weatherRes.status}`);
    }

    const data = await weatherRes.json();
    const current = data.current ?? {};
    const daily   = data.daily ?? {};

    const forecast = (daily.time ?? []).map((date: string, idx: number) => {
      const d = new Date(date + "T00:00:00");
      return {
        day:           DAYS[d.getDay()],
        date,
        high:          Math.round(daily.temperature_2m_max?.[idx] ?? 0),
        low:           Math.round(daily.temperature_2m_min?.[idx] ?? 0),
        conditions:    wmoToCondition(daily.weather_code?.[idx] ?? 0),
        precipitation: daily.precipitation_sum?.[idx] ?? 0,
      };
    });

    return NextResponse.json({
      location:    `${cityName}, ${country}`,
      coordinates: { latitude, longitude },
      timezone:    data.timezone ?? timezone,
      temperature: Math.round(current.temperature_2m ?? 0),
      feelsLike:   Math.round(current.apparent_temperature ?? 0),
      conditions:  wmoToCondition(current.weather_code ?? 0),
      humidity:    current.relative_humidity_2m ?? null,
      windSpeed:   current.wind_speed_10m ?? null,
      precipitation: current.precipitation ?? 0,
      forecast,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Failed to fetch weather", message: error?.message ?? "Unknown error" },
      { status: 500 }
    );
  }
}
