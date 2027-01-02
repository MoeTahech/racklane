import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { SectionHeader } from "@/components/page-header";
import { PersonCell } from "@/components/person-cell";
import { InviteStatusBadge } from "@/components/status-badge";
import { TextLink } from "@/components/text-link";
import { requirePageUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatDay } from "@/lib/memberships-ui/display";
import { listTrainerInvites, type TrainerInviteListItem } from "@/lib/services/trainer-invites";
import { listTrainers } from "@/lib/services/users";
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

export async function TrainersOverview() {
  await requirePageUser("/admin/trainers", "ADMIN");
  const [trainers, invites, settings] = await Promise.all([
    listTrainers(),
    listTrainerInvites(),
    db.gymSettings.findUnique({ where: { id: 1 }, select: { timeZone: true } }),
  ]);
  const timeZone = settings?.timeZone ?? "Asia/Beirut";
  const waiting = invites.filter((invite) => invite.status === "PENDING").length;

  return (
    <div className="flex flex-col gap-8">
      <section>
        <SectionHeader
          title="Team"
          note={trainers.length > 0 ? String(trainers.length) : undefined}
          description={
            <>
              Change roles on the <TextLink href="/admin/users">Users page</TextLink>.
            </>
          }
        />
        {trainers.length === 0 ? (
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
                cell: (trainer) => <PersonCell name={trainer.name} detail={trainer.email} />,
              },
              { id: "joined", header: "Joined", stacked: "hidden", cell: (trainer) => formatDay(trainer.createdAt, timeZone) },
            ]}
          />
        )}
      </section>

      <section>
        <InviteActionsProvider>
          <SectionHeader title="Invites" note={waiting > 0 ? `${waiting} waiting` : undefined} />
          <InviteResults />
          {invites.length === 0 ? (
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
                      <p className="font-semibold">{invite.email}</p>
                      <p className="text-sm text-muted-foreground">{inviteStanding(invite, timeZone)}</p>
                      <p className="text-sm text-muted-foreground">
                        Invited {formatDay(invite.createdAt, timeZone)} by {invite.invitedByName}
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
    </div>
  );
}
