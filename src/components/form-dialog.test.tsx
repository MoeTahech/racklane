import { describe, expect, it } from "vitest";
import { byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { FormDialog, OpenedFormDialog } from "./form-dialog";

describe("OpenedFormDialog", () => {
  it("has no button of its own, and nothing until it is opened", () => {
    const root = renderMarkup(
      <OpenedFormDialog open={false} onOpenChange={() => {}} opener={{ current: null }} title="Change role">
        {() => <form method="post" />}
      </OpenedFormDialog>,
    );
    expect(root.children).toEqual([]);
  });
});

describe("FormDialog", () => {
  const render = (context?: string) =>
    renderMarkup(
      <FormDialog label="Change role" context={context} title="Change role">
        {() => <form method="post" />}
      </FormDialog>,
    );

  it("renders only its button until it is opened", () => {
    const root = render();
    expect(findAll(root, byTag("button")).map(textOf)).toEqual(["Change role"]);
    expect(find(root, byTag("form"))).toBeUndefined();
    expect(find(root, byTag("button"))?.attrs).toMatchObject({ "aria-haspopup": "dialog", "aria-expanded": "false" });
  });

  it("renders only its button as a panel too", () => {
    const root = renderMarkup(
      <FormDialog label="Extend for $81" title="Extend" look="panel">
        {() => <form method="post" />}
      </FormDialog>,
    );
    expect(findAll(root, byTag("button")).map(textOf)).toEqual(["Extend for $81"]);
    expect(find(root, byTag("form"))).toBeUndefined();
    expect(find(root, byTag("button"))?.attrs).toMatchObject({ "aria-haspopup": "dialog", "aria-expanded": "false" });
  });

  it("tells repeated buttons apart by hidden text after the visible label", () => {
    const button = find(render(" of Ann Bell"), byTag("button"))!;
    expect(textOf(button)).toBe("Change role of Ann Bell");
    expect(classesOf(find(button, byTag("span")))).toEqual(["sr-only"]);
  });
});
