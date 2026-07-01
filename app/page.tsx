import Link from "next/link";
import HeroHexField from "@/components/HeroHexField";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <section className="relative isolate flex min-h-[85vh] flex-col justify-center overflow-hidden">
        <HeroHexField />
        <div className="absolute inset-0 bg-gradient-to-t from-parchment via-parchment/40 to-transparent" />

        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-24 sm:px-10">
          <span className="font-data text-sm font-medium uppercase tracking-[0.3em] text-harbor">
            Catan Companion
          </span>
          <h1 className="max-w-2xl font-display text-5xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-6xl md:text-7xl">
            Your live strategy co-pilot for every game of Catan.
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-ink/80 sm:text-xl">
            Build the board, drop in your players, and get optimizer-grade calls on the best
            settlement spots, what to build next, where to send the robber, and which trades
            actually help — updated live as the game unfolds.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-4">
            <Link
              href="/board"
              className="rounded-full bg-kiln px-8 py-4 font-body text-base font-semibold text-parchment shadow-lg shadow-kiln/20 transition hover:bg-kiln/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kiln"
            >
              Start a game
            </Link>
            <span className="font-data text-sm text-ink/60">No sign-up. State stays on your device.</span>
          </div>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-8 px-6 py-20 sm:px-10 md:grid-cols-3">
        {[
          {
            title: "Best opening spots",
            body: "Every open corner ranked by pip count, resource diversity, and port access — with plain-language reasoning, not just a number.",
          },
          {
            title: "In-game advisors",
            body: "Turn-by-turn build, robber, and trade recommendations that react to the live board and every player's resources.",
          },
          {
            title: "Type it or snap it",
            body: "Log a turn in a sentence, or upload a photo of the physical board — Claude parses it into game state for you to confirm.",
          },
        ].map((card) => (
          <div key={card.title} className="rounded-2xl border border-ink/10 bg-white/60 p-6">
            <h2 className="font-display text-xl font-semibold text-kiln">{card.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-ink/75">{card.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
