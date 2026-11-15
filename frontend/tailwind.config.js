/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        garage: {
          primary: "#0E3443",
          primaryHover: "#164659",
          accent: "#247BA0",
          accentDark: "#1D6584",
          emerald: "#2F9E84",
          emeraldDark: "#25826C",
          background: "#F1F5F8",
        },
      },
      boxShadow: {
        auth: "0 24px 70px -28px rgba(14, 52, 67, 0.32)",
      },
    },
  },
  plugins: [],
};
