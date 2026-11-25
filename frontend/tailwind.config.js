/** @type {import('tailwindcss').Config} */
export default { 
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        garage: {
          primary: "#194456",
          primaryHover: "#133544",
          primaryActive: "#0F2834",
          accent: "#2474A6",
          accentDark: "#1B5D85",
          accentLight: "#E8F2F8",
          emerald: "#378C6D",
          emeraldDark: "#286B52",
          emeraldLight: "#E9F5F0",
          background: "#F2F2F2",
        },
      },
      boxShadow: {
        auth: "0 24px 70px -28px rgba(25, 68, 86, 0.32)",
      },
    },
  },
  plugins: [],
};
