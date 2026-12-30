import { membershipEndText } from "@/lib/memberships-ui/display";

type MembershipEndProps = { membership: Parameters<typeof membershipEndText>[0]; timeZone: string; now: Date };

/** The "Ends" cell of an admin list: the day, and below it what that means today. */
export function MembershipEndCell({ membership, timeZone, now }: MembershipEndProps) {
  const { day, detail } = membershipEndText(membership, timeZone, now);
  return (
    <>
      <p className="font-medium">{day}</p>
      {detail ? <p className="text-sm text-muted-foreground">{detail}</p> : null}
    </>
  );
}
