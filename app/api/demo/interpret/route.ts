import { NextRequest, NextResponse } from 'next/server';
import { PROTECTED_APIS } from '@/lib/protected-apis-config';
import { isGitHubModel, invokeGitHubModel } from '@/lib/agent/github-models';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

/**
 * POST /api/demo/interpret
 * Interprets a natural language query and returns which protected API to call.
 * No auth required — used by the public demo page.
 *
 * Uses a richer prompt (id + name + description) than the shared llm-chat.ts
 * helper so the demo agent is more flexible with phrasing.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { message, llm = 'gemini-2.5-flash' } = body;

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'message is required' }, { status: 400 });
    }

    // Translate display model names to actual Gemini API model names
    const modelMap: Record<string, string> = {
      'gemini-2.5-flash': 'gemini-2.5-flash',
    };
    const resolvedLlm = modelMap[llm] ?? llm;

    // Build a rich API catalog: id | name | description
    const apiCatalog = PROTECTED_APIS.map((api) => {
      const id = api.path.replace('/api/protected/', '');
      return `${id} | ${api.name} | ${api.description}`;
    }).join('\n');

    const prompt = `You are a helpful assistant that maps user requests to the correct API.

Available APIs (id | name | description):
${apiCatalog}

User request: "${message}"

Rules:
- Pure greetings or small talk (e.g. "hello", "how are you", "thanks") → shouldCallAPI=false and set a friendly conversationalResponse
- Any request for data, information, facts, or results → shouldCallAPI=true with the best matching apiId
- When the user says something like "get me X", "show me X", "what is the X", "fetch X" — always set shouldCallAPI=true
- Return ONLY valid JSON, no markdown, no explanation:
{"shouldCallAPI":boolean,"apiId":"matching-api-id-or-null","conversationalResponse":"brief response"}
- If you can't confidently match to an API, set shouldCallAPI=false and provide a helpful conversationalResponse suggesting what the user can ask for.`;

    let result: { shouldCallAPI: boolean; apiId: string | null; conversationalResponse: string; llmUsed: string };

    try {
      if (isGitHubModel(resolvedLlm)) {
        const content = await invokeGitHubModel(prompt, resolvedLlm, { temperature: 0.2 });
        result = parseResult(content, resolvedLlm);
      } else if (process.env.GEMINI_API_KEY && resolvedLlm !== 'keyword') {
        const model = new ChatGoogleGenerativeAI({
          modelName: resolvedLlm,
          temperature: 0.2,
          apiKey: process.env.GEMINI_API_KEY,
        });
        const response = await model.invoke(prompt);
        result = parseResult(response.content?.toString() ?? '', resolvedLlm);
      } else {
        result = keywordFallback(message);
      }
    } catch (err) {
      console.warn('[demo/interpret] LLM failed, using keyword fallback:', err);
      result = keywordFallback(message);
    }

    // Resolve the full API definition for pricing/display
    const apiDef = result.apiId
      ? PROTECTED_APIS.find(
          (a) => a.path.replace('/api/protected/', '') === result.apiId
        )
      : null;

    // If the LLM returned an apiId that doesn't exist, treat as conversational
    if (result.apiId && !apiDef) {
      result.shouldCallAPI = false;
    }

    return NextResponse.json({
      shouldCallAPI: result.shouldCallAPI && !!apiDef,
      apiId: apiDef ? result.apiId : null,
      apiName: apiDef?.name ?? null,
      apiIcon: apiDef?.icon ?? null,
      apiPath: apiDef?.path ?? null,
      price: apiDef?.price ?? null,
      priceToken: apiDef?.priceToken ?? null,
      apiDescription: apiDef?.description ?? null,
      apiCategory: apiDef?.category ?? null,
      conversationalResponse: result.conversationalResponse,
      llmUsed: result.llmUsed,
    });
  } catch (error: any) {
    console.error('[demo/interpret] error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────

function parseResult(
  content: string,
  modelUsed: string
): { shouldCallAPI: boolean; apiId: string | null; conversationalResponse: string; llmUsed: string } {
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        shouldCallAPI: parsed.shouldCallAPI === true,
        apiId: parsed.apiId && parsed.apiId !== 'null' ? parsed.apiId : null,
        conversationalResponse: parsed.conversationalResponse || "I'm not sure how to help with that. Try asking about weather, exchange rates, news, jokes, or other topics!",
        llmUsed: modelUsed,
      };
    }
  } catch {
    // fall through
  }
  return keywordFallback('');
}

/**
 * Comprehensive keyword fallback — covers all 17 protected APIs.
 * Only triggers "greeting" when the query is a short pure greeting,
 * not when it starts with "hey" but contains a data request.
 */
function keywordFallback(query: string): {
  shouldCallAPI: boolean;
  apiId: string | null;
  conversationalResponse: string;
  llmUsed: string;
} {
  const q = query.toLowerCase().trim();
  const words = q.split(/\s+/);

  // Pure greeting: 1-3 words and starts with a greeting word — no additional request
  const greetingWords = ['hello', 'hi', 'hey', 'howdy', 'greetings', 'yo', 'sup'];
  const casualWords = ['thanks', 'thank you', 'ok', 'okay', 'cool', 'nice', 'alright', 'how are you', "what's up", 'bye', 'goodbye'];
  const isPureGreeting =
    (words.length <= 3 && greetingWords.some((g) => q === g || q.startsWith(g + ' '))) ||
    casualWords.some((c) => q === c);

  if (isPureGreeting) {
    return {
      shouldCallAPI: false,
      apiId: null,
      conversationalResponse:
        "Hello! I'm your demo agent. Ask me for data — weather, exchange rates, jokes, news, GitHub repos, country info, and more. I'll handle the payment automatically!",
      llmUsed: 'keyword',
    };
  }

  // Match patterns to API ids
  const patterns: Array<{ keywords: string[]; id: string }> = [
    { keywords: ['exchange rate', 'forex', 'currency', 'convert currency', 'usd', 'eur', 'gbp', 'jpy', 'fx rate', 'foreign exchange'], id: 'exchangerate' },
    { keywords: ['weather', 'temperature', 'forecast', 'rain', 'sunny', 'climate', 'humidity', 'wind', 'celsius', 'fahrenheit'], id: 'weather' },
    { keywords: ['open-meteo', 'openmeteo', 'high-resolution forecast', 'detailed forecast', 'hourly forecast'], id: 'openmeteo' },
    { keywords: ['hacker news', 'hackernews', 'hn ', 'tech news', 'startup news', 'top stories', 'trending tech'], id: 'hackernews' },
    { keywords: ['joke', 'funny', 'laugh', 'humour', 'humor', 'pun', 'programming joke', 'dev joke'], id: 'jokes' },
    { keywords: ['quote', 'inspiration', 'motivat', 'wisdom', 'saying', 'motto'], id: 'quotes' },
    { keywords: ['dog', 'puppy', 'canine', 'doggo', 'pooch', 'woof'], id: 'dogs' },
    { keywords: ['cat fact', 'catfact', 'feline', 'kitten', 'meow', 'cat info'], id: 'catfacts' },
    { keywords: ['define ', 'definition', 'meaning of', 'what does', 'dictionary', 'word for', 'synonym', 'antonym'], id: 'dictionary' },
    { keywords: ['ip address', 'ip location', 'geolocation', 'geolocate', 'where is this ip', 'my ip'], id: 'ipgeolocation' },
    { keywords: ['holiday', 'public holiday', 'national day', 'bank holiday', 'day off'], id: 'holidays' },
    { keywords: ['time zone', 'timezone', 'world time', 'current time in', 'what time is it in', 'local time'], id: 'worldtime' },
    { keywords: ['github', 'repository', 'repo', 'git repo', 'open source', 'code repo'], id: 'github' },
    { keywords: ['country', 'countries', 'capital city', 'population of', 'flag of', 'currency of', 'nation'], id: 'countries' },
    { keywords: ['random user', 'fake profile', 'generated user', 'user profile', 'random person'], id: 'randomuser' },
    { keywords: ['random data', 'random number', 'uuid', 'generate id', 'random uuid', 'random value'], id: 'random' },
    { keywords: ['placeholder', 'test data', 'mock data', 'fake api', 'json placeholder', 'sample data'], id: 'jsonplaceholder' },
  ];

  for (const { keywords, id } of patterns) {
    if (keywords.some((kw) => q.includes(kw))) {
      return {
        shouldCallAPI: true,
        apiId: id,
        conversationalResponse: `Sure, let me fetch that for you!`,
        llmUsed: 'keyword',
      };
    }
  }

  // Stock / finance fallback — exchange rates are the closest match
  if (q.includes('stock') || q.includes('price') || q.includes('market') || q.includes('tsla') || q.includes('nasdaq') || q.includes('nyse')) {
    return {
      shouldCallAPI: true,
      apiId: 'exchangerate',
      conversationalResponse: "I'll fetch current exchange rate data — it's the closest financial data I have available.",
      llmUsed: 'keyword',
    };
  }

  return {
    shouldCallAPI: false,
    apiId: null,
    conversationalResponse:
      "I'm not sure which API to use for that. Try asking about weather, exchange rates, jokes, news, GitHub repos, countries, or world time!",
    llmUsed: 'keyword',
  };
}
