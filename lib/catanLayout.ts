import type { Edge, Hex, HexType, Port, Resource, Vertex } from "./types";

// Pointy-top axial hex grid — matches the classic Catan board, where hexes in
// the same row share a full vertical edge (flat-top hexes would only meet at
// a point, which doesn't match the physical board).
const SQRT3 = Math.sqrt(3);
export const HEX_SIZE = 1;
export const BOARD_RADIUS = 2; // 3-4-5-4-3 layout = radius-2 hexagon of hexes

export interface Point {
  x: number;
  y: number;
}

export function hexCenter(q: number, r: number, size: number = HEX_SIZE): Point {
  return {
    x: size * (SQRT3 * q + (SQRT3 / 2) * r),
    y: size * (1.5 * r),
  };
}

/** The 6 corner points of a pointy-top hex, in a consistent clockwise order. */
export function hexCorners(q: number, r: number, size: number = HEX_SIZE): Point[] {
  const center = hexCenter(q, r, size);
  const corners: Point[] = [];
  for (let i = 0; i < 6; i++) {
    const angleDeg = 60 * i - 30;
    const angleRad = (Math.PI / 180) * angleDeg;
    corners.push({
      x: center.x + size * Math.cos(angleRad),
      y: center.y + size * Math.sin(angleRad),
    });
  }
  return corners;
}

function snap(n: number): number {
  // Kill floating-point noise (including the -0 vs 0 sign distinction, which
  // toFixed preserves) so two hexes' shared corner produces the exact same
  // key even though each computed it independently via cos/sin.
  const rounded = Math.round(n * 10000) / 10000;
  return rounded === 0 ? 0 : rounded;
}

function pointKey(p: Point): string {
  return `${snap(p.x).toFixed(4)},${snap(p.y).toFixed(4)}`;
}

export function hexId(q: number, r: number): string {
  return `${q},${r}`;
}

/** All axial coordinates within `radius` rings of the center, in row-major (r, then q) order. */
export function generateAxialCoords(radius: number = BOARD_RADIUS): { q: number; r: number }[] {
  const coords: { q: number; r: number }[] = [];
  for (let r = -radius; r <= radius; r++) {
    const qMin = Math.max(-radius, -r - radius);
    const qMax = Math.min(radius, -r + radius);
    for (let q = qMin; q <= qMax; q++) {
      coords.push({ q, r });
    }
  }
  return coords;
}

export function axialNeighbors(q: number, r: number): { q: number; r: number }[] {
  return [
    { q: q + 1, r },
    { q: q - 1, r },
    { q, r: r + 1 },
    { q, r: r - 1 },
    { q: q + 1, r: r - 1 },
    { q: q - 1, r: r + 1 },
  ];
}

/**
 * Fixed default resource + number-token layout for the standard 19-hex board.
 * Counts match the official set (4 wood, 4 wheat, 4 sheep, 3 brick, 3 ore, 1
 * desert; tokens 2-12 excluding 7, with 2 and 12 appearing once and the rest
 * twice). Placement was hand-checked so no two 6/8 tiles — nor any two
 * same-number tiles — are adjacent. Everything here is user-editable after
 * load, so this only needs to be *a* reasonable board, not the exact
 * official beginner layout.
 */
const DEFAULT_LAYOUT: Record<string, { type: HexType; numberToken: number | null }> = {
  "0,-2": { type: "wood", numberToken: 6 },
  "1,-2": { type: "wheat", numberToken: 5 },
  "2,-2": { type: "sheep", numberToken: 9 },
  "-1,-1": { type: "brick", numberToken: 11 },
  "0,-1": { type: "ore", numberToken: 3 },
  "1,-1": { type: "wood", numberToken: 10 },
  "2,-1": { type: "wheat", numberToken: 4 },
  "-2,0": { type: "sheep", numberToken: 8 },
  "-1,0": { type: "ore", numberToken: 2 },
  "0,0": { type: "desert", numberToken: null },
  "1,0": { type: "wood", numberToken: 9 },
  "2,0": { type: "brick", numberToken: 8 },
  "-2,1": { type: "wheat", numberToken: 5 },
  "-1,1": { type: "sheep", numberToken: 4 },
  "0,1": { type: "wood", numberToken: 11 },
  "1,1": { type: "ore", numberToken: 10 },
  "-2,2": { type: "brick", numberToken: 3 },
  "-1,2": { type: "wheat", numberToken: 12 },
  "0,2": { type: "sheep", numberToken: 6 },
};

const PORT_SEQUENCE: { resource: Resource | "any"; ratio: 2 | 3 }[] = [
  { resource: "any", ratio: 3 },
  { resource: "wood", ratio: 2 },
  { resource: "any", ratio: 3 },
  { resource: "brick", ratio: 2 },
  { resource: "any", ratio: 3 },
  { resource: "sheep", ratio: 2 },
  { resource: "any", ratio: 3 },
  { resource: "wheat", ratio: 2 },
  { resource: "ore", ratio: 2 },
];

interface BuiltBoard {
  hexes: Hex[];
  vertices: Vertex[];
  edges: Edge[];
  ports: Port[];
}

export interface HexPixelInput {
  id: string;
  q: number;
  r: number;
}

export interface BoardTopology {
  vertices: Vertex[];
  edges: Edge[];
  edgeHexCount: Map<string, number>;
  hexPixel: Map<string, { center: Point; corners: Point[] }>;
  vertexPixel: Map<string, Point>;
  edgePixel: Map<string, [Point, Point]>;
}

/**
 * The single source of truth for board geometry: given a list of hexes
 * (id + axial coords), derives vertices, edges, and their pixel positions by
 * walking each hex's 6 corners and deduping coincident points. Both
 * `generateStandardBoard` (to build the initial vertex/edge data) and
 * `HexBoard` (to render pixel positions for the store's existing
 * vertices/edges) call this, so ids and positions can never drift apart —
 * they're computed from the same hex id/q/r list, in the same order, every
 * time (hex edits never change id, q, r, or array order/count).
 */
export function buildTopology(hexes: HexPixelInput[]): BoardTopology {
  const vertexMap = new Map<string, Vertex>();
  const edgeMap = new Map<string, Edge>();
  const edgeHexCount = new Map<string, number>();
  const hexPixel = new Map<string, { center: Point; corners: Point[] }>();
  const vertexPixel = new Map<string, Point>();
  const edgePixel = new Map<string, [Point, Point]>();

  for (const hex of hexes) {
    const center = hexCenter(hex.q, hex.r);
    const corners = hexCorners(hex.q, hex.r);
    hexPixel.set(hex.id, { center, corners });

    const cornerVertexIds = corners.map((corner) => {
      const key = pointKey(corner);
      let vertex = vertexMap.get(key);
      if (!vertex) {
        vertex = { id: `v${vertexMap.size}`, adjacentHexIds: [], building: null };
        vertexMap.set(key, vertex);
        vertexPixel.set(vertex.id, corner);
      }
      vertex.adjacentHexIds.push(hex.id);
      return vertex.id;
    });

    for (let i = 0; i < 6; i++) {
      const a = cornerVertexIds[i];
      const b = cornerVertexIds[(i + 1) % 6];
      const edgeKey = [a, b].sort().join("|");
      if (!edgeMap.has(edgeKey)) {
        const id = `e${edgeMap.size}`;
        edgeMap.set(edgeKey, { id, vertexIds: [a, b], road: null });
        edgePixel.set(id, [vertexPixel.get(a)!, vertexPixel.get(b)!]);
      }
      edgeHexCount.set(edgeKey, (edgeHexCount.get(edgeKey) ?? 0) + 1);
    }
  }

  return {
    vertices: Array.from(vertexMap.values()),
    edges: Array.from(edgeMap.values()),
    edgeHexCount,
    hexPixel,
    vertexPixel,
    edgePixel,
  };
}

export function generateStandardBoard(): BuiltBoard {
  const coords = generateAxialCoords(BOARD_RADIUS);

  const hexes: Hex[] = coords.map(({ q, r }) => {
    const id = hexId(q, r);
    const layout = DEFAULT_LAYOUT[id] ?? { type: "desert" as HexType, numberToken: null };
    return {
      id,
      q,
      r,
      type: layout.type,
      numberToken: layout.numberToken,
      hasRobber: layout.type === "desert",
    };
  });

  const topology = buildTopology(hexes);
  const ports = generateStandardPorts(topology.edges, topology.edgeHexCount);

  return { hexes, vertices: topology.vertices, edges: topology.edges, ports };
}

/**
 * Places 9 ports evenly around the outer boundary (4 generic 3:1 + 5
 * resource-specific 2:1, matching the official counts). Boundary edges are
 * found by walking the perimeter cycle; ports are then spaced at even
 * intervals around it. This is a reasonable approximation, not a replica of
 * the exact official port geometry (see README "Decisions").
 */
function generateStandardPorts(edges: Edge[], edgeHexCount: Map<string, number>): Port[] {
  const edgeKey = (e: Edge) => [...e.vertexIds].sort().join("|");
  const boundaryEdges = edges.filter((e) => edgeHexCount.get(edgeKey(e)) === 1);

  const ordered = orderPerimeter(boundaryEdges);
  if (ordered.length === 0) return [];

  const ports: Port[] = [];
  const step = ordered.length / PORT_SEQUENCE.length;
  for (let i = 0; i < PORT_SEQUENCE.length; i++) {
    const edge = ordered[Math.round(i * step) % ordered.length];
    const { resource, ratio } = PORT_SEQUENCE[i];
    ports.push({
      id: `port${i}`,
      resource,
      ratio,
      vertexIds: edge.vertexIds,
    });
  }
  return ports;
}

/** Walks a set of boundary edges into perimeter order via shared vertices. */
function orderPerimeter(boundaryEdges: Edge[]): Edge[] {
  if (boundaryEdges.length === 0) return [];
  const remaining = new Set(boundaryEdges);
  const ordered: Edge[] = [];
  let current = boundaryEdges[0];
  let enteringVertex = current.vertexIds[0];

  while (current && ordered.length < boundaryEdges.length) {
    ordered.push(current);
    remaining.delete(current);
    const exitVertex = current.vertexIds[0] === enteringVertex ? current.vertexIds[1] : current.vertexIds[0];
    const next = Array.from(remaining).find((e) => e.vertexIds.includes(exitVertex));
    if (!next) break;
    enteringVertex = exitVertex;
    current = next;
  }
  return ordered;
}

/** Vertex-to-neighboring-vertex adjacency, derived from the edge list. */
export function buildVertexAdjacency(edges: Edge[]): Map<string, string[]> {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    const [a, b] = edge.vertexIds;
    if (!adjacency.has(a)) adjacency.set(a, []);
    if (!adjacency.has(b)) adjacency.set(b, []);
    adjacency.get(a)!.push(b);
    adjacency.get(b)!.push(a);
  }
  return adjacency;
}
