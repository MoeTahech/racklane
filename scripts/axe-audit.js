/**
 * Accessibility audit snippet for the Playwright MCP. Not part of the app, the tests or CI.
 *
 * Run it on the page currently open in the browser with
 *   browser_run_code_unsafe { "filename": "scripts/axe-audit.js" }
 * (relative names resolve against the workspace root). The file is one async function that
 * receives `page`, as the tool expects, so it has no imports or exports and is ignored by ESLint.
 *
 * It injects the pinned `axe-core` from node_modules, runs the WCAG 2.0 to 2.2 A/AA rules plus
 * axe's best practices on the rendered DOM, and returns a compact text report: one line per
 * violated rule (impact, rule id, number of nodes, first selectors), then the rules axe could
 * not decide ("needs review", e.g. contrast over images). Re-run after opening a dialog, a
 * disclosure or another state, since axe only sees what is in the DOM now.
 */
async (page) => {
  const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
  const MAX_SELECTORS = 3;

  const loaded = await page.evaluate(() => typeof window.axe !== "undefined");
  if (!loaded) {
    await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
  }

  const result = await page.evaluate(
    (tags) => window.axe.run(document, { runOnly: { type: "tag", values: tags }, resultTypes: ["violations", "incomplete"] }),
    TAGS,
  );

  const selectorOf = (node) => node.target.map((part) => (Array.isArray(part) ? part.join(" ") : part)).join(" >> ");
  const describe = (rule) => {
    const selectors = rule.nodes.slice(0, MAX_SELECTORS).map(selectorOf);
    const more = rule.nodes.length > MAX_SELECTORS ? ` (+${rule.nodes.length - MAX_SELECTORS} more)` : "";
    return `${rule.id} x${rule.nodes.length}: ${selectors.join(" | ")}${more}`;
  };

  const order = { critical: 0, serious: 1, moderate: 2, minor: 3 };
  const violations = [...result.violations].sort((a, b) => (order[a.impact] ?? 4) - (order[b.impact] ?? 4));

  const lines = [`axe ${result.testEngine.version} ${result.url} (${result.testEnvironment.windowWidth}px)`];
  lines.push(violations.length === 0 ? "violations: none" : `violations: ${violations.length} rules`);
  for (const rule of violations) lines.push(`  [${rule.impact}] ${describe(rule)}`);
  if (result.incomplete.length > 0) {
    lines.push(`needs review: ${result.incomplete.length} rules`);
    for (const rule of result.incomplete) lines.push(`  ${describe(rule)}`);
  }
  return lines.join("\n");
};
