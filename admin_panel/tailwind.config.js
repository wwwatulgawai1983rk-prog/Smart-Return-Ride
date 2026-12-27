/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          teal: '#0F766E',
          amber: '#F59E0B',
          sky: '#0284C7',
        },
      },
    },
  },
  plugins: [],
};
