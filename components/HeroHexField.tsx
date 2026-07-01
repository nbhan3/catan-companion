import { hexCenter, hexCorners } from "@/lib/catanLayout";

const HEX_SIZE = 46;
const COLS = 14;
const ROWS = 9;
const VIEW_WIDTH = 1200;
const VIEW_HEIGHT = 640;

// Sunset origin sits low and slightly right, echoing the reference art's
// low sun-behind-mountains motif — tiles closest to it glow warmest.
const SUN_ORIGIN = { x: VIEW_WIDTH * 0.62, y: VIEW_HEIGHT * 1.05 };

function tileFill(distance: number, maxDistance: number): { fill: string; opacity: number } {
  const t = distance / maxDistance;
  if (t < 0.22) return { fill: "#F0B94A", opacity: 0.95 }; // wheat — sun core
  if (t < 0.42) return { fill: "#D9713C", opacity: 0.9 }; // ember
  if (t < 0.62) return { fill: "#9C2B1E", opacity: 0.85 }; // kiln
  if (t < 0.8) return { fill: "#4A4A4A", opacity: 0.25 }; // ink, receding into dusk
  return { fill: "#4A4A4A", opacity: 0.08 };
}

export default function HeroHexField() {
  const tiles: {
    key: string;
    points: string;
    fill: string;
    opacity: number;
    delay: number;
  }[] = [];

  let index = 0;
  let maxDistance = 0;
  const raw: { q: number; r: number; center: { x: number; y: number } }[] = [];

  for (let row = -1; row <= ROWS; row++) {
    for (let col = -1; col <= COLS; col++) {
      const q = col - Math.floor(row / 2);
      const r = row;
      const center = hexCenter(q, r, HEX_SIZE);
      if (center.x < -HEX_SIZE || center.x > VIEW_WIDTH + HEX_SIZE) continue;
      if (center.y < -HEX_SIZE || center.y > VIEW_HEIGHT + HEX_SIZE) continue;
      const d = Math.hypot(center.x - SUN_ORIGIN.x, center.y - SUN_ORIGIN.y);
      maxDistance = Math.max(maxDistance, d);
      raw.push({ q, r, center });
    }
  }

  for (const { q, r, center } of raw) {
    const corners = hexCorners(q, r, HEX_SIZE);
    const points = corners.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const distance = Math.hypot(center.x - SUN_ORIGIN.x, center.y - SUN_ORIGIN.y);
    const { fill, opacity } = tileFill(distance, maxDistance);
    tiles.push({
      key: `${q},${r}`,
      points,
      fill,
      opacity,
      delay: (index++ % 18) * 22,
    });
  }

  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      className="absolute inset-0 h-full w-full"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="#FBF3E4" />
      {tiles.map((tile) => (
        <polygon
          key={tile.key}
          points={tile.points}
          fill={tile.fill}
          fillOpacity={tile.opacity}
          stroke="#FBF3E4"
          strokeWidth={1.5}
          className="animate-hex-settle"
          style={{ animationDelay: `${tile.delay}ms` }}
        />
      ))}
    </svg>
  );
}
