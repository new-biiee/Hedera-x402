import { NextResponse } from "next/server";
import { PROTECTED_APIS } from "@/lib/protected-apis-config";

export const dynamic = "force-dynamic";

/**
 * GET /api/pricing
 * Returns the full list of protected APIs with their current prices.
 * Used by the frontend to display the API selector with live pricing.
 */
export async function GET() {
  return NextResponse.json({ apis: PROTECTED_APIS });
}
