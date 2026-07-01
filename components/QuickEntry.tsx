"use client";

import { useState } from "react";
import { ParsedTurnEvent } from "@/lib/claude";
import { DAILY_CLAUDE_CALL_LIMIT, useCatanStore } from "@/lib/store";
import { Resource, RESOURCES, TurnEventType } from "@/lib/types";

const EVENT_TYPES: TurnEventType[] = ["roll", "build", "trade", "robber", "manual-note"];

export default function QuickEntry() {
  const game = useCatanStore((s) => s.game);
  const applyDiceRoll = useCatanStore((s) => s.applyDiceRoll);
  const adjustResource = useCatanStore((s) => s.adjustResource);
  const logEvent = useCatanStore((s) => s.logEvent);
  const tryRecordClaudeCall = useCatanStore((s) => s.tryRecordClaudeCall);
  const callsRemaining = useCatanStore((s) => s.claudeCallsRemainingToday());

  const currentPlayer = game.players.find((p) => p.id === game.currentPlayerId) ?? null;

  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ParsedTurnEvent | null>(null);

  async function handleParse() {
    if (!text.trim()) return;
    if (!tryRecordClaudeCall()) {
      setError(`Daily limit of ${DAILY_CLAUDE_CALL_LIMIT} Claude calls reached — try again tomorrow.`);
      return;
    }
    setLoading(true);
    setError(null);
    setDraft(null);
    try {
      const res = await fetch("/api/parse-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, playerNames: game.players.map((p) => p.name) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to parse.");
      setDraft(data.event as ParsedTurnEvent);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to parse.");
    } finally {
      setLoading(false);
    }
  }

  function handleConfirm() {
    if (!draft) return;
    if (draft.type === "roll" && draft.diceRoll !== null && draft.diceRoll >= 2 && draft.diceRoll <= 12) {
      applyDiceRoll(draft.diceRoll);
    } else if (
      draft.type === "trade" &&
      draft.tradeGive &&
      draft.tradeReceive &&
      draft.tradeQty &&
      currentPlayer &&
      RESOURCES.includes(draft.tradeGive as Resource) &&
      RESOURCES.includes(draft.tradeReceive as Resource)
    ) {
      adjustResource(currentPlayer.id, draft.tradeGive as Resource, -draft.tradeQty);
      adjustResource(currentPlayer.id, draft.tradeReceive as Resource, draft.tradeQty);
      logEvent({ type: draft.type, summary: draft.summary });
    } else {
      logEvent({ type: draft.type, summary: draft.summary });
    }
    setDraft(null);
    setText("");
  }

  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-display text-lg font-semibold text-ink">Quick entry</h2>
      <p className="font-data text-xs text-ink/50">
        Describe a turn in plain language — Claude will draft a structured event for you to confirm.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. rolled a 9, built a road toward the ore hex"
        rows={2}
        className="w-full resize-none rounded-lg border border-ink/20 bg-white/70 px-3 py-2 text-sm text-ink outline-none focus-visible:border-kiln"
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleParse}
          disabled={loading || !text.trim() || callsRemaining <= 0}
          className="self-start rounded-full bg-kiln px-4 py-1.5 font-data text-xs font-semibold text-parchment transition hover:bg-kiln/90 disabled:opacity-40"
        >
          {loading ? "Parsing…" : "Parse with Claude"}
        </button>
        <span className="font-data text-[10px] text-ink/40">{callsRemaining} left today</span>
      </div>

      {error && <p className="font-data text-xs text-kiln">{error}</p>}

      {draft && (
        <div className="mt-1 flex flex-col gap-2 rounded-xl border border-harbor/30 bg-harbor/5 p-3">
          <p className="font-data text-xs uppercase tracking-wide text-harbor">
            Review before applying ({draft.confidence} confidence)
          </p>

          <label className="flex flex-col gap-1 text-xs text-ink/70">
            Type
            <select
              value={draft.type}
              onChange={(e) => setDraft({ ...draft, type: e.target.value as TurnEventType })}
              className="rounded-md border border-ink/20 bg-white px-2 py-1 text-sm text-ink"
            >
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs text-ink/70">
            Summary
            <input
              value={draft.summary}
              onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              className="rounded-md border border-ink/20 bg-white px-2 py-1 text-sm text-ink"
            />
          </label>

          {draft.type === "roll" && (
            <label className="flex flex-col gap-1 text-xs text-ink/70">
              Dice roll
              <input
                type="number"
                min={2}
                max={12}
                value={draft.diceRoll ?? ""}
                onChange={(e) => setDraft({ ...draft, diceRoll: e.target.value ? Number(e.target.value) : null })}
                className="rounded-md border border-ink/20 bg-white px-2 py-1 text-sm text-ink"
              />
            </label>
          )}

          {draft.type === "trade" && (
            <div className="flex gap-2">
              <label className="flex flex-1 flex-col gap-1 text-xs text-ink/70">
                Give
                <select
                  value={draft.tradeGive ?? ""}
                  onChange={(e) => setDraft({ ...draft, tradeGive: e.target.value || null })}
                  className="rounded-md border border-ink/20 bg-white px-2 py-1 text-sm text-ink"
                >
                  <option value="">—</option>
                  {RESOURCES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-1 flex-col gap-1 text-xs text-ink/70">
                Receive
                <select
                  value={draft.tradeReceive ?? ""}
                  onChange={(e) => setDraft({ ...draft, tradeReceive: e.target.value || null })}
                  className="rounded-md border border-ink/20 bg-white px-2 py-1 text-sm text-ink"
                >
                  <option value="">—</option>
                  {RESOURCES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex w-16 flex-col gap-1 text-xs text-ink/70">
                Qty
                <input
                  type="number"
                  min={1}
                  value={draft.tradeQty ?? 1}
                  onChange={(e) => setDraft({ ...draft, tradeQty: Number(e.target.value) })}
                  className="rounded-md border border-ink/20 bg-white px-2 py-1 text-sm text-ink"
                />
              </label>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleConfirm}
              className="rounded-full bg-harbor px-3 py-1.5 font-data text-xs font-semibold text-parchment hover:bg-harbor/90"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-full border border-ink/20 px-3 py-1.5 font-data text-xs text-ink hover:border-ink/50"
            >
              Discard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
