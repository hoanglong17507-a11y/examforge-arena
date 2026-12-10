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
          canvas: '#FFFDF7',
          surface: '#FFFFFF',
          elevated: '#F4F4F5',
          border: '#18181B',
          ink: '#18181B',
          muted: '#52525B',
          coral: '#F43F5E',
          coralDark: '#E11D48',
          electric: '#2563EB',
          electricDark: '#1D4ED8',
          amber: '#FFBE0B',
          amberDark: '#D97706',
          emerald: '#10B981',
          emeraldDark: '#059669',
          fire: '#EA580C',
          neonPink: '#EC4899',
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
        'tactile-sm': '2px 2px 0px #18181B',
        tactile: '4px 4px 0px #18181B',
        'tactile-lg': '5px 5px 0px #18181B',
        'arena-glow': '4px 4px 0px #18181B',
        'fire-aura': '4px 4px 0px #EA580C',
      },
    },
  },
  plugins: [],
};

export default config;
