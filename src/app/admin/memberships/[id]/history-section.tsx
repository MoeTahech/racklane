import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { Timeline } from "@/components/timeline";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { auditEntryText } from "@/lib/memberships-ui/audit-text";
import type { MembershipDetail } from "@/lib/services/memberships/queries";
import { formatLocal } from "@/lib/time";

/**
 * The audit trail of a membership and its payments, freezes and invites, newest first, in words. The rows as they
 * are stored are one click away, so nothing is lost by the wording.
 */
export function HistorySection({ detail, hrefFor }: { detail: MembershipDetail; hrefFor: (auditPage: number) => string }) {
  const { audit, membership, payments, freezes, timeZone } = detail;
  // Named after the membership: another membership's page may still be mounted, hidden.
  const sectionId = `audit-${membership.id}`;
  return (
    <section id={sectionId}>
      <Card size="lg">
        <CardHeader>
          <CardTitle role="heading" aria-level={2}>
            History
          </CardTitle>
        </CardHeader>
        <CardContent>
          {audit.entries.length === 0 ? (
            <EmptyState title="No audit entries" />
          ) : (
            <>
              <Timeline
                label="History"
                entries={audit.entries.map((entry) => ({
                  id: entry.id,
                  title: auditEntryText(entry, { payments, freezes, timeZone }),
                  detail: `${entry.actorName ?? "The system"}, ${formatLocal(entry.createdAt, timeZone)}`,
                }))}
              />
              <details className="mt-5 text-sm text-muted-foreground">
                <summary className="flex min-h-6 w-fit cursor-pointer items-center font-medium underline underline-offset-4 pointer-coarse:min-h-11">
                  As stored
                </summary>
                <ul className="mt-2 flex flex-col gap-3">
                  {audit.entries.map((entry) => (
                    <li key={entry.id} className="font-mono text-xs wrap-anywhere">
                      {formatLocal(entry.createdAt, timeZone)} {entry.action} {JSON.stringify(entry.details)}
                    </li>
                  ))}
                </ul>
              </details>
            </>
          )}
          <Pagination page={audit.page} pageCount={audit.pageCount} hrefFor={(target) => `${hrefFor(target)}#${sectionId}`} />
        </CardContent>
      </Card>
    </section>
  );
}
