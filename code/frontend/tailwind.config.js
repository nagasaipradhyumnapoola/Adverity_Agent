/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        editorial: ['"Libre Baskerville"', '"Cormorant Garamond"', "Georgia", "serif"],
        sans: ['"DM Sans"', "system-ui", "sans-serif"],
      },
      colors: {
        canvas: "#141414",
        charcoal: "#1C1B19",
        ivory: "#FAF9F6",
        taupe: "#9E978D",
        peach: {
          100: "#FFF1E5",
          200: "#FDDCBF",
          300: "#F9B98A",
          400: "#EE9B62",
          500: "#D97A4A",
        },
        sage: {
          400: "#63A38E",
          500: "#4D8A76",
        },
      },
    },
  },
  plugins: [],
};
