import { Main } from "@/components/main";
import { Opening } from "./opening";

export default function Home() {
  return (
    <Main className="flex-1 bg-landing text-landing-foreground">
      <Opening />
    </Main>
  );
}
