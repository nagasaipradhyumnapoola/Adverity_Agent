/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        editorial: ['"Cormorant Garamond"', "Georgia", "serif"],
        sans: ['"DM Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      colors: {
        canvas: "#FAF9F6",
        ink: "#141414",
        charcoal: "#1B1A18",
        taupe: "#5A5650",
        peach: {
          100: "#FFF1E5",
          200: "#FDDCBF",
          300: "#F9B98A",
          400: "#EE9B62",
          500: "#D97A4A",
        },
        sage: {
          500: "#3D6B5E",
          600: "#2E5449",
        },
      },
    },
  },
  plugins: [],
};
