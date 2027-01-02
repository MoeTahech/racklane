import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, elements, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { DataTable, type DataTableColumn } from "./data-table";
import { OpenRowLink, PersonCell } from "./person-cell";

type Row = { id: string; email: string; status: string; action: boolean };

const ROWS: Row[] = [
  { id: "a", email: "first.long.address@example.com", status: "Pending", action: true },
  { id: "b", email: "second@example.com", status: "Revoked", action: false },
];

const COLUMNS: DataTableColumn<Row>[] = [
  {
    id: "email",
    header: "Email",
    grow: true,
    stackedLabel: false,
    cell: (row) => <p>{row.email}</p>,
  },
  { id: "status", header: "Status", cell: (row) => row.status },
  {
    id: "actions",
    header: "Actions",
    hideHeader: true,
    align: "end",
    cell: (row) => (row.action ? <button type="button">Act</button> : null),
  },
];

function render() {
  return renderMarkup(<DataTable label="Invites" rows={ROWS} rowKey={(row) => row.id} columns={COLUMNS} />);
}

function bodyRows() {
  return elements(find(render(), byTag("tbody"))!);
}

describe("DataTable", () => {
  it("keeps explicit table semantics and the accessible name", () => {
    const root = render();
    const table = find(root, byTag("table"));
    expect(table?.attrs.role).toBe("table");
    expect(table?.attrs["aria-label"]).toBe("Invites");
    expect(findAll(root, byAttr("role", "rowgroup")).map((group) => group.tag)).toEqual(["thead", "tbody"]);
    expect(bodyRows().map((row) => row.attrs.role)).toEqual(["row", "row"]);
    expect(findAll(root, byTag("th")).every((th) => th.attrs.role === "columnheader" && th.attrs.scope === "col")).toBe(true);
    for (const row of bodyRows()) {
      expect(elements(row).map((cell) => cell.attrs.role)).toEqual(["cell", "cell", "cell"]);
    }
  });

  it("renders one row per item in order", () => {
    expect(bodyRows().map((row) => textOf(elements(row)[0]))).toEqual(ROWS.map((row) => row.email));
  });

  it("renders headers, keeping hidden ones for screen readers", () => {
    const headers = findAll(render(), byTag("th"));
    expect(headers.map(textOf)).toEqual(["Email", "Status", "Actions"]);
    expect(classesOf(find(headers[2], byTag("span")))).toContain("sr-only");
    expect(classesOf(find(render(), byTag("thead")))).toEqual(expect.arrayContaining(["sr-only", "@2xl/data-table:not-sr-only"]));
  });

  it("keeps the whole header row for screen readers only when headless", () => {
    const root = renderMarkup(<DataTable label="Invites" headless rows={ROWS} rowKey={(row) => row.id} columns={COLUMNS} />);
    expect(classesOf(find(root, byTag("thead")))).toEqual(["sr-only"]);
    expect(findAll(root, byTag("th")).map(textOf)).toEqual(["Email", "Status", "Actions"]);
  });

  it("labels values in card mode with aria-hidden copies of the header", () => {
    const [email, status, actions] = elements(bodyRows()[0]);
    expect(find(email, byAttr("aria-hidden"))).toBeUndefined();
    const label = find(status, byAttr("aria-hidden", "true"));
    expect(label && textOf(label)).toBe("Status");
    expect(classesOf(label)).toContain("@2xl/data-table:hidden");
    expect(find(actions, byAttr("aria-hidden"))).toBeUndefined();
  });

  it("lets the grow column take the remaining width and wrap in both modes, never truncating it", () => {
    const email = elements(bodyRows()[0])[0];
    const classes = classesOf(email);
    expect(classes).toEqual(expect.arrayContaining(["wrap-anywhere", "@2xl/data-table:w-full"]));
    expect(classes.some((name) => name.includes("truncate"))).toBe(false);
    expect(classes).not.toContain("@2xl/data-table:max-w-0");
    expect(classes).not.toContain("@2xl/data-table:whitespace-nowrap");
    expect(email.attrs.title).toBeUndefined();
  });

  it("keeps other columns on one line in table mode only", () => {
    const status = classesOf(elements(bodyRows()[0])[1]);
    expect(status).toContain("@2xl/data-table:whitespace-nowrap");
    expect(status).not.toContain("whitespace-nowrap");
    expect(elements(bodyRows()[0])[1].attrs.title).toBeUndefined();
  });

  it("right-aligns end columns in table mode only", () => {
    const wrapper = elements(elements(bodyRows()[0])[2])[0];
    expect(classesOf(wrapper)).toEqual(["flex", "@2xl/data-table:justify-end"]);
  });

  it("hides empty cells in card mode but keeps them as table cells", () => {
    const actions = classesOf(elements(bodyRows()[1])[2]);
    expect(actions).toEqual(expect.arrayContaining(["hidden", "@2xl/data-table:table-cell"]));
    expect(classesOf(elements(bodyRows()[0])[2])).not.toContain("hidden");
  });
});

describe("DataTable with groups", () => {
  const groups = [
    { id: "open", title: "Still open", count: "1 invite", rows: [ROWS[0]] },
    { id: "over", title: "Over", rows: [ROWS[1]] },
  ];
  const root = renderMarkup(<DataTable label="Invites" look="rows" headless groups={groups} rowKey={(row) => row.id} columns={COLUMNS} />);
  const bodies = findAll(root, byTag("tbody"));

  it("gives each group its own body, named by its title", () => {
    expect(bodies.map((body) => body.attrs.role)).toEqual(["rowgroup", "rowgroup"]);
    for (const body of bodies) expect(body.attrs["aria-labelledby"]).toBe(find(body, byTag("h2"))?.attrs.id);
    expect(new Set(bodies.map((body) => body.attrs["aria-labelledby"])).size).toBe(2);
    expect(bodies.map((body) => elements(body).length)).toEqual([2, 2]);
  });

  it("starts with a header for the whole group, which is a heading with the count", () => {
    const titles = bodies.map((body) => elements(elements(body)[0])[0]);
    expect(titles.map(({ tag, attrs }) => [tag, attrs.role, attrs.scope, attrs.colSpan])).toEqual(Array(2).fill(["th", "rowheader", "rowgroup", "3"]));
    expect(findAll(root, byTag("h2")).map(textOf)).toEqual(["Still open 1 invite", "Over"]);
  });

  it("keeps every row whole and the title with its first row on paper", () => {
    expect(classesOf(elements(bodies[0])[0])).toContain("break-after-avoid");
    expect(bodies.map((body) => textOf(elements(elements(body)[1])[0]))).toEqual(ROWS.map((row) => row.email));
  });
});

describe("DataTable with shortened rows", () => {
  const rows = ["a", "b", "c", "d", "e"].map((id) => ({ ...ROWS[0], id, email: `${id}@example.com` }));
  const root = renderMarkup(
    <DataTable label="Invites" look="rows" rows={rows} rowKey={(row) => row.id} columns={COLUMNS} shortened={{ count: 3, more: "Show all 5 invites" }} />,
  );
  const body = elements(find(root, byTag("tbody"))!);
  const HIDDEN = "group-data-shortened/more-rows:not-print:hidden";

  it("has every row in the page, and hides those after the first ones on the screen only", () => {
    expect(body.map((row) => textOf(elements(row)[0]))).toEqual(rows.map((row) => row.email));
    expect(body.map((row) => classesOf(row).includes(HIDDEN))).toEqual([false, false, false, true, true]);
    const list = find(root, byAttr("data-shortened"));
    expect(find(list!, byTag("table"))).toBeDefined();
  });

  it("can focus the first row that appears, and no other", () => {
    expect(body.map((row) => [row.attrs.tabindex, "data-first-more" in row.attrs])).toEqual([
      [undefined, false],
      [undefined, false],
      [undefined, false],
      ["-1", true],
      [undefined, false],
    ]);
  });

  it("ends the panel with the button, which isn't printed", () => {
    const button = findAll(root, byTag("button")).at(-1)!;
    expect(textOf(button)).toBe("Show all 5 invites");
    expect(classesOf(button.parent!)).toContain("print:hidden");
  });

  it("has no button and hides nothing without it", () => {
    const whole = renderMarkup(<DataTable label="Invites" look="rows" rows={rows} rowKey={(row) => row.id} columns={COLUMNS} shortened={null} />);
    expect(find(whole, byAttr("data-shortened"))).toBeUndefined();
    expect(elements(find(whole, byTag("tbody"))!).some((row) => classesOf(row).includes(HIDDEN))).toBe(false);
  });
});

describe("DataTable with row links", () => {
  const people = (rowLinks: boolean) => {
    const columns: DataTableColumn<Row>[] = [
      { id: "person", header: "Person", grow: true, cell: (row) => <PersonCell name={row.email} href={`/people/${row.id}`} /> },
      { id: "open", header: "Open", hideHeader: true, cell: (row) => <OpenRowLink href={`/people/${row.id}`} /> },
    ];
    const root = renderMarkup(<DataTable label="People" look="rows" rowLinks={rowLinks} rows={ROWS} rowKey={(row) => row.id} columns={columns} />);
    return elements(find(root, byTag("tbody"))!);
  };

  it("shows a pointer over its rows only", () => {
    expect(people(true).every((row) => classesOf(row).includes("cursor-pointer"))).toBe(true);
    expect(people(false).some((row) => classesOf(row).includes("cursor-pointer"))).toBe(false);
  });

  it("keeps one link per row for the keyboard and screen readers, the one a click follows", () => {
    for (const row of people(true)) {
      const reachable = findAll(row, byTag("a")).filter(({ attrs }) => attrs.tabindex !== "-1" && !("aria-hidden" in attrs));
      expect(reachable).toHaveLength(1);
      expect(findAll(row, byAttr("data-row-link"))).toEqual(reachable);
      expect([row.attrs.tabindex, row.attrs.role]).toEqual([undefined, "row"]);
    }
  });
});

describe("DataTable with the rows look", () => {
  const columns: DataTableColumn<Row>[] = [
    { ...COLUMNS[0] },
    { ...COLUMNS[1], stacked: "end" },
    { id: "id", header: "Id", stacked: "hidden", cell: (row) => row.id },
    { ...COLUMNS[2] },
  ];
  const root = renderMarkup(<DataTable label="Invites" look="rows" rows={ROWS} rowKey={(row) => row.id} columns={columns} />);
  const row = elements(find(root, byTag("tbody"))!)[0];
  const [email, status, id, actions] = elements(row);

  it("is one panel at every width, with the explicit roles kept", () => {
    const panel = elements(find(root, (element) => classesOf(element).includes("@container/data-table"))!)[0];
    expect(classesOf(panel)).toEqual(expect.arrayContaining(["bg-card", "rounded-2xl"]));
    expect(row.attrs.role).toBe("row");
    expect(elements(row).every((cell) => cell.attrs.role === "cell")).toBe(true);
    expect(findAll(root, byTag("th")).map(textOf)).toEqual(["Email", "Status", "Id", "Actions"]);
  });

  it("puts an `end` cell beside the growing one, hides a `hidden` one, and gives the rest their own line while stacked", () => {
    expect(classesOf(row)).toEqual(expect.arrayContaining(["flex", "flex-wrap"]));
    expect(classesOf(email)).toContain("flex-1");
    expect(classesOf(status)).toContain("flex-none");
    expect(classesOf(status)).not.toContain("hidden");
    expect(classesOf(id)).toEqual(expect.arrayContaining(["hidden", "@2xl/data-table:table-cell"]));
    expect(classesOf(actions)).toContain("basis-full");
  });

  it("lets each row decide where a cell goes", () => {
    const byRow = renderMarkup(
      <DataTable
        label="Invites"
        look="rows"
        rows={ROWS}
        rowKey={(item) => item.id}
        columns={[COLUMNS[0], { ...COLUMNS[1], stacked: (item) => (item.action ? "hidden" : "end") }]}
      />,
    );
    const cells = elements(find(byRow, byTag("tbody"))!).map((item) => classesOf(elements(item)[1]));
    expect(cells.map((classes) => classes.includes("hidden"))).toEqual([true, false]);
    expect(cells[1]).toContain("flex-none");
  });

  it("never splits a row across two printed pages", () => {
    expect(classesOf(row)).toContain("break-inside-avoid");
  });

  it("shows a column that is only for wide tables from 56rem on, header and cell alike", () => {
    const wide = renderMarkup(
      <DataTable label="Invites" look="rows" rows={ROWS} rowKey={(r) => r.id} columns={[COLUMNS[0], { ...COLUMNS[1], wideOnly: true }]} />,
    );
    for (const cell of [findAll(wide, byTag("th"))[1], elements(elements(find(wide, byTag("tbody"))!)[0])[1]]) {
      expect(classesOf(cell)).toEqual(expect.arrayContaining(["hidden", "@4xl/data-table:table-cell"]));
      expect(classesOf(cell)).not.toContain("@2xl/data-table:table-cell");
    }
  });

  it("shows a column that fits sooner from 46rem on, header and cell alike", () => {
    const wide = renderMarkup(
      <DataTable label="Invites" look="rows" rows={ROWS} rowKey={(r) => r.id} columns={[COLUMNS[0], { ...COLUMNS[1], wideOnly: "46rem" }]} />,
    );
    for (const cell of [findAll(wide, byTag("th"))[1], elements(elements(find(wide, byTag("tbody"))!)[0])[1]]) {
      expect(classesOf(cell)).toEqual(expect.arrayContaining(["hidden", "@min-[46rem]/data-table:table-cell"]));
      expect(classesOf(cell)).not.toContain("@2xl/data-table:table-cell");
    }
  });

  it("shows no labels above the values", () => {
    expect(findAll(row, byAttr("aria-hidden", "true"))).toEqual([]);
  });
});
