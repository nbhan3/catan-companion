export type Resource = "wood" | "brick" | "sheep" | "wheat" | "ore";
export type HexType = Resource | "desert";

export interface Hex {
  id: string; // axial coord string, e.g. "0,-1"
  q: number;
  r: number;
  type: HexType;
  numberToken: number | null; // 2-12, null for desert
  hasRobber: boolean;
}

export interface Port {
  id: string;
  resource: Resource | "any";
  ratio: 2 | 3;
  vertexIds: [string, string]; // the two vertices it touches
}

export type BuildingType = "settlement" | "city";

export interface Vertex {
  id: string;
  adjacentHexIds: string[]; // 1-3 hexes touching this corner
  building: { type: BuildingType; playerId: string } | null;
}

export interface Edge {
  id: string;
  vertexIds: [string, string];
  road: { playerId: string } | null;
}

export interface Player {
  id: string;
  name: string;
  color: string;
  resources: Record<Resource, number>;
  victoryPoints: number;
  knights: number;
}

export interface GameState {
  hexes: Hex[];
  vertices: Vertex[];
  edges: Edge[];
  ports: Port[];
  players: Player[];
  currentPlayerId: string | null;
  turnLog: TurnEvent[];
}

export type TurnEventType = "roll" | "build" | "trade" | "robber" | "manual-note";

export interface TurnEvent {
  id: string;
  timestamp: number;
  type: TurnEventType;
  summary: string;
  raw?: Record<string, unknown>;
}

export const RESOURCES: Resource[] = ["wood", "brick", "sheep", "wheat", "ore"];

export function emptyResources(): Record<Resource, number> {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

// --- Scored recommendation shapes surfaced by lib/optimizer.ts ---

export interface VertexScore {
  vertexId: string;
  pips: number;
  resourceDiversity: number; // count of distinct resources touched
  resourcesTouched: Resource[];
  portAccess: Port | null;
  score: number;
  reasoning: string;
}

export type BuildAction = "road" | "settlement" | "city" | "dev-card";

export interface BuildRecommendation {
  action: BuildAction;
  targetId: string | null; // vertexId or edgeId this action applies to, if any
  score: number;
  reasoning: string;
  affordable: boolean;
}

export interface RobberRecommendation {
  hexId: string;
  score: number;
  reasoning: string;
}

export interface TradeRecommendation {
  give: Resource;
  receive: Resource;
  ratio: string; // e.g. "3:1 bank", "2:1 port", "player trade"
  reasoning: string;
}
