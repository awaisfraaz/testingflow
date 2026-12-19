/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        primary: '#15472D',
        'primary-hover': '#103723',
        'primary-soft': '#EAF2ED',
        accent: '#E6BA5F',
        approval: '#795319',
        'approval-soft': '#FBF3E2',
        'approval-border': '#EFD8A9',
        info: '#305C44',
        success: '#236039',
        danger: '#DC2626',
        sidebar: '#15472D',
        bg: '#F7FAF8',
        surface: '#FFFFFF',
        border: '#DFE8E2',
        text: '#14271C',
        muted: '#4F6458',
      },
      borderRadius: {
        'card': '10px',
        'input': '8px',
      },
    },
  },
  plugins: [],
}
