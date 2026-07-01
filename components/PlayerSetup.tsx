"use client";

import { useState } from "react";
import { useCatanStore } from "@/lib/store";
import { RESOURCES } from "@/lib/types";

const RESOURCE_ABBR: Record<string, string> = {
  wood: "Wd",
  brick: "Br",
  sheep: "Sh",
  wheat: "Wh",
  ore: "Or",
};

export default function PlayerSetup() {
  const players = useCatanStore((s) => s.game.players);
  const currentPlayerId = useCatanStore((s) => s.game.currentPlayerId);
  const addPlayer = useCatanStore((s) => s.addPlayer);
  const removePlayer = useCatanStore((s) => s.removePlayer);
  const renamePlayer = useCatanStore((s) => s.renamePlayer);
  const setCurrentPlayer = useCatanStore((s) => s.setCurrentPlayer);
  const adjustResource = useCatanStore((s) => s.adjustResource);

  const [name, setName] = useState("");

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || players.length >= 4) return;
    addPlayer(trimmed);
    setName("");
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-display text-lg font-semibold text-ink">Players</h2>

      <ul className="flex flex-col gap-2">
        {players.map((p) => (
          <li
            key={p.id}
            className={`flex flex-col gap-2 rounded-lg border px-3 py-2 transition ${
              p.id === currentPlayerId ? "border-kiln bg-kiln/5" : "border-ink/10"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden="true" />
              <input
                value={p.name}
                onChange={(e) => renamePlayer(p.id, e.target.value)}
                className="min-w-0 flex-1 bg-transparent font-body text-sm text-ink outline-none"
                aria-label={`Name for ${p.name}`}
              />
              <span className="font-data text-xs text-ink/50">{p.victoryPoints} VP</span>
              <button
                type="button"
                onClick={() => setCurrentPlayer(p.id)}
                className="font-data text-xs text-harbor hover:underline"
              >
                {p.id === currentPlayerId ? "active" : "set active"}
              </button>
              <button
                type="button"
                onClick={() => removePlayer(p.id)}
                aria-label={`Remove ${p.name}`}
                className="text-ink/40 hover:text-kiln"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${p.name}'s resources`}>
              {RESOURCES.map((r) => (
                <div key={r} className="flex items-center gap-1 rounded-md border border-ink/10 bg-white/60 px-1.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => adjustResource(p.id, r, -1)}
                    aria-label={`Remove one ${r} from ${p.name}`}
                    className="font-data text-xs text-ink/50 hover:text-kiln"
                  >
                    −
                  </button>
                  <span className="font-data text-xs text-ink" title={r}>
                    {RESOURCE_ABBR[r]} {p.resources[r]}
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustResource(p.id, r, 1)}
                    aria-label={`Add one ${r} to ${p.name}`}
                    className="font-data text-xs text-ink/50 hover:text-harbor"
                  >
                    +
                  </button>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>

      {players.length < 4 && (
        <form onSubmit={handleAdd} className="flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`Player ${players.length + 1} name`}
            className="min-w-0 flex-1 rounded-lg border border-ink/20 bg-white/70 px-3 py-2 text-sm text-ink outline-none focus-visible:border-kiln"
          />
          <button
            type="submit"
            className="rounded-lg bg-kiln px-3 py-2 font-data text-xs font-semibold text-parchment transition hover:bg-kiln/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kiln"
          >
            Add
          </button>
        </form>
      )}
      {players.length >= 2 && players.length < 4 && (
        <p className="font-data text-xs text-ink/50">{4 - players.length} more optional.</p>
      )}
    </div>
  );
}
