import { ActionResults, ActionResultsProvider } from "@/components/action-results";
import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { FilterChips } from "@/components/filter-chips";
import { ListPages } from "@/components/list-pages";
import { ListToolbar } from "@/components/list-toolbar";
import { NoMatches } from "@/components/no-matches";
import { PageParts } from "@/components/page-parts";
import { Pagination } from "@/components/pagination";
import { PersonCell } from "@/components/person-cell";
import { SearchForm } from "@/components/search-form";
import { ROLE_LABELS, ROLES, type AppRole } from "@/lib/auth/constants";
import { requirePageUser } from "@/lib/auth/session";
import { foundText } from "@/lib/found-text";
import { listHref, singleParams } from "@/lib/list-href";
import { formatDay } from "@/lib/memberships-ui/display";
import { parseListPage } from "@/lib/services/memberships/queries";
import { listUsers, USERS_PAGE_SIZE } from "@/lib/services/users";
import { cn } from "@/lib/utils";
import { UserActions } from "./role-form";

type SearchParams = PageProps<"/admin/users">["searchParams"];

const PATH = "/admin/users";

const FILTER_LABELS: Readonly<Record<AppRole | "all", string>> = { all: "Everyone", ADMIN: "Admins", TRAINER: "Trainers", MEMBER: "Members" };
const FILTERS = ["all", ...ROLES.toReversed()] as const;

/** What the page shows, loaded once for `UsersList` and `UsersPages`, after the admin check. */
export async function loadUsersList(searchParams: SearchParams) {
  const raw = await searchParams;
  const address = listHref(PATH, singleParams(raw, ["q", "role"]), parseListPage(raw.page));
  const admin = await requirePageUser(address, "ADMIN");
  const { counts, page, pageCount, query, role, ...rest } = await listUsers(raw);
  const hrefFor = (target: number) => listHref(PATH, { q: query, role }, target);
  const pages = { page, pageCount, pageSize: USERS_PAGE_SIZE, total: counts[role ?? "all"], hrefFor };
  return { ...rest, address, adminId: admin.id, counts, query, role, pages };
}

type ListProps = { list: ReturnType<typeof loadUsersList> };

export async function UsersPages({ list }: ListProps) {
  return <ListPages {...(await list).pages} />;
}

/** Everyone who can sign in: search, filters by role with their counts, a menu per row, and paging. */
export async function UsersList({ list }: ListProps) {
  const { address, users, adminId, counts, pages, query, role, timeZone } = await list;
  const { total } = pages;

  const chips = FILTERS.map((id) => ({
    id,
    label: FILTER_LABELS[id],
    count: counts[id],
    href: listHref(PATH, { q: query, role: id === "all" ? null : id }),
    current: id === (role ?? "all"),
  }));

  return (
    <ActionResultsProvider address={address}>
      <PageParts>
        <ListToolbar
          search={<SearchForm label="Search users" path={PATH} query={query} keep={{ role }} found={foundText(total, "person", "people")} />}
        >
          <FilterChips label="Filter by role" chips={chips} />
        </ListToolbar>

        <div>
          <ActionResults />
          {query && total === 0 ? (
            <NoMatches before="No users match" query={query} link={{ href: listHref(PATH, { role }), label: "Show everyone" }} />
          ) : users.length === 0 ? (
            <EmptyState title="No users found" />
          ) : (
            <DataTable
              label="Users"
              look="rows"
              rows={users}
              rowKey={(user) => user.id}
              columns={[
                {
                  id: "user",
                  header: "Person",
                  grow: true,
                  cell: (user) => (
                    <PersonCell
                      name={user.id === adminId ? `${user.name} (you)` : user.name}
                      initialsOf={user.name}
                      detail={user.email}
                      phoneDetail={`${ROLE_LABELS[user.role]}, joined ${formatDay(user.createdAt, timeZone)}`}
                      highlight={query}
                    />
                  ),
                },
                {
                  id: "role",
                  header: "Role",
                  stacked: "hidden",
                  cell: (user) => (
                    <p className={cn(user.role === "MEMBER" ? "text-muted-foreground" : "font-semibold")}>{ROLE_LABELS[user.role]}</p>
                  ),
                },
                { id: "joined", header: "Joined", stacked: "hidden", cell: (user) => formatDay(user.createdAt, timeZone) },
                {
                  id: "action",
                  header: "Actions",
                  hideHeader: true,
                  align: "end",
                  stacked: "end",
                  cell: (user) => <UserActions userId={user.id} userName={user.name} role={user.role} isSelf={user.id === adminId} />,
                },
              ]}
            />
          )}
        </div>

        <Pagination {...pages} />
      </PageParts>
    </ActionResultsProvider>
  );
}
