import uiTokens from './src/styles/tailwind.tokens.generated.js'

export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  safelist: [
    'text-sm',
    'text-base',
    'text-lg',
  ],
  theme: {
    extend: {
      colors: {
        ...uiTokens.colors,
        'art-red': { 50: '#FFF1F2', 100: '#FFE4E6', 200: '#FFC0C7', 300: '#FF99A4', 400: '#FF6F7E', 500: '#FF3D51', 600: '#DC2626', 700: '#D91C30', 800: '#C01427', 900: '#A10D1E', 'logo': '#BF0A30', },
        'art-blue': { 50: '#E6F0FF', 100: '#CCDDFE', 200: '#99BFFD', 300: '#669BFD', 400: '#3376FC', 500: '#0055FC', 600: '#2563EB', 700: '#003BAF', 800: '#002E8A', 900: '#002266', 'logo': '#002868', },
        'accent-cyan': { 50: '#E0F8FF', 100: '#B3F0FF', 200: '#80E7FF', 300: '#4DDFFF', 400: '#26D7FF', 500: '#00CFFF', 600: '#00A6D9', 700: '#007EAF', 800: '#00568A', 900: '#003A66', },
        'star-white': 'rgb(var(--star-white) / <alpha-value>)',
        'deep-navy': 'rgb(var(--deep-navy) / <alpha-value>)',
        // §4.2 validated question-status palette. Values live in index.css as RGB
        // triplets so light and dark modes swap without duplicating classes.
        status: {
          'not-started': 'rgb(var(--status-not-started) / <alpha-value>)',
          learning: 'rgb(var(--status-learning) / <alpha-value>)',
          strong: 'rgb(var(--status-strong) / <alpha-value>)',
          review: 'rgb(var(--status-review) / <alpha-value>)',
          'review-300': 'rgb(var(--status-review-300) / <alpha-value>)',
          'review-600': 'rgb(var(--status-review-600) / <alpha-value>)',
          'review-700': 'rgb(var(--status-review-700) / <alpha-value>)',
        },
        'immigo-gray': {
          50: 'rgb(var(--immigo-gray-50) / <alpha-value>)',
          100: 'rgb(var(--immigo-gray-100) / <alpha-value>)',
          200: 'rgb(var(--immigo-gray-200) / <alpha-value>)',
          300: 'rgb(var(--immigo-gray-300) / <alpha-value>)',
          500: 'rgb(var(--immigo-gray-500) / <alpha-value>)',
          600: 'rgb(var(--immigo-gray-600) / <alpha-value>)',
          700: 'rgb(var(--immigo-gray-700) / <alpha-value>)',
        }
      },
      zIndex: {
        ...uiTokens.zIndex,
        panelHeader: '10',
        island: '30',
        card: '40',
        popover: '55',
        modal: '60',
        toast: '70',
        critical: '80',
      },
      fontFamily: {
        sans: ['"Inter"', 'sans-serif'],
        display: ['"Inter"', 'sans-serif'],
      },
      keyframes: {
        'fill-wave': {
          '0%': { transform: 'translateY(100%)' },
          '50%': { transform: 'translateY(40%)' },
          '100%': { transform: 'translateY(100%)' },
        },
        waveform: {
          '0%, 100%': { transform: 'scaleY(0.2)' },
          '50%': { transform: 'scaleY(1)' },
        },
        'circular-roll': {
          from: { transform: 'rotate(0deg) translateX(30px) rotate(0deg)' },
          to: { transform: 'rotate(360deg) translateX(30px) rotate(-360deg)' },
        },
        'hourglass-intro': {
          from: { transform: 'scale(0.3)', opacity: '0' },
          to: { transform: 'scale(1)', opacity: '1' },
        },
        breathe: {
          '0%, 100%': { transform: 'scale(0.95)' },
          '50%': { transform: 'scale(1.05)' },
        },
        'surface-flow': {
          from: { transform: 'rotate(0deg)' },
          to: { transform: 'rotate(360deg)' },
        },
        'orb-intro': {
            'from': { transform: 'scale(0.2)', opacity: '0.5' },
            'to': { transform: 'scale(1.05)', opacity: '1' },
        },
        scan: {
            'from': { top: '-10%' },
            'to': { top: '110%' },
        },
        'scan-glitch': {
            '0%, 100%': { transform: 'translateX(0)' },
            '25%': { transform: 'translateX(-5px)' },
            '50%': { transform: 'translateX(5px)' },
            '75%': { transform: 'translateX(-2px)' },
        },
        'error-intro': {
            '0%': { transform: 'scale(0.2) rotate(-180deg)', opacity: '0' },
            '60%': { transform: 'scale(1.1) rotate(10deg)' },
            '80%': { transform: 'scale(0.95) rotate(-5deg)' },
            '100%': { transform: 'scale(1) rotate(0deg)', opacity: '1' },
        },
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-100%)' },
        },
        'exit-ring': {
          '0%': { transform: 'scale(0.9)', opacity: '0.45' },
          '70%, 100%': { transform: 'scale(1.35)', opacity: '0' },
        },
      },
      animation: {
        'fill-wave': 'fill-wave 4s ease-in-out infinite',
        marquee: 'marquee 20s linear infinite',
        'waveform-bar': 'waveform 1.2s ease-in-out infinite',
        'gravity-particle': 'circular-roll 3s linear infinite',
        'hourglass-intro': 'hourglass-intro 0.5s cubic-bezier(0.25, 1, 0.5, 1) forwards',
        'orb': 'breathe 5s ease-in-out infinite',
        'orb-surface': 'surface-flow 25s linear infinite',
        'orb-intro': 'orb-intro 0.5s cubic-bezier(0.25, 1, 0.5, 1) forwards, breathe 5s ease-in-out infinite 0.5s',
        'scan': 'scan 3s linear infinite',
        'scan-glitch': 'scan-glitch 0.2s linear',
        'error-intro': 'error-intro 0.6s cubic-bezier(0.5, 0, 0.1, 1) forwards',
        'exit-ring': 'exit-ring 2.4s ease-out infinite',
      },
    },
  },
  plugins: [],
}
