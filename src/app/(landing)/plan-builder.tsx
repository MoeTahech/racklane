"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode, type Ref } from "react";
import { LiveRegions } from "@/components/live-regions";
import { SegmentedControl, SegmentedControlFallback } from "@/components/segmented-control";
import {
  buildPlanView,
  lengthText,
  resultText,
  START_CHOICE,
  type PlanChoice,
  type PublicPlan,
} from "@/lib/memberships-ui/plan-builder";
import { PeekingPass } from "./peeking-pass";
import { PassSurface, PlanPass } from "./plan-pass";

const LEGENDS = { people: "Who is training?", classes: "What do you want to use?", months: "For how long?" };

const peopleLabel = (people: number) => (people === 1 ? "Just me" : "Two of us");

const CLASS_LABELS: Record<PublicPlan["classAccess"], string> = {
  NONE: "Gym floor",
  UNLIMITED: "Gym floor and classes",
};

type BuilderLayoutProps = { questions: ReactNode; note: ReactNode; pass: ReactNode; ref?: Ref<HTMLDivElement> };

/**
 * Questions and pass, side by side from `md`. The note keeps two lines where the longest one needs them.
 * Below `md` a flex column, not a grid: a sticky grid item can't leave its row. The choices' scroll margin
 * keeps a focused one above the peeking pass.
 */
function BuilderLayout({ questions, note, pass, ref }: BuilderLayoutProps) {
  // Firefox leaves a choice that is only partly covered where it is. Not on a tap: the page would move under it.
  function showFocusedChoice({ target }: FocusEvent<HTMLElement>) {
    if (target.matches(":focus-visible")) target.scrollIntoView({ block: "nearest" });
  }

  return (
    <div
      ref={ref}
      className="isolate flex flex-col gap-[clamp(24px,4vw,64px)] md:grid md:grid-cols-[1.25fr_1fr] md:items-center"
    >
      <div
        onFocus={showFocusedChoice}
        className="isolate grid gap-5 max-md:[@media(min-height:500px)]:[&_input]:scroll-mb-41"
      >
        {questions}
        <p className="min-h-12 text-[15px] leading-6 text-landing-muted lg:min-h-6">{note}</p>
      </div>
      {pass}
    </div>
  );
}

/** The builder without data, at its final size. The lengths come from the plans, so theirs is empty. */
export function PlanBuilderFallback({ action, note }: { action?: ReactNode; note?: ReactNode }) {
  return (
    <BuilderLayout
      questions={
        <>
          <SegmentedControlFallback legend={LEGENDS.people} labels={[1, 2].map(peopleLabel)} />
          <SegmentedControlFallback legend={LEGENDS.classes} labels={Object.values(CLASS_LABELS)} />
          <SegmentedControlFallback legend={LEGENDS.months} />
        </>
      }
      note={note}
      pass={<PlanPass action={action} />}
    />
  );
}

/** No plans, or a failed read: a message that fills the builder's space. */
function NoPlans({ action }: { action: ReactNode }) {
  return (
    <div className="grid">
      <div aria-hidden className="invisible col-start-1 row-start-1">
        <PlanBuilderFallback action={<div className="h-13.5" />} />
      </div>
      <PassSurface className="col-start-1 row-start-1 flex flex-col items-center justify-center gap-6 text-center">
        <p className="text-[clamp(16px,1.4vw,19px)] text-pretty">Ask at the front desk for our plans and prices.</p>
        <div className="w-full max-w-95">{action}</div>
      </PassSurface>
    </div>
  );
}

export function PlanBuilder({ plans, action }: { plans: readonly PublicPlan[]; action: ReactNode }) {
  // The wanted length stays here while couples show another one, so "Just me" brings it back.
  const [wanted, setWanted] = useState<PlanChoice>(START_CHOICE);
  const [changed, setChanged] = useState(false);
  const builder = useRef<HTMLDivElement>(null);
  const readFirstChoice = useRef(false);

  // A choice made before the script ran sent its event to nobody: take it over, once, without reading it out.
  useEffect(() => {
    if (readFirstChoice.current) return;
    readFirstChoice.current = true;
    const checked = (name: string) => builder.current?.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value;
    const people = checked("people");
    const classAccess = checked("classes");
    const months = checked("months");
    setWanted((start) => ({
      people: people ? Number(people) : start.people,
      classAccess: classAccess === "NONE" || classAccess === "UNLIMITED" ? classAccess : start.classAccess,
      months: months ? Number(months) : start.months,
    }));
  }, []);

  // A route kept in a hidden `<Activity>` comes back without the last announcement.
  useLayoutEffect(() => () => setChanged(false), []);

  const view = buildPlanView(plans, wanted);
  if (!view) return <NoPlans action={action} />;

  function choose(change: Partial<PlanChoice>) {
    // From what is shown, not what was wanted: only the shown options are known to have a plan.
    setWanted({ ...view!.choice, months: wanted.months, ...change });
    setChanged(true);
  }

  return (
    <div className="relative">
      <BuilderLayout
        ref={builder}
        questions={
          <>
            <SegmentedControl
              legend={LEGENDS.people}
              name="people"
              options={view.people.map(({ value, disabled }) => ({ value, disabled, label: peopleLabel(value) }))}
              value={view.choice.people}
              onChange={(people) => choose({ people })}
            />
            <SegmentedControl
              legend={LEGENDS.classes}
              name="classes"
              options={view.classes.map(({ value, disabled }) => ({ value, disabled, label: CLASS_LABELS[value] }))}
              value={view.choice.classAccess}
              onChange={(classAccess) => choose({ classAccess })}
            />
            <SegmentedControl
              legend={LEGENDS.months}
              name="months"
              options={view.lengths.map(({ months, disabled, savingPercent }) => ({
                value: months,
                disabled,
                label: lengthText(months),
                note: savingPercent === null ? undefined : `save ${savingPercent}%`,
              }))}
              value={view.choice.months}
              onChange={(months) => choose({ months })}
            />
          </>
        }
        note={view.note}
        pass={
          <PeekingPass>
            <PlanPass view={view} action={action} />
          </PeekingPass>
        }
      />
      <LiveRegions assertive={false} className="sr-only">
        {changed ? resultText(view) : null}
      </LiveRegions>
    </div>
  );
}
