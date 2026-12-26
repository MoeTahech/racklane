import { readdirSync, readFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "../..");

/**
 * A form that submits through `onSubmit` has no `action`, so a submit before its script has loaded
 * is a native one: without `method="post"` that is a GET, which puts every field in the address,
 * the browser history and the request logs.
 */
function formsWithoutPost(source: string): number[] {
  const file = ts.createSourceFile("source.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const lines: number[] = [];

  function visit(node: ts.Node) {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText() === "form") {
      const attributes = new Map(
        node.attributes.properties
          .filter(ts.isJsxAttribute)
          .map((attribute) => [attribute.name.getText(), attribute.initializer]),
      );
      const method = attributes.get("method");
      if (attributes.has("onSubmit") && !(method && ts.isStringLiteral(method) && method.text === "post")) {
        lines.push(file.getLineAndCharacterOfPosition(node.getStart()).line + 1);
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(file);
  return lines;
}

function tsxFiles(): string[] {
  return readdirSync(join(ROOT, "src"), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => `src/${file.split(sep).join("/")}`);
}

describe("forms with onSubmit", () => {
  it('have method="post"', () => {
    const offenders = tsxFiles().flatMap((file) =>
      formsWithoutPost(readFileSync(join(ROOT, file), "utf8")).map((line) => `${file}:${line}`),
    );
    expect(offenders).toEqual([]);
  });
});

describe("formsWithoutPost", () => {
  it.each([
    "<form onSubmit={submit} />",
    "<form onSubmit={submit}><button /></form>",
    '<form method="get" onSubmit={submit} />',
    "<form method={method} onSubmit={submit} />",
    "<form onReset={() => reset()}\n  onSubmit={(event) => submit(event)}\n/>",
  ])("flags %s", (form) => {
    expect(formsWithoutPost(`const view = ${form};`)).toEqual([1]);
  });

  it.each([
    '<form method="post" onSubmit={submit} />',
    '<form onSubmit={(event) => submit(event)} method="post" />',
    '<form role="search" />',
    "<form action={action} />",
    "<Form onSubmit={submit} />",
  ])("accepts %s", (form) => {
    expect(formsWithoutPost(`const view = ${form};`)).toEqual([]);
  });
});
