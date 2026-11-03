/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        garage: {
          primary: "#0F3A4C",
          accent: "#1E6091",
          accentDark: "#174E76",
          background: "#F4F6F8",
        },
      },
      boxShadow: {
        auth: "0 24px 70px -28px rgba(15, 58, 76, 0.32)",
      },
    },
  },
  plugins: [],
};
