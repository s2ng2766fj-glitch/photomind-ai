/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#101113',
        sidebar: '#17181B',
        panel: '#1D1F23',
        'panel-hover': '#22242A',
        line: '#303238',
        ink: '#F5F5F5',
        muted: '#9B9DA5',
        accent: {
          DEFAULT: '#7C78B8',
          hover: '#8E89C8',
          soft: '#29283A',
        },
      },
      boxShadow: {
        panel: '0 18px 55px rgba(0, 0, 0, 0.22)',
      },
    },
  },
  plugins: [],
}

