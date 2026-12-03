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
        'apple-sm': 'none',
        apple: 'none',
        'apple-lg': '0 8px 24px rgba(28,27,25,0.12)',
        'apple-xl': '0 16px 40px rgba(28,27,25,0.16)',
      },
      borderRadius: {
        apple: '6px',
        'apple-lg': '8px',
        'apple-xl': '8px',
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
