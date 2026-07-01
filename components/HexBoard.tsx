"use client";

import { useMemo, useState } from "react";
import { buildTopology, HEX_SIZE } from "@/lib/catanLayout";
import { BUILD_COSTS } from "@/lib/optimizer";
import { useCatanStore } from "@/lib/store";
import { HexType, Resource } from "@/lib/types";
import HexTile from "./HexTile";

const RESOURCE_OPTIONS: HexType[] = ["wood", "brick", "sheep", "wheat", "ore", "desert"];
const NUMBER_OPTIONS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];

const RESOURCE_SWATCH: Record<HexType, string> = {
  wood: "#4B7B3F",
  brick: "#B5502E",
  sheep: "#9BC26B",
  wheat: "#EFC75E",
  ore: "#7A8896",
  desert: "#DCC9A3",
};

interface HexBoardProps {
  highlightedVertexId?: string | null;
  onHoverVertex?: (vertexId: string | null) => void;
}

export default function HexBoard({ highlightedVertexId, onHoverVertex }: HexBoardProps) {
  const game = useCatanStore((s) => s.game);
  const setHexType = useCatanStore((s) => s.setHexType);
  const setHexNumber = useCatanStore((s) => s.setHexNumber);
  const setRobber = useCatanStore((s) => s.setRobber);
  const placeBuilding = useCatanStore((s) => s.placeBuilding);
  const clearBuilding = useCatanStore((s) => s.clearBuilding);
  const placeRoad = useCatanStore((s) => s.placeRoad);
  const clearRoad = useCatanStore((s) => s.clearRoad);
  const logEvent = useCatanStore((s) => s.logEvent);
  const adjustResource = useCatanStore((s) => s.adjustResource);

  const [selectedHexId, setSelectedHexId] = useState<string | null>(null);

  const currentPlayer = game.players.find((p) => p.id === game.currentPlayerId) ?? null;

  // Pixel positions are re-derived from the hexes' own q/r every render via
  // the same geometry function the board was originally built with, so ids
  // always line up with the store's vertices/edges — see buildTopology.
  const topology = useMemo(() => buildTopology(game.hexes), [game.hexes]);

  const viewBox = useMemo(() => {
    const centers = Array.from(topology.hexPixel.values()).map((h) => h.center);
    const pad = HEX_SIZE * 1.4;
    const minX = Math.min(...centers.map((c) => c.x)) - pad;
    const maxX = Math.max(...centers.map((c) => c.x)) + pad;
    const minY = Math.min(...centers.map((c) => c.y)) - pad;
    const maxY = Math.max(...centers.map((c) => c.y)) + pad;
    return { minX, minY, width: maxX - minX, height: maxY - minY };
  }, [topology]);

  const selectedHex = game.hexes.find((h) => h.id === selectedHexId) ?? null;
  const occupiedVertexIds = new Set(game.vertices.filter((v) => v.building).map((v) => v.id));

  function spendCost(playerId: string, action: keyof typeof BUILD_COSTS) {
    for (const [resource, amount] of Object.entries(BUILD_COSTS[action])) {
      adjustResource(playerId, resource as Resource, -(amount ?? 0));
    }
  }

  function handleVertexClick(vertexId: string) {
    if (!currentPlayer) return;
    const vertex = game.vertices.find((v) => v.id === vertexId);
    if (!vertex) return;
    const building = vertex.building;
    if (!building) {
      placeBuilding(vertexId, "settlement", currentPlayer.id);
      spendCost(currentPlayer.id, "settlement");
      logEvent({ type: "build", summary: `${currentPlayer.name} placed a settlement.` });
    } else if (building.playerId === currentPlayer.id && building.type === "settlement") {
      placeBuilding(vertexId, "city", currentPlayer.id);
      spendCost(currentPlayer.id, "city");
      logEvent({ type: "build", summary: `${currentPlayer.name} upgraded to a city.` });
    } else {
      clearBuilding(vertexId);
      logEvent({ type: "build", summary: "Cleared a building." });
    }
  }

  function handleEdgeClick(edgeId: string) {
    if (!currentPlayer) return;
    const edge = game.edges.find((e) => e.id === edgeId);
    if (!edge) return;
    if (!edge.road) {
      placeRoad(edgeId, currentPlayer.id);
      spendCost(currentPlayer.id, "road");
      logEvent({ type: "build", summary: `${currentPlayer.name} placed a road.` });
    } else {
      clearRoad(edgeId);
    }
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold text-ink">Board</h2>
        <div className="hidden flex-wrap gap-2 sm:flex">
          {RESOURCE_OPTIONS.map((r) => (
            <span key={r} className="flex items-center gap-1 font-data text-xs text-ink/70">
              <span
                className="inline-block h-3 w-3 rounded-sm border border-ink/20"
                style={{ background: RESOURCE_SWATCH[r] }}
              />
              {r}
            </span>
          ))}
        </div>
      </div>

      <div className="relative flex-1 rounded-2xl border border-ink/10 bg-white/50 p-2">
        <svg
          viewBox={`${viewBox.minX} ${viewBox.minY} ${viewBox.width} ${viewBox.height}`}
          className="h-full w-full"
          role="group"
          aria-label="Catan board"
        >
          {game.edges.map((edge) => {
            const pixels = topology.edgePixel.get(edge.id);
            if (!pixels) return null;
            const [a, b] = pixels;
            const owner = edge.road ? game.players.find((p) => p.id === edge.road!.playerId) : null;
            return (
              <line
                key={edge.id}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={owner?.color ?? "#4A4A4A"}
                strokeOpacity={edge.road ? 1 : 0.12}
                strokeWidth={edge.road ? HEX_SIZE * 0.14 : HEX_SIZE * 0.08}
                strokeLinecap="round"
                className="cursor-pointer transition-all hover:stroke-harbor"
                role="button"
                tabIndex={0}
                aria-label={edge.road ? `${owner?.name}'s road` : "Empty road spot. Click to build for the current player."}
                onClick={() => handleEdgeClick(edge.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleEdgeClick(edge.id);
                  }
                }}
              />
            );
          })}

          {game.hexes.map((hex) => {
            const pixel = topology.hexPixel.get(hex.id);
            if (!pixel) return null;
            const points = pixel.corners.map((c) => `${c.x.toFixed(2)},${c.y.toFixed(2)}`).join(" ");
            return (
              <HexTile
                key={hex.id}
                hex={hex}
                points={points}
                center={pixel.center}
                size={HEX_SIZE}
                selected={hex.id === selectedHexId}
                onSelect={() => setSelectedHexId(hex.id === selectedHexId ? null : hex.id)}
              />
            );
          })}

          {game.ports.map((port) => {
            const a = topology.vertexPixel.get(port.vertexIds[0]);
            const b = topology.vertexPixel.get(port.vertexIds[1]);
            if (!a || !b) return null;
            const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            return (
              <g key={port.id} aria-hidden="true">
                <circle cx={mid.x} cy={mid.y} r={HEX_SIZE * 0.16} fill="#2F6E77" />
                <text
                  x={mid.x}
                  y={mid.y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={HEX_SIZE * 0.13}
                  fill="#FBF3E4"
                  className="select-none font-data"
                >
                  {port.resource === "any" ? `${port.ratio}:1` : port.resource[0].toUpperCase()}
                </text>
              </g>
            );
          })}

          {game.vertices.map((vertex) => {
            const point = topology.vertexPixel.get(vertex.id);
            if (!point) return null;
            const isHighlighted = vertex.id === highlightedVertexId;
            const isOccupied = occupiedVertexIds.has(vertex.id);
            const owner = vertex.building ? game.players.find((p) => p.id === vertex.building!.playerId) : null;
            return (
              <g key={vertex.id}>
                {isHighlighted && (
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={HEX_SIZE * 0.22}
                    fill="none"
                    stroke="#F0B94A"
                    strokeWidth={HEX_SIZE * 0.04}
                  />
                )}
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={vertex.building?.type === "city" ? HEX_SIZE * 0.14 : HEX_SIZE * 0.1}
                  fill={owner ? owner.color : "#4A4A4A"}
                  fillOpacity={isOccupied ? 1 : 0.18}
                  stroke="#FBF3E4"
                  strokeWidth={isOccupied ? HEX_SIZE * 0.03 : 0}
                  className="cursor-pointer transition-transform hover:scale-125"
                  role="button"
                  tabIndex={0}
                  aria-label={
                    owner
                      ? `${owner.name}'s ${vertex.building!.type}`
                      : "Empty settlement spot. Click to build for the current player."
                  }
                  onMouseEnter={() => onHoverVertex?.(vertex.id)}
                  onMouseLeave={() => onHoverVertex?.(null)}
                  onClick={() => handleVertexClick(vertex.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleVertexClick(vertex.id);
                    }
                  }}
                />
              </g>
            );
          })}
        </svg>

        {selectedHex && (
          <div className="absolute left-3 top-3 flex flex-col gap-3 rounded-xl border border-ink/10 bg-parchment/95 p-4 shadow-lg backdrop-blur">
            <div className="flex items-center justify-between gap-6">
              <span className="font-data text-xs uppercase tracking-wide text-ink/60">Edit hex</span>
              <button
                type="button"
                onClick={() => setSelectedHexId(null)}
                className="text-ink/50 hover:text-ink"
                aria-label="Close hex editor"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Resource type">
              {RESOURCE_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setHexType(selectedHex.id, r)}
                  className={`rounded-full border px-2.5 py-1 font-data text-xs capitalize transition ${
                    selectedHex.type === r ? "border-ink bg-ink text-parchment" : "border-ink/20 text-ink hover:border-ink/50"
                  }`}
                >
                  <span
                    className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle"
                    style={{ background: RESOURCE_SWATCH[r] }}
                  />
                  {r}
                </button>
              ))}
            </div>

            {selectedHex.type !== "desert" && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Number token">
                {NUMBER_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setHexNumber(selectedHex.id, n)}
                    className={`h-7 w-7 rounded-full border font-data text-xs transition ${
                      selectedHex.numberToken === n
                        ? "border-ink bg-ink text-parchment"
                        : "border-ink/20 text-ink hover:border-ink/50"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setRobber(selectedHex.id)}
              disabled={selectedHex.hasRobber}
              className="rounded-full border border-ink/20 px-3 py-1.5 font-data text-xs text-ink transition hover:border-kiln hover:text-kiln disabled:opacity-40"
            >
              {selectedHex.hasRobber ? "Robber is here" : "Move robber here"}
            </button>
          </div>
        )}
      </div>

      {!currentPlayer && (
        <p className="font-data text-xs text-ink/50">Add a player to start placing settlements and roads.</p>
      )}
    </div>
  );
}
