import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { HighlightedText } from "@/components/highlighted-text";
import { NoMatches } from "@/components/no-matches";
import { SectionHeader } from "@/components/page-header";
import { PageSections } from "@/components/page-parts";
import { PersonCell } from "@/components/person-cell";
import { SearchForm } from "@/components/search-form";
import { InviteStatusBadge } from "@/components/status-badge";
import { TextLink } from "@/components/text-link";
import { requirePageUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { countText, foundText } from "@/lib/found-text";
import { listHref, singleParams } from "@/lib/list-href";
import { formatDay } from "@/lib/memberships-ui/display";
import { listTrainerInvites, type TrainerInviteListItem } from "@/lib/services/trainer-invites";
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

/** The trainers and the invites, or those a search finds: trainers by name or email, invites by the email they went to. */
export async function TrainersOverview({ searchParams }: { searchParams: PageProps<"/admin/trainers">["searchParams"] }) {
  const { q } = singleParams(await searchParams, ["q"]);
  const address = listHref(PATH, { q });
  await requirePageUser(address, "ADMIN");
  const query = parseListSearch(q);
  const [trainers, invites, settings] = await Promise.all([
    listTrainers({ q }),
    listTrainerInvites({ q }),
    db.gymSettings.findUnique({ where: { id: 1 }, select: { timeZone: true } }),
  ]);
  const timeZone = settings?.timeZone ?? "Asia/Beirut";
  const waiting = invites.filter((invite) => invite.status === "PENDING").length;
  const everyone = { href: PATH, label: "Show everyone" };

  return (
    <PageSections>
      <SearchForm
        label="Search trainers and invites"
        path={PATH}
        query={query}
        found={`${foundText(trainers.length, "trainer", "trainers")}, ${foundText(invites.length, "invite", "invites").toLowerCase()}`}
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

      <section>
        <InviteActionsProvider address={address}>
          <SectionHeader title="Invites" count={waiting > 0 ? `${waiting} waiting` : undefined} />
          <InviteResults />
          {query && invites.length === 0 ? (
            <NoMatches before="No invites match" query={query} link={everyone} />
          ) : invites.length === 0 ? (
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
        </InviteActionsProvider>
      </section>
    </PageSections>
  );
}
