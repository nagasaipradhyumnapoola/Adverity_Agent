/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        editorial: ['"Instrument Serif"', "Georgia", "serif"],
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      colors: {
        paper: {
          50: "#14161D",
          100: "#090A0D",
          200: "#181B23",
          300: "#242834",
        },
        obsidian: {
          950: "#090A0D",
          900: "#111319",
          850: "#161922",
          800: "#1E222E",
          700: "#2B3040",
        },
        sand: {
          300: "#F0C98D",
          400: "#E5B36A",
          500: "#D49B4B",
        },
      },
    },
  },
  plugins: [],
};
