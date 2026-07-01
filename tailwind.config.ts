import type { Config } from "tailwindcss";

export default {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        kiln: "#9C2B1E",
        ember: "#D9713C",
        wheat: "#F0B94A",
        parchment: "#FBF3E4",
        harbor: "#2F6E77",
        ink: "#4A4A4A",
        resource: {
          wood: "#4B7B3F",
          brick: "#B5502E",
          sheep: "#9BC26B",
          wheat: "#EFC75E",
          ore: "#7A8896",
        },
      },
      fontFamily: {
        display: ["var(--font-fraunces)", "serif"],
        body: ["var(--font-inter)", "sans-serif"],
        data: ["var(--font-plex-mono)", "monospace"],
      },
    },
  },
  plugins: [],
} satisfies Config;
