/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        editorial: ['"Libre Baskerville"', "Georgia", "serif"],
        display: ['"Cormorant Garamond"', '"Libre Baskerville"', "serif"],
        cooper: ['"Fraunces"', '"Libre Baskerville"', "serif"],
        condensed: ['"Oswald"', '"Inter"', "sans-serif"],
        sans: ['"Inter"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      colors: {
        paper: {
          50: "#FBF9F5",
          100: "#F7F5F0",
          200: "#EFECE6",
          300: "#E4DFD6",
        },
        obsidian: {
          950: "#0A0A0B",
          900: "#101216",
          850: "#161920",
          800: "#1D212B",
          700: "#2A303E",
        },
      },
    },
  },
  plugins: [],
};
