import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { HighlightedText } from "@/components/highlighted-text";
import { ListPages } from "@/components/list-pages";
import { NoMatches } from "@/components/no-matches";
import { SectionHeader } from "@/components/page-header";
import { PageSections } from "@/components/page-parts";
import { Pagination } from "@/components/pagination";
import { PersonCell } from "@/components/person-cell";
import { SearchForm } from "@/components/search-form";
import { InviteStatusBadge } from "@/components/status-badge";
import { TextLink } from "@/components/text-link";
import { requirePageUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { countText, foundText } from "@/lib/found-text";
import { listHref, singleParams } from "@/lib/list-href";
import { formatDay } from "@/lib/memberships-ui/display";
import { parseListPage } from "@/lib/services/memberships/queries";
import { listTrainerInvites, TRAINER_INVITES_PAGE_SIZE, type TrainerInviteListItem } from "@/lib/services/trainer-invites";
import { listTrainers, parseListSearch } from "@/lib/services/users";
import { formatLocal } from "@/lib/time";
import { InviteActions, InviteActionsProvider, InviteResults } from "./invite-forms";

/** What became of an invite, and when. */
function inviteStanding({ status, expiresAt, acceptedAt, revokedAt }: TrainerInviteListItem, timeZone: string): string {
  switch (status) {
    case "PENDING":
      return `Link works until ${formatLocal(expiresAt, timeZone)}`;
    case "ACCEPTED":
      return acceptedAt ? `Accepted ${formatDay(acceptedAt, timeZone)}` : "Accepted";
    case "REVOKED":
      return revokedAt ? `Withdrawn ${formatDay(revokedAt, timeZone)}` : "Withdrawn";
    case "EXPIRED":
      return `Ran out ${formatDay(expiresAt, timeZone)}`;
  }
}

const PATH = "/admin/trainers";
const INVITES_ID = "trainer-invites";

/** This page's address with its search, on the given page of the invites. */
function trainersHref(q: string | undefined, invitesPage: number): string {
  return listHref(PATH, { q, invites: invitesPage > 1 ? String(invitesPage) : null });
}

/** The trainers and the invites, or those a search finds: trainers by name or email, invites by the email they went to. */
export async function TrainersOverview({ searchParams }: { searchParams: PageProps<"/admin/trainers">["searchParams"] }) {
  const raw = await searchParams;
  const { q } = singleParams(raw, ["q"]);
  const address = trainersHref(q, parseListPage(raw.invites));
  await requirePageUser(address, "ADMIN");
  const query = parseListSearch(q);
  const [trainers, { invites, total, waiting, page, pageCount }, settings] = await Promise.all([
    listTrainers({ q }),
    listTrainerInvites({ q, page: raw.invites }),
    db.gymSettings.findUnique({ where: { id: 1 }, select: { timeZone: true } }),
  ]);
  const timeZone = settings?.timeZone ?? "Asia/Beirut";
  const everyone = { href: PATH, label: "Show everyone" };

  return (
    <PageSections>
      <SearchForm
        label="Search trainers and invites"
        path={PATH}
        query={query}
        found={`${foundText(trainers.length, "trainer", "trainers")}, ${foundText(total, "invite", "invites").toLowerCase()}`}
      />
      <section>
        <SectionHeader
          title="Team"
          count={trainers.length > 0 ? countText(trainers.length, "person", "people") : undefined}
          actions={
            <TextLink href="/admin/users" className="text-sm">
              Change roles on the Users page
            </TextLink>
          }
        />
        {query && trainers.length === 0 ? (
          <NoMatches before="No trainers match" query={query} link={everyone} />
        ) : trainers.length === 0 ? (
          <EmptyState title="No trainers yet" description="People with the trainer role appear here." />
        ) : (
          <DataTable
            label="Team"
            look="rows"
            rows={trainers}
            rowKey={(trainer) => trainer.id}
            columns={[
              {
                id: "trainer",
                header: "Trainer",
                grow: true,
                cell: (trainer) => <PersonCell name={trainer.name} detail={trainer.email} highlight={query} />,
              },
              { id: "joined", header: "Joined", stacked: "hidden", cell: (trainer) => formatDay(trainer.createdAt, timeZone) },
            ]}
          />
        )}
      </section>

      <section id={INVITES_ID} className="scroll-mt-2">
        <InviteActionsProvider address={address}>
          <SectionHeader
            title="Invites"
            count={waiting > 0 ? `${waiting} waiting` : undefined}
            pages={
              <ListPages
                page={page}
                pageCount={pageCount}
                pageSize={TRAINER_INVITES_PAGE_SIZE}
                total={total}
                hrefFor={(target) => trainersHref(query, target)}
              />
            }
          />
          <InviteResults />
          {query && total === 0 ? (
            <NoMatches before="No invites match" query={query} link={everyone} />
          ) : total === 0 ? (
            <EmptyState title="No invites yet" description="Invites you send appear here." />
          ) : (
            <DataTable
              label="Trainer invites"
              look="rows"
              rows={invites}
              rowKey={(invite) => invite.id}
              columns={[
                {
                  id: "invite",
                  header: "Invite",
                  grow: true,
                  cell: (invite) => (
                    <>
                      <p className="font-semibold">
                        <HighlightedText text={invite.email} query={query} />
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {inviteStanding(invite, timeZone)}. Invited {formatDay(invite.createdAt, timeZone)} by {invite.invitedByName}
                      </p>
                    </>
                  ),
                },
                { id: "status", header: "Status", stacked: "end", cell: (invite) => <InviteStatusBadge status={invite.status} /> },
                {
                  id: "actions",
                  header: "Actions",
                  hideHeader: true,
                  align: "end",
                  cell: (invite) =>
                    invite.status === "PENDING" || invite.status === "EXPIRED" ? (
                      <InviteActions
                        inviteId={invite.id}
                        email={invite.email}
                        canRevoke={invite.status === "PENDING"}
                        canResend
                      />
                    ) : null,
                },
              ]}
            />
          )}
          {pageCount > 1 ? (
            <div className="mt-3">
              <Pagination page={page} pageCount={pageCount} hrefFor={(target) => `${trainersHref(query, target)}#${INVITES_ID}`} />
            </div>
          ) : null}
        </InviteActionsProvider>
      </section>
    </PageSections>
  );
}
