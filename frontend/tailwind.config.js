/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"Segoe UI"',
          'sans-serif',
        ],
      },
      colors: {
        indigo: {
          50: '#f3f2ee',
          100: '#e8e6e0',
          200: '#d9d6cc',
          300: '#b7b3a8',
          400: '#6f6c66',
          500: '#3f3d38',
          600: '#1c1b19',
          700: '#141311',
          800: '#0e0d0c',
          900: '#0a0908',
        },
        apple: {
          blue: '#1c1b19',
          green: '#2f6f4e',
          orange: '#9a5b24',
          red: '#8f3d3d',
          purple: '#5c4d73',
          gray: {
            1: '#8E8E93',
            2: '#AEAEB2',
            3: '#C7C7CC',
            4: '#D1D1D6',
            5: '#E5E5EA',
            6: '#F2F2F7',
          },
        },
      },
      boxShadow: {
        'apple-sm': '0 1px 2px rgba(30,24,60,0.04)',
        apple: 'inset 0 1px 0 rgba(255,255,255,0.85), 0 18px 48px -20px rgba(40,30,80,0.22)',
        'apple-lg': '0 18px 48px -18px rgba(40,30,80,0.28)',
        'apple-xl': '0 30px 80px -24px rgba(30,24,60,0.4)',
      },
      borderRadius: {
        apple: '12px',
        'apple-lg': '20px',
        'apple-xl': '24px',
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.25s cubic-bezier(0.16,1,0.3,1)',
      },
      keyframes: {
        fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } },
        slideUp: {
          from: { opacity: 0, transform: 'translateY(8px)' },
          to: { opacity: 1, transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
