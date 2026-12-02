// Tailwind config for the Blog MDX preview only (used via @config in blog.css).
// Theme copied from olucasandrade.com's tailwind.config.js so the preview matches the blog.
import defaultTheme from 'tailwindcss/defaultTheme'
import colors from 'tailwindcss/colors'
import typography from '@tailwindcss/typography'

/** @type {import('tailwindcss').Config} */
export default {
  content: { relative: true, files: ['./**/*.{ts,tsx}'] },
  darkMode: 'class',
  theme: {
    extend: {
      lineHeight: { 11: '2.75rem', 12: '3rem', 13: '3.25rem', 14: '3.5rem' },
      fontFamily: { sans: ['var(--font-space-grotesk)', ...defaultTheme.fontFamily.sans] },
      colors: {
        primary: {
          50: '#f0fdf4', 100: '#dcfce7', 200: '#bbf7d0', 300: '#86efac', 400: '#4ade80',
          500: '#16a34a', 600: '#15803d', 700: '#166534', 800: '#14532d', 900: '#052e16',
        },
        gray: colors.gray,
      },
      typography: ({ theme }) => ({
        DEFAULT: {
          css: {
            a: {
              color: theme('colors.primary.500'),
              '&:hover': { color: `${theme('colors.primary.600')}` },
              code: { color: theme('colors.primary.400') },
            },
            'h1,h2': { fontWeight: '700', letterSpacing: theme('letterSpacing.tight') },
            h3: { fontWeight: '600' },
            code: { color: theme('colors.primary.600') },
          },
        },
        invert: {
          css: {
            a: {
              color: theme('colors.primary.500'),
              '&:hover': { color: `${theme('colors.primary.400')}` },
              code: { color: theme('colors.primary.400') },
            },
            'h1,h2,h3,h4,h5,h6': { color: theme('colors.gray.100') },
          },
        },
      }),
    },
  },
  plugins: [typography],
}
