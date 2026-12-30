import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { CardTitleHeading } from "./card-title-heading";
import { Main } from "./main";

/** Page body that centers a single card (auth and invite pages). */
export function CenteredPage({ children }: { children: ReactNode }) {
  return <Main className="flex flex-1 items-start justify-center px-4 py-12 sm:items-center">{children}</Main>;
}

/** The card's width, for a placeholder that stands in for it. */
export const CENTERED_CARD_WIDTH = "w-full max-w-(--centered-card,24rem)";

/** Keeps each hyphenated word on one line; the text itself is unchanged. */
function unbrokenHyphenatedWords(title: string): ReactNode[] {
  // The capture group puts the hyphenated words at the odd indexes.
  return title.split(/(\S*\w-\w\S*)/).map((part, index) =>
    index % 2 ? (
      <span key={index} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/** Titles up to this length fit on one line of the wider card at the large size. */
const SHORT_TITLE = 14;

/**
 * A single-task card whose title is the page's `<h1>`. Pass `focusTitle` on a success view that
 * replaces a form, so focus moves to its heading when it appears. `AthletePage` makes the card wider and
 * its title larger through the `--centered-*` variables.
 */
export function CenteredCard({
  title,
  description,
  children,
  footer,
  focusTitle = false,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  focusTitle?: boolean;
}) {
  return (
    <Card size="lg" className={CENTERED_CARD_WIDTH}>
      <CardHeader>
        <CardTitleHeading focus={focusTitle} long={title.length > SHORT_TITLE}>
          {unbrokenHyphenatedWords(title)}
        </CardTitleHeading>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      {children ? <CardContent>{children}</CardContent> : null}
      {footer ? <CardContent className="text-center text-muted-foreground">{footer}</CardContent> : null}
    </Card>
  );
}
