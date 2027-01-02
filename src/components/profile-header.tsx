import { InitialsAvatar } from "./layout/initials-avatar";

type ProfileHeaderProps = {
  name: string;
  email: string;
  /** What they are at the gym, for staff. */
  role?: string;
};

/** The top of a person's own page, centred: their initials, their name as the `<h1>`, and their email. */
export function ProfileHeader({ name, email, role }: ProfileHeaderProps) {
  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <InitialsAvatar name={name} tone="brand" size="2xl" />
      <h1 className="display-heading mt-1.5 text-[2.125rem] wrap-anywhere text-foreground md:text-[2.5rem]">{name}</h1>
      <p className="text-[0.9375rem] wrap-anywhere text-muted-foreground">{email}</p>
      {role ? <p className="text-sm font-semibold text-foreground">{role}</p> : null}
    </div>
  );
}
