import animate from 'tailwindcss-animate';

const color = (name) => `hsl(var(--${name}) / <alpha-value>)`;
const paired = (name) => ({ DEFAULT: color(name), foreground: color(`${name}-foreground`) });

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)'],
        display: ['var(--font-display)'],
        mono: ['var(--font-mono)'],
      },
      colors: {
        background: color('background'),
        foreground: color('foreground'),
        card: paired('card'),
        popover: paired('popover'),
        primary: paired('primary'),
        secondary: paired('secondary'),
        accent: paired('accent'),
        muted: paired('muted'),
        destructive: paired('destructive'),
        border: color('border'),
        input: color('input'),
        ring: color('ring'),
        signal: color('signal'),
        'signal-surface': color('signal-surface'),
        canvas: color('canvas'),
        code: color('code'),
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 3px)',
        sm: 'calc(var(--radius) - 5px)',
      },
      boxShadow: {
        panel: '0 1px 2px hsl(var(--foreground) / 0.04), 0 4px 12px hsl(var(--foreground) / 0.025)',
      },
    },
  },
  plugins: [animate],
};
