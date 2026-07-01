import { describe, expect, it } from "vitest";
import { axialNeighbors, buildVertexAdjacency, generateAxialCoords, generateStandardBoard } from "./catanLayout";

describe("generateAxialCoords", () => {
  it("produces exactly 19 hexes for a radius-2 board", () => {
    expect(generateAxialCoords(2)).toHaveLength(19);
  });

  it("respects the cube-coordinate constraint |q|,|r|,|q+r| <= radius", () => {
    for (const { q, r } of generateAxialCoords(2)) {
      expect(Math.abs(q)).toBeLessThanOrEqual(2);
      expect(Math.abs(r)).toBeLessThanOrEqual(2);
      expect(Math.abs(q + r)).toBeLessThanOrEqual(2);
    }
  });
});

describe("generateStandardBoard", () => {
  const board = generateStandardBoard();

  it("has 19 hexes, 54 vertices, 72 edges, 9 ports — the official Catan counts", () => {
    expect(board.hexes).toHaveLength(19);
    expect(board.vertices).toHaveLength(54);
    expect(board.edges).toHaveLength(72);
    expect(board.ports).toHaveLength(9);
  });

  it("gives every hex a unique id and exactly one desert with the robber", () => {
    const ids = new Set(board.hexes.map((h) => h.id));
    expect(ids.size).toBe(19);
    const deserts = board.hexes.filter((h) => h.type === "desert");
    expect(deserts).toHaveLength(1);
    expect(deserts[0].hasRobber).toBe(true);
    expect(board.hexes.filter((h) => h.hasRobber)).toHaveLength(1);
  });

  it("matches the official resource distribution", () => {
    const counts: Record<string, number> = {};
    for (const hex of board.hexes) counts[hex.type] = (counts[hex.type] ?? 0) + 1;
    expect(counts).toEqual({ wood: 4, wheat: 4, sheep: 4, brick: 3, ore: 3, desert: 1 });
  });

  it("matches the official number-token distribution", () => {
    const tokens = board.hexes.map((h) => h.numberToken).filter((n): n is number => n !== null);
    const counts: Record<number, number> = {};
    for (const t of tokens) counts[t] = (counts[t] ?? 0) + 1;
    expect(counts).toEqual({ 2: 1, 3: 2, 4: 2, 5: 2, 6: 2, 8: 2, 9: 2, 10: 2, 11: 2, 12: 1 });
  });

  it("never places two 6s or two 8s (or a 6 next to an 8) on adjacent hexes", () => {
    const hexByCoord = new Map(board.hexes.map((h) => [`${h.q},${h.r}`, h]));
    const hot = (n: number | null) => n === 6 || n === 8;
    for (const hex of board.hexes) {
      if (!hot(hex.numberToken)) continue;
      for (const { q, r } of axialNeighbors(hex.q, hex.r)) {
        const neighbor = hexByCoord.get(`${q},${r}`);
        if (neighbor && hot(neighbor.numberToken)) {
          throw new Error(`Hot numbers adjacent: ${hex.id} (${hex.numberToken}) and ${neighbor.id} (${neighbor.numberToken})`);
        }
      }
    }
  });

  it("gives every vertex 1-3 adjacent hexes, and every hex exactly 6 corner vertices", () => {
    for (const vertex of board.vertices) {
      expect(vertex.adjacentHexIds.length).toBeGreaterThanOrEqual(1);
      expect(vertex.adjacentHexIds.length).toBeLessThanOrEqual(3);
    }
    const vertexCountByHex = new Map<string, number>();
    for (const vertex of board.vertices) {
      for (const hexId of vertex.adjacentHexIds) {
        vertexCountByHex.set(hexId, (vertexCountByHex.get(hexId) ?? 0) + 1);
      }
    }
    for (const hex of board.hexes) {
      expect(vertexCountByHex.get(hex.id)).toBe(6);
    }
  });

  it("gives the center hex's 6 vertices exactly 3 adjacent hexes each", () => {
    const center = board.hexes.find((h) => h.q === 0 && h.r === 0)!;
    const centerVertices = board.vertices.filter((v) => v.adjacentHexIds.includes(center.id));
    expect(centerVertices).toHaveLength(6);
    for (const v of centerVertices) {
      expect(v.adjacentHexIds).toHaveLength(3);
    }
  });

  it("builds vertex adjacency where every vertex touches 2-3 edges", () => {
    const adjacency = buildVertexAdjacency(board.edges);
    for (const vertex of board.vertices) {
      const neighbors = adjacency.get(vertex.id) ?? [];
      expect(neighbors.length).toBeGreaterThanOrEqual(2);
      expect(neighbors.length).toBeLessThanOrEqual(3);
    }
  });

  it("gives each port exactly 2 vertexIds on the board", () => {
    const vertexIds = new Set(board.vertices.map((v) => v.id));
    for (const port of board.ports) {
      expect(port.vertexIds).toHaveLength(2);
      for (const vid of port.vertexIds) expect(vertexIds.has(vid)).toBe(true);
    }
  });
});
