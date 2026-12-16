import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // eslint-config-next registers its own wrapper of the plugin, which a second registration
    // would clash with, so only the recommended rules are added here.
    name: "jsx-a11y/recommended-rules",
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      ...jsxA11y.flatConfigs.recommended.rules,
      "jsx-a11y/alt-text": ["error", { img: ["Image"] }],
      // `role` on our own components is a domain prop (MEMBER, ADMIN), not an ARIA role.
      "jsx-a11y/aria-role": ["error", { ignoreNonDOM: true }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "src/generated/**",
    // Playwright MCP scratch output.
    ".playwright-mcp/**",
    // A bare async function that browser_run_code_unsafe evaluates; not a module.
    "scripts/axe-audit.js",
  ]),
]);

export default eslintConfig;
