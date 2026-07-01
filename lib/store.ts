import { create } from "zustand";
import { persist } from "zustand/middleware";
import { generateStandardBoard } from "./catanLayout";
import {
  BuildingType,
  emptyResources,
  GameState,
  HexType,
  Player,
  Resource,
  TurnEvent,
} from "./types";

const PLAYER_COLORS = ["#9C2B1E", "#2F6E77", "#F0B94A", "#4B7B3F"];

// Client-side guardrail against runaway Claude spend — a real cap still
// belongs in the Anthropic Console (Settings -> Limits), but this stops
// someone from mashing the parse buttons hundreds of times in one session.
export const DAILY_CLAUDE_CALL_LIMIT = 20;

interface ClaudeUsage {
  date: string; // YYYY-MM-DD, local
  count: number;
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function currentUsage(usage: ClaudeUsage): ClaudeUsage {
  return usage.date === todayKey() ? usage : { date: todayKey(), count: 0 };
}

function createInitialState(): GameState {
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

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

interface CatanStore {
  game: GameState;
  claudeUsage: ClaudeUsage;

  setHexType: (hexId: string, type: HexType) => void;
  setHexNumber: (hexId: string, numberToken: number | null) => void;
  setRobber: (hexId: string) => void;

  addPlayer: (name: string) => void;
  removePlayer: (playerId: string) => void;
  renamePlayer: (playerId: string, name: string) => void;
  setCurrentPlayer: (playerId: string) => void;

  placeBuilding: (vertexId: string, type: BuildingType, playerId: string) => void;
  clearBuilding: (vertexId: string) => void;
  placeRoad: (edgeId: string, playerId: string) => void;
  clearRoad: (edgeId: string) => void;

  adjustResource: (playerId: string, resource: Resource, delta: number) => void;
  applyDiceRoll: (roll: number) => void;
  logEvent: (event: Omit<TurnEvent, "id" | "timestamp">) => void;
  clearLog: () => void;

  // Returns true and records the call if under today's cap, false (and
  // records nothing) if the cap is already hit. Call this immediately
  // before every Claude API request.
  tryRecordClaudeCall: () => boolean;
  claudeCallsRemainingToday: () => number;

  resetBoard: () => void;
  resetGame: () => void;
}

export const useCatanStore = create<CatanStore>()(
  persist(
    (set, get) => ({
      game: createInitialState(),
      claudeUsage: { date: todayKey(), count: 0 },

      setHexType: (hexId, type) =>
        set((state) => ({
          game: {
            ...state.game,
            hexes: state.game.hexes.map((hex) =>
              hex.id === hexId
                ? { ...hex, type, numberToken: type === "desert" ? null : hex.numberToken }
                : hex
            ),
          },
        })),

      setHexNumber: (hexId, numberToken) =>
        set((state) => ({
          game: {
            ...state.game,
            hexes: state.game.hexes.map((hex) => (hex.id === hexId ? { ...hex, numberToken } : hex)),
          },
        })),

      setRobber: (hexId) =>
        set((state) => ({
          game: {
            ...state.game,
            hexes: state.game.hexes.map((hex) => ({ ...hex, hasRobber: hex.id === hexId })),
          },
        })),

      addPlayer: (name) =>
        set((state) => {
          const players = state.game.players;
          if (players.length >= 4) return state;
          const player: Player = {
            id: makeId("player"),
            name,
            color: PLAYER_COLORS[players.length] ?? "#4A4A4A",
            resources: emptyResources(),
            victoryPoints: 0,
            knights: 0,
          };
          return {
            game: {
              ...state.game,
              players: [...players, player],
              currentPlayerId: state.game.currentPlayerId ?? player.id,
            },
          };
        }),

      removePlayer: (playerId) =>
        set((state) => {
          const players = state.game.players.filter((p) => p.id !== playerId);
          const currentPlayerId =
            state.game.currentPlayerId === playerId ? (players[0]?.id ?? null) : state.game.currentPlayerId;
          return { game: { ...state.game, players, currentPlayerId } };
        }),

      renamePlayer: (playerId, name) =>
        set((state) => ({
          game: {
            ...state.game,
            players: state.game.players.map((p) => (p.id === playerId ? { ...p, name } : p)),
          },
        })),

      setCurrentPlayer: (playerId) =>
        set((state) => ({ game: { ...state.game, currentPlayerId: playerId } })),

      placeBuilding: (vertexId, type, playerId) =>
        set((state) => {
          const wasSettlement = state.game.vertices.find((v) => v.id === vertexId)?.building?.type === "settlement";
          const vpDelta = type === "city" && wasSettlement ? 1 : type === "settlement" ? 1 : 0;
          return {
            game: {
              ...state.game,
              vertices: state.game.vertices.map((v) =>
                v.id === vertexId ? { ...v, building: { type, playerId } } : v
              ),
              players: state.game.players.map((p) =>
                p.id === playerId ? { ...p, victoryPoints: p.victoryPoints + vpDelta } : p
              ),
            },
          };
        }),

      clearBuilding: (vertexId) =>
        set((state) => ({
          game: {
            ...state.game,
            vertices: state.game.vertices.map((v) => (v.id === vertexId ? { ...v, building: null } : v)),
          },
        })),

      placeRoad: (edgeId, playerId) =>
        set((state) => ({
          game: {
            ...state.game,
            edges: state.game.edges.map((e) => (e.id === edgeId ? { ...e, road: { playerId } } : e)),
          },
        })),

      clearRoad: (edgeId) =>
        set((state) => ({
          game: {
            ...state.game,
            edges: state.game.edges.map((e) => (e.id === edgeId ? { ...e, road: null } : e)),
          },
        })),

      adjustResource: (playerId, resource, delta) =>
        set((state) => ({
          game: {
            ...state.game,
            players: state.game.players.map((p) =>
              p.id === playerId
                ? { ...p, resources: { ...p.resources, [resource]: Math.max(0, p.resources[resource] + delta) } }
                : p
            ),
          },
        })),

      // Standard Catan production: every settlement/city touching a hex
      // matching the roll collects that hex's resource (1 for a settlement,
      // 2 for a city); the robber blocks its hex entirely.
      applyDiceRoll: (roll) =>
        set((state) => {
          const gains = new Map<string, Partial<Record<Resource, number>>>();
          for (const hex of state.game.hexes) {
            if (hex.numberToken !== roll || hex.hasRobber || hex.type === "desert") continue;
            for (const vertex of state.game.vertices) {
              if (!vertex.building || !vertex.adjacentHexIds.includes(hex.id)) continue;
              const amount = vertex.building.type === "city" ? 2 : 1;
              const playerGains = gains.get(vertex.building.playerId) ?? {};
              playerGains[hex.type] = (playerGains[hex.type] ?? 0) + amount;
              gains.set(vertex.building.playerId, playerGains);
            }
          }

          const players = state.game.players.map((p) => {
            const playerGains = gains.get(p.id);
            if (!playerGains) return p;
            const resources = { ...p.resources };
            for (const [resource, amount] of Object.entries(playerGains)) {
              resources[resource as Resource] += amount ?? 0;
            }
            return { ...p, resources };
          });

          const summaryParts = Array.from(gains.entries()).map(([playerId, playerGains]) => {
            const player = state.game.players.find((p) => p.id === playerId);
            const parts = Object.entries(playerGains)
              .map(([r, n]) => `${n} ${r}`)
              .join(", ");
            return `${player?.name ?? "Unknown"} +${parts}`;
          });
          const summary =
            summaryParts.length > 0 ? `Rolled ${roll}: ${summaryParts.join("; ")}.` : `Rolled ${roll}: no one collects.`;

          return {
            game: {
              ...state.game,
              players,
              turnLog: [{ id: makeId("evt"), timestamp: Date.now(), type: "roll", summary }, ...state.game.turnLog],
            },
          };
        }),

      logEvent: (event) =>
        set((state) => ({
          game: {
            ...state.game,
            turnLog: [{ ...event, id: makeId("evt"), timestamp: Date.now() }, ...state.game.turnLog],
          },
        })),

      clearLog: () => set((state) => ({ game: { ...state.game, turnLog: [] } })),

      tryRecordClaudeCall: () => {
        const usage = currentUsage(get().claudeUsage);
        if (usage.count >= DAILY_CLAUDE_CALL_LIMIT) {
          set({ claudeUsage: usage });
          return false;
        }
        set({ claudeUsage: { date: usage.date, count: usage.count + 1 } });
        return true;
      },

      claudeCallsRemainingToday: () => {
        const usage = currentUsage(get().claudeUsage);
        return Math.max(0, DAILY_CLAUDE_CALL_LIMIT - usage.count);
      },

      resetBoard: () =>
        set((state) => {
          const board = generateStandardBoard();
          return {
            game: {
              ...state.game,
              hexes: board.hexes,
              vertices: board.vertices,
              edges: board.edges,
              ports: board.ports,
            },
          };
        }),

      resetGame: () => set({ game: createInitialState() }),
    }),
    {
      name: "catan-companion-state",
    }
  )
);

export function getGame(): GameState {
  return useCatanStore.getState().game;
}
