"use client";

import { useState } from "react";
import { useCatanStore } from "@/lib/store";
import { Resource, RESOURCES, TurnEventType } from "@/lib/types";

const ROLL_OPTIONS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];

const EVENT_ICON: Record<TurnEventType, string> = {
  roll: "🎲",
  build: "🏗️",
  trade: "🔄",
  robber: "🗡️",
  "manual-note": "📝",
};

export default function TurnLog() {
  const game = useCatanStore((s) => s.game);
  const applyDiceRoll = useCatanStore((s) => s.applyDiceRoll);
  const logEvent = useCatanStore((s) => s.logEvent);
  const adjustResource = useCatanStore((s) => s.adjustResource);

  const currentPlayer = game.players.find((p) => p.id === game.currentPlayerId) ?? null;

  const [give, setGive] = useState<Resource>("wood");
  const [receive, setReceive] = useState<Resource>("brick");
  const [qty, setQty] = useState(1);

  function handleRoll(n: number) {
    applyDiceRoll(n);
  }

  function handleSeven() {
    logEvent({ type: "robber", summary: "Rolled a 7 — move the robber and discard down to 7 if over." });
  }

  function handleTrade() {
    if (!currentPlayer || give === receive) return;
    adjustResource(currentPlayer.id, give, -qty);
    adjustResource(currentPlayer.id, receive, qty);
    logEvent({
      type: "trade",
      summary: `${currentPlayer.name} traded ${qty} ${give} for ${qty} ${receive}.`,
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">Turn tracker</h2>
        {!currentPlayer && <p className="mt-1 font-data text-xs text-ink/50">Add a player to log turns.</p>}
      </div>

      <div>
        <p className="mb-1.5 font-data text-xs uppercase tracking-wide text-ink/50">Roll dice</p>
        <div className="flex flex-wrap gap-1.5">
          {ROLL_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => handleRoll(n)}
              disabled={!currentPlayer}
              className="h-8 w-8 rounded-full border border-ink/20 font-data text-xs text-ink transition hover:border-harbor hover:text-harbor disabled:opacity-40"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={handleSeven}
            disabled={!currentPlayer}
            className="h-8 w-8 rounded-full border border-kiln/40 font-data text-xs font-semibold text-kiln transition hover:bg-kiln/10 disabled:opacity-40"
          >
            7
          </button>
        </div>
      </div>

      <div>
        <p className="mb-1.5 font-data text-xs uppercase tracking-wide text-ink/50">Quick trade (active player)</p>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={give}
            onChange={(e) => setGive(e.target.value as Resource)}
            className="rounded-md border border-ink/20 bg-white/70 px-2 py-1 font-data text-xs text-ink"
            aria-label="Resource to give"
          >
            {RESOURCES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <span className="font-data text-xs text-ink/50">for</span>
          <select
            value={receive}
            onChange={(e) => setReceive(e.target.value as Resource)}
            className="rounded-md border border-ink/20 bg-white/70 px-2 py-1 font-data text-xs text-ink"
            aria-label="Resource to receive"
          >
            {RESOURCES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            max={20}
            value={qty}
            onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
            className="w-14 rounded-md border border-ink/20 bg-white/70 px-2 py-1 font-data text-xs text-ink"
            aria-label="Quantity"
          />
          <button
            type="button"
            onClick={handleTrade}
            disabled={!currentPlayer || give === receive}
            className="rounded-md bg-harbor px-2.5 py-1 font-data text-xs font-semibold text-parchment transition hover:bg-harbor/90 disabled:opacity-40"
          >
            Trade
          </button>
        </div>
      </div>

      <div>
        <p className="mb-1.5 font-data text-xs uppercase tracking-wide text-ink/50">
          Log {game.turnLog.length > 0 && `(${game.turnLog.length})`}
        </p>
        {game.turnLog.length === 0 ? (
          <p className="font-data text-xs text-ink/40">No turns logged yet.</p>
        ) : (
          <ol className="flex max-h-64 flex-col gap-1.5 overflow-y-auto pr-1">
            {game.turnLog.map((event) => (
              <li key={event.id} className="flex items-start gap-2 rounded-md bg-white/50 px-2 py-1.5 text-xs">
                <span aria-hidden="true">{EVENT_ICON[event.type]}</span>
                <span className="text-ink/80">{event.summary}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
