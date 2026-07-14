/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#f0f7f6',
          100: '#d9eeeb',
          200: '#b3ddd7',
          300: '#80c5bb',
          400: '#4da59a',
          500: '#2d8a7f',
          600: '#216e66',
          700: '#1c5852',
          800: '#1a4743',
          900: '#183c39',
        },
        slate: {
          850: '#1a2332',
        },
      },
      boxShadow: {
        panel: '0 1px 3px rgba(15, 23, 42, 0.06), 0 8px 24px rgba(15, 23, 42, 0.04)',
      },
    },
  },
  plugins: [],
}
