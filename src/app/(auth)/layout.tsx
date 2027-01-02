import { AthletePage } from "@/components/athlete-page";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return <AthletePage>{children}</AthletePage>;
}
