import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { isClaudeConfigured, parseBoardFromImage } from "@/lib/claude";

const ALLOWED_MEDIA_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export async function POST(request: Request) {
  if (!isClaudeConfigured()) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY is not configured on this server." },
      { status: 501 }
    );
  }

  const body = await request.json().catch(() => null);
  const imageBase64 = typeof body?.imageBase64 === "string" ? body.imageBase64 : "";
  const mediaType = typeof body?.mediaType === "string" ? body.mediaType : "";

  if (!imageBase64 || !ALLOWED_MEDIA_TYPES.has(mediaType)) {
    return NextResponse.json(
      { error: "Request must include `imageBase64` and a supported `mediaType` (jpeg/png/webp/gif)." },
      { status: 400 }
    );
  }

  try {
    const hexes = await parseBoardFromImage(imageBase64, mediaType as "image/jpeg" | "image/png" | "image/webp" | "image/gif");
    if (hexes.length !== 19) {
      return NextResponse.json(
        {
          error: `Expected 19 hexes but Claude reported ${hexes.length}. Try a clearer or more complete photo.`,
          hexes,
        },
        { status: 422 }
      );
    }
    return NextResponse.json({ hexes });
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
  return "Failed to parse the board image.";
}
