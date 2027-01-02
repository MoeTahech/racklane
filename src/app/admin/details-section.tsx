import { DetailList, type DetailItem } from "@/components/detail-list";
import { SectionHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";

/** The facts beside a member's or a membership's lists. */
export function DetailsSection({ items }: { items: readonly DetailItem[] }) {
  return (
    <section>
      <SectionHeader title="Details" />
      <Card size="lg">
        <CardContent>
          <DetailList look="rows" items={items} />
        </CardContent>
      </Card>
    </section>
  );
}
