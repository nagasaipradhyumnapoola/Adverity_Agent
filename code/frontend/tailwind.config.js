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
        canvas: "#0A0A0A",
        charcoal: "#141414",
        ivory: "#F5F5F5",
        taupe: "#A3A3A3",
      },
    },
  },
  plugins: [],
};
