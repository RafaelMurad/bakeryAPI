/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#fef7ee',
          100: '#fdedd3',
          200: '#f9d7a5',
          300: '#f5ba6d',
          400: '#f09432',
          500: '#ed7712',
          600: '#de5c08',
          700: '#b84409',
          800: '#93360f',
          900: '#772e10',
          950: '#401506',
        },
        bakery: {
          cream: '#FFF8E7',
          wheat: '#D4A574',
          chocolate: '#3C2415',
          caramel: '#C68642',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
