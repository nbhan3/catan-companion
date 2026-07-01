import { buildVertexAdjacency } from "./catanLayout";
import {
  BuildAction,
  BuildRecommendation,
  GameState,
  Hex,
  Player,
  Port,
  Resource,
  RESOURCES,
  RobberRecommendation,
  TradeRecommendation,
  Vertex,
  VertexScore,
} from "./types";

/**
 * Standard Catan dot-probability weights: how many ways each number can be
 * rolled with two dice, out of 36. 7 is excluded (robber territory, not a
 * production number).
 */
export const PIP_WEIGHTS: Record<number, number> = {
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  8: 5,
  9: 4,
  10: 3,
  11: 2,
  12: 1,
};

export function pipsForNumber(numberToken: number | null): number {
  if (numberToken === null) return 0;
  return PIP_WEIGHTS[numberToken] ?? 0;
}

function hexMap(hexes: Hex[]): Map<string, Hex> {
  return new Map(hexes.map((h) => [h.id, h]));
}

export function pipsForVertex(vertex: Vertex, hexesById: Map<string, Hex>): number {
  return vertex.adjacentHexIds.reduce((sum, hexId) => {
    const hex = hexesById.get(hexId);
    if (!hex || hex.hasRobber) return sum;
    return sum + pipsForNumber(hex.numberToken);
  }, 0);
}

export function resourcesTouchedByVertex(vertex: Vertex, hexesById: Map<string, Hex>): Resource[] {
  const seen = new Set<Resource>();
  for (const hexId of vertex.adjacentHexIds) {
    const hex = hexesById.get(hexId);
    if (hex && hex.type !== "desert") seen.add(hex.type);
  }
  return Array.from(seen);
}

export function portForVertex(vertexId: string, ports: Port[]): Port | null {
  return ports.find((port) => port.vertexIds.includes(vertexId)) ?? null;
}

/**
 * Vertices where a settlement is legal right now: unoccupied, and — per
 * Catan's "distance rule" — not directly connected by a single road edge to
 * any other occupied vertex.
 */
export function getOpenVertices(state: GameState): Vertex[] {
  const adjacency = buildVertexAdjacency(state.edges);
  const occupied = new Set(state.vertices.filter((v) => v.building !== null).map((v) => v.id));

  return state.vertices.filter((vertex) => {
    if (occupied.has(vertex.id)) return false;
    const neighbors = adjacency.get(vertex.id) ?? [];
    return !neighbors.some((n) => occupied.has(n));
  });
}

// Heuristic weights for spot scoring — diversity and port access matter, but
// raw pip count (expected resource rolls per turn) still dominates. Tuned by
// feel rather than simulation; see README "Decisions".
const DIVERSITY_WEIGHT = 1.5;
const GENERIC_PORT_BONUS = 1;
const SPECIFIC_PORT_BONUS = 2;

export function scoreVertex(vertex: Vertex, state: GameState): VertexScore {
  const hexesById = hexMap(state.hexes);
  const pips = pipsForVertex(vertex, hexesById);
  const resourcesTouched = resourcesTouchedByVertex(vertex, hexesById);
  const port = portForVertex(vertex.id, state.ports);
  const portBonus = port ? (port.resource === "any" ? GENERIC_PORT_BONUS : SPECIFIC_PORT_BONUS) : 0;
  const score = pips + resourcesTouched.length * DIVERSITY_WEIGHT + portBonus;

  const reasoningParts: string[] = [
    `${pips} pip${pips === 1 ? "" : "s"} across ${resourcesTouched.length || "no"} resource${
      resourcesTouched.length === 1 ? "" : "s"
    }${resourcesTouched.length ? ` (${resourcesTouched.join("/")})` : ""}`,
  ];
  if (port) {
    reasoningParts.push(
      port.resource === "any" ? "adjacent to a 3:1 port" : `adjacent to a 2:1 ${port.resource} port`
    );
  }

  return {
    vertexId: vertex.id,
    pips,
    resourceDiversity: resourcesTouched.length,
    resourcesTouched,
    portAccess: port,
    score,
    reasoning: reasoningParts.join(", "),
  };
}

export function getBestSettlementSpots(state: GameState, topN: number = 5): VertexScore[] {
  const open = getOpenVertices(state);
  return open
    .map((vertex) => scoreVertex(vertex, state))
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);
}

// --- Phase 2: build / robber / trade advisors ---

export const BUILD_COSTS: Record<BuildAction, Partial<Record<Resource, number>>> = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
  "dev-card": { sheep: 1, wheat: 1, ore: 1 },
};

export function canAfford(player: Player, action: BuildAction): boolean {
  const cost = BUILD_COSTS[action];
  return Object.entries(cost).every(([resource, amount]) => player.resources[resource as Resource] >= (amount ?? 0));
}

function playerVertices(state: GameState, playerId: string): Vertex[] {
  return state.vertices.filter((v) => v.building?.playerId === playerId);
}

function playerRoadEndpoints(state: GameState, playerId: string): Set<string> {
  const endpoints = new Set<string>();
  for (const edge of state.edges) {
    if (edge.road?.playerId === playerId) {
      endpoints.add(edge.vertexIds[0]);
      endpoints.add(edge.vertexIds[1]);
    }
  }
  return endpoints;
}

/**
 * Scores each buildable action for the given player. Heuristic, not a full
 * game-tree search: it approximates "how much does this move advance me"
 * using pip value of what's gained, and falls back to dev-card as a modest
 * baseline flexible play. Unaffordable actions are still scored (useful for
 * "build toward X") but flagged via `affordable`.
 */
export function getBuildRecommendation(state: GameState, playerId: string): BuildRecommendation[] {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return [];

  const hexesById = hexMap(state.hexes);
  const recommendations: Omit<BuildRecommendation, "affordable">[] = [];

  // City: upgrade the player's highest-pip settlement.
  const settlements = playerVertices(state, playerId).filter((v) => v.building?.type === "settlement");
  if (settlements.length > 0) {
    const best = settlements
      .map((v) => ({ vertex: v, pips: pipsForVertex(v, hexesById) }))
      .sort((a, b) => b.pips - a.pips)[0];
    recommendations.push({
      action: "city",
      targetId: best.vertex.id,
      score: best.pips * 2, // a city doubles that spot's production
      reasoning: `Upgrading your ${best.pips}-pip settlement to a city doubles its output.`,
    });
  }

  // Settlement: best open vertex reachable from the player's road network.
  const roadEndpoints = playerRoadEndpoints(state, playerId);
  const adjacency = buildVertexAdjacency(state.edges);
  const reachableOpenSpots = getBestSettlementSpots(state, 54).filter((spot) => {
    const neighbors = adjacency.get(spot.vertexId) ?? [];
    return neighbors.some((n) => roadEndpoints.has(n)) || roadEndpoints.has(spot.vertexId);
  });
  if (reachableOpenSpots.length > 0) {
    const best = reachableOpenSpots[0];
    recommendations.push({
      action: "settlement",
      targetId: best.vertexId,
      score: best.score,
      reasoning: `Your road network can reach a ${best.pips}-pip open spot: ${best.reasoning}.`,
    });
  }

  // Road: push toward the best open vertex not yet reachable.
  const bestOverall = getBestSettlementSpots(state, 1)[0];
  if (bestOverall && !reachableOpenSpots.some((s) => s.vertexId === bestOverall.vertexId)) {
    recommendations.push({
      action: "road",
      targetId: null,
      score: bestOverall.score * 0.6,
      reasoning: `Extending your roads opens the path toward a ${bestOverall.pips}-pip spot (${bestOverall.reasoning}).`,
    });
  } else if (settlements.length > 0) {
    recommendations.push({
      action: "road",
      targetId: null,
      score: 3,
      reasoning: "A road keeps your network flexible even without an immediate target.",
    });
  }

  // Dev card: modest, always-available baseline (VP chance, knight, etc).
  recommendations.push({
    action: "dev-card",
    targetId: null,
    score: 4,
    reasoning: "Flexible play: chance at a knight, VP, or monopoly/road-building card.",
  });

  return recommendations
    .map((r) => ({ ...r, affordable: canAfford(player, r.action) }))
    .sort((a, b) => Number(b.affordable) - Number(a.affordable) || b.score - a.score);
}

/**
 * Suggests where to move the robber: maximizes damage to the highest-VP
 * opponents touching that hex while minimizing damage to the active player.
 * `weight` per opponent scales with their victory points, so the leader gets
 * targeted preferentially.
 */
export function getRobberRecommendation(state: GameState, activePlayerId: string): RobberRecommendation[] {
  const hexesById = hexMap(state.hexes);
  const results: RobberRecommendation[] = [];

  for (const hex of state.hexes) {
    if (hex.type === "desert" || hex.hasRobber) continue;
    const pips = pipsForNumber(hex.numberToken);
    if (pips === 0) continue;

    const touchingVertices = state.vertices.filter((v) => v.adjacentHexIds.includes(hex.id) && v.building);

    let opponentDamage = 0;
    let selfDamage = 0;
    const opponentNames = new Set<string>();

    for (const vertex of touchingVertices) {
      const building = vertex.building!;
      const owner = state.players.find((p) => p.id === building.playerId);
      if (!owner) continue;
      const multiplier = building.type === "city" ? 2 : 1;
      if (owner.id === activePlayerId) {
        selfDamage += pips * multiplier;
      } else {
        const leaderWeight = 1 + owner.victoryPoints * 0.5;
        opponentDamage += pips * multiplier * leaderWeight;
        opponentNames.add(owner.name);
      }
    }

    if (opponentNames.size === 0 && selfDamage === 0) continue; // pointless move

    results.push({
      hexId: hex.id,
      score: opponentDamage - selfDamage,
      reasoning:
        opponentNames.size > 0
          ? `Hits ${Array.from(opponentNames).join(", ")} on a ${pips}-pip hex${
              selfDamage > 0 ? ", with some cost to your own production" : ""
            }.`
          : `Blocks a ${pips}-pip hex with no one else on it — low value.`,
    });
  }

  return results.sort((a, b) => b.score - a.score);
}

// Bank trade is always 4:1; ports improve on that per their ratio.
const BANK_RATIO = 4;

/**
 * Compares the active player's resource surplus against the cheapest
 * affordable-soon build, and suggests trades to close the gap. Surplus
 * threshold and "soon" targets are heuristic (see README "Decisions").
 */
export function getTradeRecommendations(state: GameState, playerId: string): TradeRecommendation[] {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return [];

  const playerPorts = state.vertices
    .filter((v) => v.building?.playerId === playerId)
    .map((v) => portForVertex(v.id, state.ports))
    .filter((p): p is Port => p !== null);

  const bestRatioFor = (resource: Resource): number => {
    const specific = playerPorts.find((p) => p.resource === resource);
    if (specific) return specific.ratio;
    const generic = playerPorts.find((p) => p.resource === "any");
    if (generic) return generic.ratio;
    return BANK_RATIO;
  };

  const SURPLUS_THRESHOLD = 4;
  const surplus = RESOURCES.filter((r) => player.resources[r] >= SURPLUS_THRESHOLD);
  const deficits = RESOURCES.filter((r) => player.resources[r] === 0);

  if (surplus.length === 0 || deficits.length === 0) return [];

  const recommendations: TradeRecommendation[] = [];
  for (const give of surplus) {
    for (const receive of deficits) {
      const ratio = bestRatioFor(give);
      const label = ratio === BANK_RATIO ? `${ratio}:1 bank` : ratio === 2 ? "2:1 port" : "3:1 port";
      recommendations.push({
        give,
        receive,
        ratio: label,
        reasoning: `You're sitting on ${player.resources[give]} ${give} but have no ${receive} — trade at ${label}.`,
      });
    }
  }
  return recommendations;
}
