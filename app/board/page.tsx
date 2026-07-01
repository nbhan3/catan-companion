"use client";

import { useState } from "react";
import Link from "next/link";
import HexBoard from "@/components/HexBoard";
import ImageUploadPanel from "@/components/ImageUploadPanel";
import PlayerSetup from "@/components/PlayerSetup";
import QuickEntry from "@/components/QuickEntry";
import RecommendationPanel from "@/components/RecommendationPanel";
import TurnLog from "@/components/TurnLog";
import { useCatanStore } from "@/lib/store";

export default function BoardPage() {
  const game = useCatanStore((s) => s.game);
  const [highlightedVertexId, setHighlightedVertexId] = useState<string | null>(null);

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 bg-white/60 px-6 py-4">
        <Link href="/" className="font-display text-xl font-semibold text-kiln">
          Catan Companion
        </Link>
        <div className="flex items-center gap-4 font-data text-sm text-ink/70">
          <span>
            {game.players.length} player{game.players.length === 1 ? "" : "s"}
          </span>
          <span>·</span>
          <span>{game.turnLog.length} turns logged</span>
        </div>
      </header>

      <main className="grid flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_minmax(0,2fr)]">
        <section aria-label="Hex board editor" className="min-h-[480px]">
          <HexBoard highlightedVertexId={highlightedVertexId} onHoverVertex={setHighlightedVertexId} />
        </section>

        <section aria-label="Recommendations" className="rounded-2xl border border-ink/10 bg-white/40 p-4">
          <RecommendationPanel onHoverSpot={setHighlightedVertexId} />
        </section>

        <section aria-label="Players and turn log" className="flex flex-col gap-5 rounded-2xl border border-ink/10 bg-white/40 p-4">
          <PlayerSetup />
          <hr className="border-ink/10" />
          <TurnLog />
          <hr className="border-ink/10" />
          <QuickEntry />
          <hr className="border-ink/10" />
          <ImageUploadPanel />
        </section>
      </main>
    </div>
  );
}
