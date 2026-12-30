import { ActionResults, ActionResultsProvider } from "@/components/action-results";
import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { FilterChips } from "@/components/filter-chips";
import { Pagination } from "@/components/pagination";
import { PersonCell } from "@/components/person-cell";
import { SearchForm } from "@/components/search-form";
import { ROLE_LABELS, type AppRole } from "@/lib/auth/constants";
import { requirePageUser } from "@/lib/auth/session";
import { listHref, singleParams } from "@/lib/list-href";
import { formatDay } from "@/lib/memberships-ui/display";
import { parseListPage } from "@/lib/services/memberships/queries";
import { listUsers } from "@/lib/services/users";
import { cn } from "@/lib/utils";
import { ChangeRole } from "./role-form";

type SearchParams = PageProps<"/admin/users">["searchParams"];

const PATH = "/admin/users";

const FILTERS: readonly { id: AppRole | "all"; label: string }[] = [
  { id: "all", label: "Everyone" },
  { id: "ADMIN", label: "Admins" },
  { id: "TRAINER", label: "Trainers" },
  { id: "MEMBER", label: "Members" },
];

/** Everyone who can sign in: search, filters by role with their counts, "Change role", and paging. */
export async function UsersList({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const admin = await requirePageUser(listHref(PATH, singleParams(raw, ["q", "role"]), parseListPage(raw.page)), "ADMIN");
  const { users, counts, page, pageCount, query, role, timeZone } = await listUsers(raw);

  const chips = FILTERS.map(({ id, label }) => ({
    id,
    label,
    count: counts[id],
    href: listHref(PATH, { q: query, role: id === "all" ? null : id }),
    current: id === (role ?? "all"),
  }));

  return (
    <ActionResultsProvider>
      <div className="flex flex-col gap-5">
        <SearchForm label="Search users" placeholder="Search by name or email" query={query} keep={{ role: role ?? undefined }} />
        <FilterChips label="Filter by role" chips={chips} />

        <div>
          <ActionResults />
          {users.length === 0 ? (
            <EmptyState title="No users found" description={query ? "Try a different name or email, or another filter." : undefined} />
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
                    <PersonCell name={user.id === admin.id ? `${user.name} (you)` : user.name} initialsOf={user.name} detail={user.email} />
                  ),
                },
                {
                  id: "role",
                  header: "Role",
                  stacked: "end",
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
                  cell: (user) => <ChangeRole userId={user.id} userName={user.name} role={user.role} isSelf={user.id === admin.id} />,
                },
              ]}
            />
          )}
        </div>

        <Pagination page={page} pageCount={pageCount} hrefFor={(target) => listHref(PATH, { q: query, role }, target)} />
      </div>
    </ActionResultsProvider>
  );
}
