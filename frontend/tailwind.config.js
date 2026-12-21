/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}', './lib/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Geist',
          '"Noto Sans TC"',
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"Segoe UI"',
          'sans-serif',
        ],
      },
      colors: {
        indigo: {
          50: '#eef1f6',
          100: '#e1e6ef',
          200: '#c9d1df',
          300: '#a3b0c7',
          400: '#5f6e8a',
          500: '#33415c',
          600: '#1f3a68',
          700: '#172e55',
          800: '#0a0e15',
          900: '#06090e',
        },
        // 語意色也壓成霧面：只用在文字與淡底
        rose: { 50: '#f8eeec', 100: '#f1dedb', 200: '#e4c3be', 500: '#b0564d', 600: '#a8443c', 700: '#8e3a33', 800: '#73302a' },
        red: { 50: '#f8eeec', 100: '#f1dedb', 200: '#e4c3be', 500: '#b0564d', 600: '#a8443c', 700: '#8e3a33' },
        amber: { 50: '#f6f1e7', 100: '#eee4cf', 200: '#e0d1ad', 400: '#b89656', 500: '#a8833f', 700: '#7d5a1c', 900: '#4f3a14' },
        orange: { 50: '#f6f1e9', 100: '#eee3d2', 200: '#e1cfb2', 500: '#a8783f', 600: '#94672f', 700: '#7a5424' },
        emerald: { 50: '#ecf3ef', 100: '#d8e7de', 200: '#bcd5c6', 500: '#4f8a6c', 600: '#3b7a5c', 700: '#2f644b' },
        green: { 50: '#ecf3ef', 100: '#d8e7de', 500: '#4f8a6c', 600: '#3b7a5c', 700: '#2f644b' },
        apple: {
          blue: '#141a26',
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
        'apple-sm': '0 1px 2px rgba(20,28,45,0.04)',
        apple: 'inset 0 1px 0 rgba(255,255,255,0.85), 0 18px 48px -20px rgba(20,30,55,0.22)',
        'apple-lg': '0 18px 48px -18px rgba(20,30,55,0.28)',
        'apple-xl': '0 30px 80px -24px rgba(20,28,45,0.4)',
      },
      borderRadius: {
        // 全站只有三級，見 globals.css 的 --r-s / --r-m / --r-l
        sm: 'calc(var(--r-s) - 1px)',
        DEFAULT: 'var(--r-s)',
        md: 'var(--r-s)',
        lg: 'var(--r-m)',
        xl: 'var(--r-m)',
        '2xl': 'var(--r-l)',
        '3xl': 'var(--r-l)',
        apple: 'var(--r-m)',
        'apple-lg': 'var(--r-l)',
        'apple-xl': 'var(--r-l)',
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
