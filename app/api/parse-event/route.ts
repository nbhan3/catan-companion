import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { isClaudeConfigured, parseTurnEventFromText } from "@/lib/claude";

export async function POST(request: Request) {
  if (!isClaudeConfigured()) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY is not configured on this server." },
      { status: 501 }
    );
  }

  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const playerNames: string[] = Array.isArray(body?.playerNames) ? body.playerNames : [];

  if (!text) {
    return NextResponse.json({ error: "Missing `text` in request body." }, { status: 400 });
  }

  try {
    const parsed = await parseTurnEventFromText(text, playerNames);
    return NextResponse.json({ event: parsed });
  } catch (error) {
    return NextResponse.json({ error: describeError(error) }, { status: statusFor(error) });
  }
}

function statusFor(error: unknown): number {
  if (error instanceof Anthropic.RateLimitError) return 429;
  if (error instanceof Anthropic.AuthenticationError) return 502;
  if (error instanceof Anthropic.APIError) return 502;
  return 500;
}

function describeError(error: unknown): string {
  if (error instanceof Anthropic.APIError) return `Claude API error: ${error.message}`;
  if (error instanceof SyntaxError) return "Claude returned a response that wasn't valid JSON.";
  return "Failed to parse the turn description.";
}
