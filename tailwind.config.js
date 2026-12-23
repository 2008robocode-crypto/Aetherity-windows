/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#07080a',
        surface: '#0b0c0f',
        panel: '#101216',
        elevated: '#17191f',
        borderSubtle: 'rgba(255, 255, 255, 0.08)',
        borderStrong: 'rgba(255, 255, 255, 0.16)',
        accent: '#f4f4f5',
      },
      fontFamily: {
        sans: ['"Inter"', '"Segoe UI Variable"', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Cascadia Code"', '"Consolas"', 'monospace'],
      },
    },
  },
  plugins: [],
};
