"use client";

import { Hex } from "@/lib/types";
import { pipsForNumber } from "@/lib/optimizer";

const RESOURCE_FILL: Record<string, string> = {
  wood: "#4B7B3F",
  brick: "#B5502E",
  sheep: "#9BC26B",
  wheat: "#EFC75E",
  ore: "#7A8896",
  desert: "#DCC9A3",
};

const RESOURCE_LABEL: Record<string, string> = {
  wood: "Wood",
  brick: "Brick",
  sheep: "Sheep",
  wheat: "Wheat",
  ore: "Ore",
  desert: "Desert",
};

interface HexTileProps {
  hex: Hex;
  points: string;
  center: { x: number; y: number };
  size: number;
  selected: boolean;
  onSelect: () => void;
}

export default function HexTile({ hex, points, center, size, selected, onSelect }: HexTileProps) {
  const pips = pipsForNumber(hex.numberToken);
  const isHot = hex.numberToken === 6 || hex.numberToken === 8;

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${RESOURCE_LABEL[hex.type]} hex${hex.numberToken ? `, number ${hex.numberToken}` : ""}${
        hex.hasRobber ? ", robber here" : ""
      }. Click to edit.`}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className="cursor-pointer outline-none transition-transform duration-150 ease-out hover:scale-[1.04] focus-visible:scale-[1.04]"
      style={{ transformOrigin: `${center.x}px ${center.y}px` }}
    >
      <polygon
        points={points}
        fill={RESOURCE_FILL[hex.type]}
        stroke={selected ? "#F0B94A" : "#FBF3E4"}
        strokeWidth={selected ? size * 0.05 : size * 0.025}
      />
      {hex.numberToken !== null && (
        <g>
          <circle cx={center.x} cy={center.y} r={size * 0.36} fill="#FBF3E4" stroke="#4A4A4A" strokeWidth={size * 0.02} />
          <text
            x={center.x}
            y={center.y - size * 0.02}
            textAnchor="middle"
            dominantBaseline="middle"
            className="font-data select-none"
            fontSize={size * 0.34}
            fontWeight={600}
            fill={isHot ? "#9C2B1E" : "#4A4A4A"}
          >
            {hex.numberToken}
          </text>
          <g>
            {Array.from({ length: pips }).map((_, i) => {
              const totalWidth = (pips - 1) * (size * 0.09);
              const startX = center.x - totalWidth / 2;
              return (
                <circle
                  key={i}
                  cx={startX + i * (size * 0.09)}
                  cy={center.y + size * 0.24}
                  r={size * 0.03}
                  fill={isHot ? "#9C2B1E" : "#4A4A4A"}
                />
              );
            })}
          </g>
        </g>
      )}
      {hex.hasRobber && (
        <g aria-hidden="true">
          <ellipse cx={center.x} cy={center.y + size * 0.05} rx={size * 0.18} ry={size * 0.22} fill="#2b2b2b" />
          <circle cx={center.x} cy={center.y - size * 0.18} r={size * 0.13} fill="#2b2b2b" />
        </g>
      )}
    </g>
  );
}
