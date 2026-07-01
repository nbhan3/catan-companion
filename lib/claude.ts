import Anthropic from "@anthropic-ai/sdk";
import { RESOURCES } from "./types";

const MODEL = "claude-opus-4-8";

let client: Anthropic | null = null;

export function isClaudeConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

function getClient(): Anthropic {
  if (!client) {
    client = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment
  }
  return client;
}

// --- Free-text turn parsing (Phase 3: QuickEntry) ---

export interface ParsedTurnEvent {
  type: "roll" | "build" | "trade" | "robber" | "manual-note";
  summary: string;
  confidence: "high" | "medium" | "low";
  diceRoll: number | null;
  playerName: string | null;
  buildAction: "road" | "settlement" | "city" | "dev-card" | null;
  tradeGive: string | null;
  tradeReceive: string | null;
  tradeQty: number | null;
}

const TURN_EVENT_SCHEMA = {
  type: "object",
  properties: {
    type: { type: "string", enum: ["roll", "build", "trade", "robber", "manual-note"] },
    summary: { type: "string" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    diceRoll: { anyOf: [{ type: "integer" }, { type: "null" }] },
    playerName: { anyOf: [{ type: "string" }, { type: "null" }] },
    buildAction: {
      anyOf: [{ type: "string", enum: ["road", "settlement", "city", "dev-card"] }, { type: "null" }],
    },
    tradeGive: { anyOf: [{ type: "string", enum: RESOURCES }, { type: "null" }] },
    tradeReceive: { anyOf: [{ type: "string", enum: RESOURCES }, { type: "null" }] },
    tradeQty: { anyOf: [{ type: "integer" }, { type: "null" }] },
  },
  required: [
    "type",
    "summary",
    "confidence",
    "diceRoll",
    "playerName",
    "buildAction",
    "tradeGive",
    "tradeReceive",
    "tradeQty",
  ],
  additionalProperties: false,
} as const;

export async function parseTurnEventFromText(text: string, playerNames: string[]): Promise<ParsedTurnEvent> {
  const response = await getClient().messages.create({
    model: MODEL,
    max_tokens: 1024,
    output_config: {
      effort: "low", // short, scoped extraction task — not intelligence-sensitive
      format: { type: "json_schema", schema: TURN_EVENT_SCHEMA },
    },
    system:
      "You convert a short, informal Catan turn description into structured data. " +
      "Known players in this game: " +
      (playerNames.join(", ") || "none yet") +
      ". If a field doesn't apply, use null. Keep `summary` a short, human-readable restatement of the turn.",
    messages: [{ role: "user", content: text }],
  });

  return extractJson<ParsedTurnEvent>(response);
}

// --- Image-to-boardstate parsing (Phase 3: ImageUploadPanel) ---

export interface ParsedBoardHex {
  resource: "wood" | "brick" | "sheep" | "wheat" | "ore" | "desert" | "unknown";
  numberToken: number | null;
  hasRobber: boolean;
  confidence: "high" | "low";
}

const BOARD_PARSE_SCHEMA = {
  type: "object",
  properties: {
    hexes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          resource: {
            type: "string",
            enum: ["wood", "brick", "sheep", "wheat", "ore", "desert", "unknown"],
          },
          numberToken: { anyOf: [{ type: "integer" }, { type: "null" }] },
          hasRobber: { type: "boolean" },
          confidence: { type: "string", enum: ["high", "low"] },
        },
        required: ["resource", "numberToken", "hasRobber", "confidence"],
        additionalProperties: false,
      },
    },
  },
  required: ["hexes"],
  additionalProperties: false,
} as const;

export async function parseBoardFromImage(
  base64Data: string,
  mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif"
): Promise<ParsedBoardHex[]> {
  const response = await getClient().messages.create({
    model: MODEL,
    max_tokens: 4096,
    output_config: {
      effort: "medium", // image understanding across 19 tiles is non-trivial
      format: { type: "json_schema", schema: BOARD_PARSE_SCHEMA },
    },
    system:
      "You read a photo or screenshot of a Catan board and report each hex tile's resource, " +
      "number token, and whether the robber sits on it. The standard board has 19 hexes arranged " +
      "in rows of 3, 4, 5, 4, 3 (top to bottom). Report hexes in that exact reading order: row by " +
      "row top-to-bottom, left-to-right within each row. If a tile is unclear, use resource " +
      '"unknown" and confidence "low" rather than guessing.',
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: base64Data } },
          { type: "text", text: "Read this Catan board and report all 19 hexes in row-major order." },
        ],
      },
    ],
  });

  const parsed = extractJson<{ hexes: ParsedBoardHex[] }>(response);
  return parsed.hexes;
}

function extractJson<T>(response: Anthropic.Message): T {
  const textBlock = response.content.find((block): block is Anthropic.TextBlock => block.type === "text");
  if (!textBlock) {
    throw new Error("Claude returned no text content to parse.");
  }
  return JSON.parse(textBlock.text) as T;
}
