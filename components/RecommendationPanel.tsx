"use client";

import { useEffect, useRef, useState } from "react";
import {
  getBestSettlementSpots,
  getBuildRecommendation,
  getRobberRecommendation,
  getTradeRecommendations,
} from "@/lib/optimizer";
import { useCatanStore } from "@/lib/store";
import { VertexScore } from "@/lib/types";

interface RecommendationPanelProps {
  onHoverSpot?: (vertexId: string | null) => void;
}

const ACTION_LABEL: Record<string, string> = {
  road: "Build a road",
  settlement: "Build a settlement",
  city: "Upgrade to a city",
  "dev-card": "Buy a development card",
};

export default function RecommendationPanel({ onHoverSpot }: RecommendationPanelProps) {
  const game = useCatanStore((s) => s.game);
  const currentPlayer = game.players.find((p) => p.id === game.currentPlayerId) ?? null;

  const spots = getBestSettlementSpots(game, 5);
  const [flashIds, setFlashIds] = useState<Set<string>>(new Set());
  const previousOrder = useRef<string[]>([]);

  useEffect(() => {
    const currentOrder = spots.map((s) => s.vertexId);
    const changed = currentOrder.filter((id, i) => previousOrder.current[i] !== id);
    if (previousOrder.current.length > 0 && changed.length > 0) {
      setFlashIds(new Set(changed));
      const timeout = setTimeout(() => setFlashIds(new Set()), 900);
      previousOrder.current = currentOrder;
      return () => clearTimeout(timeout);
    }
    previousOrder.current = currentOrder;
  }, [spots.map((s) => s.vertexId).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const buildRecs = currentPlayer ? getBuildRecommendation(game, currentPlayer.id) : [];
  const robberRecs = currentPlayer ? getRobberRecommendation(game, currentPlayer.id) : [];
  const tradeRecs = currentPlayer ? getTradeRecommendations(game, currentPlayer.id) : [];

  return (
    <div className="flex h-full flex-col gap-5">
      <section>
        <h2 className="font-display text-lg font-semibold text-ink">Best settlement spots</h2>
        {spots.length === 0 ? (
          <p className="mt-2 font-data text-sm text-ink/60">No open spots left on the board.</p>
        ) : (
          <ol className="mt-2 flex flex-col gap-2">
            {spots.map((spot, i) => (
              <RecommendationCard
                key={spot.vertexId}
                rank={i + 1}
                spot={spot}
                flash={flashIds.has(spot.vertexId)}
                onMouseEnter={() => onHoverSpot?.(spot.vertexId)}
                onMouseLeave={() => onHoverSpot?.(null)}
              />
            ))}
          </ol>
        )}
      </section>

      {currentPlayer && (
        <>
          <section>
            <h2 className="font-display text-base font-semibold text-ink">
              What should {currentPlayer.name} build?
            </h2>
            <ol className="mt-2 flex flex-col gap-2">
              {buildRecs.slice(0, 3).map((rec) => (
                <li
                  key={rec.action}
                  className={`rounded-xl border p-3 ${
                    rec.affordable ? "border-harbor/30 bg-harbor/5" : "border-ink/10 bg-white/40 opacity-70"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-semibold text-harbor">{ACTION_LABEL[rec.action]}</span>
                    <span className="font-data text-xs text-ink/60">
                      {rec.affordable ? "affordable now" : "not affordable yet"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm leading-snug text-ink/80">{rec.reasoning}</p>
                </li>
              ))}
            </ol>
          </section>

          {robberRecs.length > 0 && (
            <section>
              <h2 className="font-display text-base font-semibold text-ink">If a 7 is rolled…</h2>
              <div className="mt-2 rounded-xl border border-kiln/30 bg-kiln/5 p-3">
                <p className="text-sm leading-snug text-ink/80">{robberRecs[0].reasoning}</p>
              </div>
            </section>
          )}

          {tradeRecs.length > 0 && (
            <section>
              <h2 className="font-display text-base font-semibold text-ink">Trade advisor</h2>
              <ol className="mt-2 flex flex-col gap-2">
                {tradeRecs.slice(0, 3).map((rec, i) => (
                  <li key={`${rec.give}-${rec.receive}-${i}`} className="rounded-xl border border-wheat/40 bg-wheat/10 p-3">
                    <p className="text-sm leading-snug text-ink/80">{rec.reasoning}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function RecommendationCard({
  rank,
  spot,
  flash,
  onMouseEnter,
  onMouseLeave,
}: {
  rank: number;
  spot: VertexScore;
  flash: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) {
  return (
    <li
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      tabIndex={0}
      className={`rounded-xl border border-ink/10 bg-white/60 p-3 transition-colors ${flash ? "animate-rec-flash" : ""}`}
    >
      <div className="flex items-center justify-between">
        <span className="font-display text-sm font-semibold text-kiln">#{rank}</span>
        <span className="font-data text-sm font-semibold text-ink">score {spot.score.toFixed(1)}</span>
      </div>
      <p className="mt-1 text-sm leading-snug text-ink/80">{spot.reasoning}</p>
    </li>
  );
}
