import type { RefObject } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MembershipFormOptions } from "@/lib/memberships-ui/use-membership-form";
import { renderMarkup } from "../../tests/support/markup";
import type { FormDialogProps } from "./form-dialog";
import { FormPanel } from "./form-panel";

const RESULTS = { current: null } satisfies RefObject<HTMLElement | null>;
const mocks = vi.hoisted(() => ({
  report: vi.fn(),
  close: vi.fn(),
  setBusy: vi.fn(),
  dialog: {} as Partial<FormDialogProps>,
}));

vi.mock("./action-results", () => ({ useActionResults: () => ({ report: mocks.report, resultsRef: RESULTS }) }));
vi.mock("./form-dialog", () => ({
  FormDialog: (props: FormDialogProps) => {
    mocks.dialog = props;
    return props.children({ close: mocks.close, setBusy: mocks.setBusy });
  },
}));

function optionsOf(): Required<MembershipFormOptions> {
  let received: Required<MembershipFormOptions> | undefined;
  renderMarkup(
    <FormPanel label="Extend" title="Extend">
      {(options) => {
        received = options;
        return <form method="post" />;
      }}
    </FormPanel>,
  );
  return received!;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("FormPanel", () => {
  it("is a side panel that falls back to the page's results when its button is gone", () => {
    optionsOf();
    expect(mocks.dialog).toMatchObject({ look: "panel", fallbackFocus: RESULTS });
  });

  it("is a dialog when asked to be", () => {
    renderMarkup(
      <FormPanel label="Request" title="Request" look="dialog" wide>
        {() => <form method="post" />}
      </FormPanel>,
    );
    expect(mocks.dialog).toMatchObject({ look: "dialog", wide: true, fallbackFocus: RESULTS });
  });

  it("can't be closed while the action runs", () => {
    optionsOf().onStart();
    expect(mocks.setBusy.mock.calls).toEqual([[true]]);
  });

  it("closes after a success and moves the focus to the message on the page", () => {
    const outcome = { status: "success", message: "Payment recorded." } as const;
    optionsOf().onSettled(outcome);
    expect(mocks.setBusy).toHaveBeenLastCalledWith(false);
    expect(mocks.close).toHaveBeenCalledExactlyOnceWith({ focus: RESULTS });
    expect(mocks.report).toHaveBeenCalledExactlyOnceWith(outcome, { focus: true });
  });

  it("stays open after an error, with the page told too but the focus left in the form", () => {
    const outcome = { status: "error", message: "The end date changed." } as const;
    optionsOf().onSettled(outcome);
    expect(mocks.setBusy).toHaveBeenLastCalledWith(false);
    expect(mocks.close).not.toHaveBeenCalled();
    expect(mocks.report).toHaveBeenCalledExactlyOnceWith(outcome, { focus: false });
  });

  it("clears the page's message when it is opened or closed", () => {
    optionsOf();
    mocks.dialog.onOpenChange?.(true);
    expect(mocks.report).toHaveBeenCalledExactlyOnceWith({ status: "idle" });
  });
});
