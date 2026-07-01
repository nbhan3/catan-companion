import { describe, expect, it } from "vitest";
import { generateStandardBoard } from "./catanLayout";
import {
  getBestSettlementSpots,
  getBuildRecommendation,
  getOpenVertices,
  getRobberRecommendation,
  getTradeRecommendations,
  pipsForNumber,
  pipsForVertex,
  scoreVertex,
} from "./optimizer";
import { emptyResources, GameState, Player } from "./types";

function baseState(): GameState {
  const board = generateStandardBoard();
  return {
    hexes: board.hexes,
    vertices: board.vertices,
    edges: board.edges,
    ports: board.ports,
    players: [],
    currentPlayerId: null,
    turnLog: [],
  };
}

describe("pipsForNumber", () => {
  it("matches the standard dot-probability weights", () => {
    expect(pipsForNumber(6)).toBe(5);
    expect(pipsForNumber(8)).toBe(5);
    expect(pipsForNumber(2)).toBe(1);
    expect(pipsForNumber(12)).toBe(1);
    expect(pipsForNumber(7)).toBe(0);
    expect(pipsForNumber(null)).toBe(0);
  });
});

describe("pipsForVertex / scoreVertex", () => {
  it("sums pips across all adjacent hexes for the center hex's vertices", () => {
    const state = baseState();
    const center = state.hexes.find((h) => h.q === 0 && h.r === 0)!;
    const vertex = state.vertices.find((v) => v.adjacentHexIds.includes(center.id))!;
    const hexesById = new Map(state.hexes.map((h) => [h.id, h]));
    const expectedPips = vertex.adjacentHexIds.reduce((sum, id) => {
      const hex = hexesById.get(id)!;
      return sum + pipsForNumber(hex.numberToken);
    }, 0);
    expect(pipsForVertex(vertex, hexesById)).toBe(expectedPips);
  });

  it("ignores a hex occupied by the robber", () => {
    const state = baseState();
    const hex = state.hexes.find((h) => h.numberToken === 6)!;
    const vertex = state.vertices.find((v) => v.adjacentHexIds.includes(hex.id))!;
    const hexesById = new Map(state.hexes.map((h) => [h.id, h]));

    const before = pipsForVertex(vertex, hexesById);
    hexesById.set(hex.id, { ...hex, hasRobber: true });
    const after = pipsForVertex(vertex, hexesById);
    expect(after).toBe(before - pipsForNumber(hex.numberToken));
  });

  it("scores a 3-resource vertex higher than a 1-resource vertex with equal pips", () => {
    const state = baseState();
    const scored = state.vertices.map((v) => scoreVertex(v, state));
    const threeResource = scored.find((s) => s.resourceDiversity === 3);
    const oneResource = scored.find((s) => s.resourceDiversity === 1 && s.pips === threeResource?.pips);
    if (threeResource && oneResource) {
      expect(threeResource.score).toBeGreaterThan(oneResource.score);
    }
  });
});

describe("getOpenVertices / getBestSettlementSpots", () => {
  it("excludes occupied vertices and their distance-rule neighbors", () => {
    const state = baseState();
    const target = state.vertices[0];
    state.vertices = state.vertices.map((v) =>
      v.id === target.id ? { ...v, building: { type: "settlement", playerId: "p1" } } : v
    );
    const open = getOpenVertices(state);
    expect(open.find((v) => v.id === target.id)).toBeUndefined();

    const adjacency = new Map<string, string[]>();
    for (const edge of state.edges) {
      const [a, b] = edge.vertexIds;
      if (!adjacency.has(a)) adjacency.set(a, []);
      if (!adjacency.has(b)) adjacency.set(b, []);
      adjacency.get(a)!.push(b);
      adjacency.get(b)!.push(a);
    }
    const neighborIds = adjacency.get(target.id) ?? [];
    for (const nid of neighborIds) {
      expect(open.find((v) => v.id === nid)).toBeUndefined();
    }
  });

  it("ranks the highest-pip open vertex first", () => {
    const state = baseState();
    const spots = getBestSettlementSpots(state, 54);
    for (let i = 1; i < spots.length; i++) {
      expect(spots[i - 1].score).toBeGreaterThanOrEqual(spots[i].score);
    }
  });
});

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: "p1",
    name: "Test",
    color: "#9C2B1E",
    resources: emptyResources(),
    victoryPoints: 0,
    knights: 0,
    ...overrides,
  };
}

describe("getBuildRecommendation", () => {
  it("recommends a city when the player has a settlement and can afford it", () => {
    const state = baseState();
    const player = makePlayer({ resources: { wood: 0, brick: 0, sheep: 0, wheat: 2, ore: 3 } });
    state.players = [player];
    const settlementVertex = state.vertices[0];
    state.vertices = state.vertices.map((v) =>
      v.id === settlementVertex.id ? { ...v, building: { type: "settlement", playerId: player.id } } : v
    );

    const recs = getBuildRecommendation(state, player.id);
    const city = recs.find((r) => r.action === "city");
    expect(city).toBeDefined();
    expect(city!.affordable).toBe(true);
  });

  it("always includes a dev-card fallback option", () => {
    const state = baseState();
    const player = makePlayer();
    state.players = [player];
    const recs = getBuildRecommendation(state, player.id);
    expect(recs.some((r) => r.action === "dev-card")).toBe(true);
  });
});

describe("getRobberRecommendation", () => {
  it("targets the hex touching the highest-VP opponent", () => {
    const state = baseState();
    const leader = makePlayer({ id: "leader", victoryPoints: 8 });
    const trailing = makePlayer({ id: "trailing", victoryPoints: 2 });
    state.players = [leader, trailing];

    const hexWithNumbers = state.hexes.filter((h) => h.numberToken !== null);
    const leaderHex = hexWithNumbers[0];
    const trailingHex = hexWithNumbers[1];
    const leaderVertex = state.vertices.find((v) => v.adjacentHexIds.includes(leaderHex.id))!;
    const trailingVertex = state.vertices.find(
      (v) => v.adjacentHexIds.includes(trailingHex.id) && v.id !== leaderVertex.id
    )!;

    state.vertices = state.vertices.map((v) => {
      if (v.id === leaderVertex.id) return { ...v, building: { type: "settlement", playerId: leader.id } };
      if (v.id === trailingVertex.id) return { ...v, building: { type: "settlement", playerId: trailing.id } };
      return v;
    });

    const recs = getRobberRecommendation(state, "someone-else");
    expect(recs[0].hexId).toBe(leaderHex.id);
  });
});

describe("getTradeRecommendations", () => {
  it("suggests trading surplus for a resource the player has none of", () => {
    const state = baseState();
    const player = makePlayer({ resources: { wood: 6, brick: 0, sheep: 0, wheat: 0, ore: 0 } });
    state.players = [player];
    const recs = getTradeRecommendations(state, player.id);
    expect(recs.some((r) => r.give === "wood")).toBe(true);
  });

  it("returns nothing when there's no clear surplus", () => {
    const state = baseState();
    const player = makePlayer({ resources: { wood: 1, brick: 1, sheep: 1, wheat: 1, ore: 1 } });
    state.players = [player];
    expect(getTradeRecommendations(state, player.id)).toHaveLength(0);
  });
});
