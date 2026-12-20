import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "../../icons";
import { cx } from "../../utils/cx";

export interface Step {
  title: string;
  description?: string;
  content?: ReactNode;
  state?: "upcoming" | "current" | "complete";
}
export interface StepsProps extends Omit<HTMLAttributes<HTMLOListElement>, "children"> {
  steps: Step[];
  /** Numbered instructions, horizontal wizard, bounded checklist rail, or compact segmented strip. */
  variant?: "instructions" | "progress" | "cards" | "compact";
  currentStep?: number;
}

export function Steps({ steps, variant = "cards", currentStep, className, ...rest }: StepsProps) {
  const activeStep = currentStep ?? (variant === "cards" ? 0 : undefined);
  const stateOf = (step: Step, index: number) => step.state ?? (activeStep === undefined ? "upcoming" : index < activeStep ? "complete" : index === activeStep ? "current" : "upcoming");
  const active = steps.findIndex((step,index) => stateOf(step,index) === "current");
  const completed = steps.filter((step,index) => stateOf(step,index) === "complete").length;
  const list = <ol className={cx("pt-steps", `pt-steps--${variant}`, className)} role="list" {...rest}>
    {steps.map((step,index) => {
      const state = stateOf(step,index);
      const showDetail = variant === "instructions" || (variant === "cards" && state === "current");
      return <li key={`${step.title}-${index}`} className="pt-steps__step" data-state={state} aria-current={state === "current" ? "step" : undefined}>
        <span className="pt-steps__number" aria-hidden="true">{state === "complete" ? <Icon name="check" size="sm" /> : index+1}</span>
        <div className="pt-steps__content"><div className="pt-steps__copy">
          <span className="pt-steps__title"><span className="pt-visually-hidden">Step {index+1}{state === "complete" ? ", complete" : ""}: </span>{step.title}</span>
          {showDetail && step.description && <span className="pt-steps__description">{step.description}</span>}
        </div>{showDetail && step.content != null && <div className="pt-steps__body">{step.content}</div>}</div>
      </li>;
    })}
  </ol>;
  if (variant === "instructions" || variant === "compact") return list;
  return <div className={cx("pt-steps-view", `pt-steps-view--${variant}`)}>
    <p className="pt-steps-view__count">{variant === "progress" ? active >= 0 ? `Step ${active+1} of ${steps.length}` : `${completed} of ${steps.length} complete` : `${completed} of ${steps.length} complete`}</p>
    {list}
    {variant === "progress" && active >= 0 && <section className="pt-steps-view__detail" aria-label="Current step"><h3>{steps[active].title}</h3>{steps[active].description && <p>{steps[active].description}</p>}{steps[active].content != null && <div className="pt-steps__body">{steps[active].content}</div>}</section>}
  </div>;
}
