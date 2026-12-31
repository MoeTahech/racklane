import { describe, expect, it } from "vitest";
import { onRouterTransitionStart } from "@/instrumentation-client";
import { onNavigationStart } from "./navigation-start";

describe("onNavigationStart", () => {
  it("hears every navigation Next reports, until it is stopped", () => {
    const heard: string[] = [];
    const stop = onNavigationStart((address) => heard.push(address));
    onRouterTransitionStart("/admin/members?status=active");
    stop();
    onRouterTransitionStart("/admin/today");
    expect(heard).toEqual(["/admin/members?status=active"]);
  });
});
