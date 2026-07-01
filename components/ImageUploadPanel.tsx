"use client";

import { useState } from "react";
import { ParsedBoardHex } from "@/lib/claude";
import { DAILY_CLAUDE_CALL_LIMIT, useCatanStore } from "@/lib/store";
import { HexType } from "@/lib/types";

const RESOURCE_OPTIONS: (HexType | "unknown")[] = [
  "wood",
  "brick",
  "sheep",
  "wheat",
  "ore",
  "desert",
  "unknown",
];
const NUMBER_OPTIONS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1] ?? "");
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function ImageUploadPanel() {
  const game = useCatanStore((s) => s.game);
  const setHexType = useCatanStore((s) => s.setHexType);
  const setHexNumber = useCatanStore((s) => s.setHexNumber);
  const setRobber = useCatanStore((s) => s.setRobber);
  const logEvent = useCatanStore((s) => s.logEvent);
  const tryRecordClaudeCall = useCatanStore((s) => s.tryRecordClaudeCall);
  const callsRemaining = useCatanStore((s) => s.claudeCallsRemainingToday());

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ParsedBoardHex[] | null>(null);

  async function handleFile(file: File) {
    if (!tryRecordClaudeCall()) {
      setError(`Daily limit of ${DAILY_CLAUDE_CALL_LIMIT} Claude calls reached — try again tomorrow.`);
      return;
    }
    setLoading(true);
    setError(null);
    setDraft(null);
    try {
      const base64 = await fileToBase64(file);
      const mediaType = file.type || "image/jpeg";
      const res = await fetch("/api/parse-board", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, mediaType }),
      });
      const data = await res.json();
      if (!res.ok && !data.hexes) throw new Error(data.error ?? "Failed to parse board.");
      if (data.hexes) setDraft(data.hexes as ParsedBoardHex[]);
      if (!res.ok) setError(data.error ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to parse board.");
    } finally {
      setLoading(false);
    }
  }

  function updateDraftHex(index: number, patch: Partial<ParsedBoardHex>) {
    if (!draft) return;
    setDraft(draft.map((h, i) => (i === index ? { ...h, ...patch } : h)));
  }

  function handleApply() {
    if (!draft || draft.length !== game.hexes.length) return;
    let robberIndex = -1;
    draft.forEach((parsed, i) => {
      const hex = game.hexes[i];
      if (parsed.resource !== "unknown") setHexType(hex.id, parsed.resource as HexType);
      if (parsed.numberToken !== null) setHexNumber(hex.id, parsed.numberToken);
      if (parsed.hasRobber) robberIndex = i;
    });
    if (robberIndex >= 0) setRobber(game.hexes[robberIndex].id);
    logEvent({ type: "manual-note", summary: "Board updated from an uploaded photo." });
    setDraft(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-display text-lg font-semibold text-ink">Upload a board photo</h2>
      <p className="font-data text-xs text-ink/50">
        Claude reads the tiles and drafts the board — review low-confidence tiles before applying.
      </p>
      <div className="flex items-center gap-2">
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
          }}
          disabled={loading || callsRemaining <= 0}
          className="font-data text-xs text-ink/70 file:mr-2 file:rounded-full file:border-0 file:bg-kiln file:px-3 file:py-1.5 file:font-data file:text-xs file:font-semibold file:text-parchment disabled:opacity-40"
        />
        <span className="font-data text-[10px] text-ink/40">{callsRemaining} left today</span>
      </div>
      {loading && <p className="font-data text-xs text-ink/50">Reading board…</p>}
      {error && <p className="font-data text-xs text-kiln">{error}</p>}

      {draft && (
        <div className="mt-1 flex flex-col gap-2 rounded-xl border border-harbor/30 bg-harbor/5 p-3">
          <p className="font-data text-xs uppercase tracking-wide text-harbor">
            Review parsed board ({draft.length} of {game.hexes.length} hexes)
          </p>
          <div className="grid max-h-64 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {draft.map((hex, i) => (
              <div
                key={i}
                className={`flex items-center gap-1.5 rounded-md border p-1.5 ${
                  hex.confidence === "low" ? "border-kiln/50 bg-kiln/5" : "border-ink/10 bg-white/60"
                }`}
              >
                <span className="w-5 font-data text-[10px] text-ink/40">#{i + 1}</span>
                <select
                  value={hex.resource}
                  onChange={(e) => updateDraftHex(i, { resource: e.target.value as ParsedBoardHex["resource"] })}
                  className="rounded border border-ink/20 bg-white px-1 py-0.5 text-xs text-ink"
                >
                  {RESOURCE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={hex.numberToken ?? ""}
                  onChange={(e) =>
                    updateDraftHex(i, { numberToken: e.target.value ? Number(e.target.value) : null })
                  }
                  className="rounded border border-ink/20 bg-white px-1 py-0.5 text-xs text-ink"
                >
                  <option value="">—</option>
                  {NUMBER_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1 font-data text-[10px] text-ink/60">
                  <input
                    type="checkbox"
                    checked={hex.hasRobber}
                    onChange={(e) => updateDraftHex(i, { hasRobber: e.target.checked })}
                  />
                  robber
                </label>
              </div>
            ))}
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleApply}
              disabled={draft.length !== game.hexes.length}
              className="rounded-full bg-harbor px-3 py-1.5 font-data text-xs font-semibold text-parchment hover:bg-harbor/90 disabled:opacity-40"
            >
              Apply to board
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
