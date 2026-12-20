// Bridge between Tailwind and the design tokens in src/index.css.
// Values are never copied here: every entry points at a --sw-* custom
// property, so changing a token in index.css restyles Tailwind classes too.
const token = (name) => `var(--sw-${name})`;

const spacing = Object.fromEntries(
  Array.from({ length: 10 }, (_, index) => [
    `sw-${index + 1}`,
    token(`space-${index + 1}`),
  ]),
);

const fontSize = Object.fromEntries(
  ["xs", "sm", "base", "lg", "xl", "2xl"].map((size) => [
    `sw-${size}`,
    token(`text-${size}`),
  ]),
);

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: token("paper"),
        surface: token("surface"),
        ink: token("ink"),
        "ink-muted": token("ink-muted"),
        line: token("line"),
        "line-strong": token("border-strong"),
        accent: token("accent"),
        success: token("success"),
        warning: token("warning"),
        danger: token("danger"),
      },
      fontFamily: {
        sans: [token("font-sans")],
      },
      borderRadius: {
        control: token("radius-control"),
        panel: token("radius-panel"),
      },
      spacing,
      fontSize,
    },
  },
  plugins: [],
};
