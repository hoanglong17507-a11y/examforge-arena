import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        arena: {
          canvas: '#0B1020',
          surface: '#131B2E',
          elevated: '#1C2742',
          border: '#263457',
          coral: '#FF4D6D',
          coralDark: '#C9184A',
          electric: '#3A86FF',
          electricDark: '#1D4ED8',
          amber: '#FFBE0B',
          amberDark: '#D97706',
          emerald: '#06D6A0',
          emeraldDark: '#059669',
          fire: '#FF6B35',
          neonPink: '#F72585',
        },
      },
      fontFamily: {
        sans: [
          'Plus Jakarta Sans',
          'Inter',
          'Segoe UI',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        mono: ['JetBrains Mono', 'Cascadia Code', 'Consolas', 'monospace'],
      },
      boxShadow: {
        'arena-glow': '0 0 28px rgba(58, 134, 255, 0.18)',
        'fire-aura': '0 0 36px rgba(255, 107, 53, 0.35)',
      },
    },
  },
  plugins: [],
};

export default config;
