import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { AthletePage } from "@/components/athlete-page";
import { CenteredPage } from "@/components/centered-card";
import { MAIN_CONTENT_ID } from "@/components/main";
import { PageContainer } from "@/components/page-container";
import { byAttr, byTag, classesOf, elements, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import Home from "./(landing)/page";
import AdminMemberPage from "./admin/members/[userId]/page";
import AdminMembersPage from "./admin/members/page";
import AdminMembershipPage from "./admin/memberships/[id]/page";
import AdminMembershipsPage from "./admin/memberships/page";
import AdminPaymentsPage from "./admin/payments/page";
import AdminTrainersPage from "./admin/trainers/page";
import AdminUsersPage from "./admin/users/page";
import RootLayout from "./layout";
import NotFound from "./not-found";

vi.mock("next/font/google", () => {
  const font = (name: string) => () => ({ className: name, variable: `--font-${name}`, style: { fontFamily: name } });
  return { Geist: font("geist"), Geist_Mono: font("geist-mono"), Barlow_Condensed: font("barlow") };
});

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => null), getCurrentUser: async () => null };
});

const pending = <T,>() => new Promise<T>(() => {});

const WRAPPERS: [string, ReactElement][] = [
  ["PageContainer", <PageContainer key="page-container">Body</PageContainer>],
  ["CenteredPage", <CenteredPage key="centered-page">Body</CenteredPage>],
  ["AthletePage", <AthletePage key="athlete-page">Body</AthletePage>],
  ["landing page", <Home key="home" />],
  ["not-found page", <NotFound key="not-found" />],
  ["admin members", <AdminMembersPage key="members" params={pending()} searchParams={pending()} />],
  ["admin member", <AdminMemberPage key="member" params={pending()} searchParams={pending()} />],
  ["admin memberships", <AdminMembershipsPage key="memberships" params={pending()} searchParams={pending()} />],
  ["admin membership", <AdminMembershipPage key="membership" params={pending()} searchParams={pending()} />],
  ["admin payments", <AdminPaymentsPage key="payments" params={pending()} searchParams={pending()} />],
  ["admin users", <AdminUsersPage key="users" params={pending()} searchParams={pending()} />],
  ["admin trainers", <AdminTrainersPage key="trainers" params={pending()} searchParams={pending()} />],
];

describe("skip link", () => {
  it("is the first element in <body> and points at the main content", () => {
    const body = find(renderMarkup(<RootLayout params={pending()}>Page</RootLayout>), byTag("body"))!;
    const first = elements(body)[0];
    expect(first.tag).toBe("a");
    expect(first.attrs.href).toBe(`#${MAIN_CONTENT_ID}`);
    expect(textOf(first)).toBe("Skip to content");
    expect(classesOf(first)).toContain("print:hidden");
  });

  it.each(WRAPPERS)("%s renders the one focusable <main> it targets", (_name, element) => {
    const targets = findAll(renderMarkup(element), byAttr("id", MAIN_CONTENT_ID));
    expect(targets).toHaveLength(1);
    expect(targets[0].tag).toBe("main");
    expect(targets[0].attrs.tabindex).toBe("-1");
  });
});

describe("<main>", () => {
  const ROOT = resolve(__dirname, "../..");
  const MAIN_COMPONENT = join("src", "components", "main.tsx");
  const files = ["src/app", "src/components"].flatMap((dir) =>
    readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
      .map((file) => join(dir, file)),
  );

  it("is rendered only by the shared Main, so every page has the skip link's target", () => {
    expect(files).toContain(MAIN_COMPONENT);
    const raw = files.filter((file) => file !== MAIN_COMPONENT && /<main[\s>]/.test(readFileSync(join(ROOT, file), "utf8")));
    expect(raw).toEqual([]);
  });
});
