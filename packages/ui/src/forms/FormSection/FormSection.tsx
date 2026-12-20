import type { HTMLAttributes, ReactNode } from "react";
import { useId } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { useHeadingLevel } from "../../primitives";
import { cx } from "../../utils/cx";

export interface FormSectionProps extends Omit<HTMLAttributes<HTMLElement>, "title" | "children"> {
  /** Section title, e.g. "Primary contact". */
  title: string;
  /** One or two sentences on what the section captures. */
  description?: string;
  /** Icon shown in a 34px teal tile beside the title. */
  icon?: IconName;
  /**
   * Heading level of the title. Defaults to 2 on pages and to 3 inside Modal / Sheet
   * (their title is the h2), so it rarely needs setting.
   */
  headingLevel?: 2 | 3;
  /** Usually one or more FormGrids. */
  children: ReactNode;
}

/**
 * One section of a sectioned form: intro column (icon tile, title, description)
 * beside the fields. Stacks to one column when narrower than 760px. Use in
 * FormPageTemplate (create pages) and in Modal/Sheet bodies (edit forms).
 */
export function FormSection({ title, description, icon, headingLevel, id, className, children, ...rest }: FormSectionProps) {
  const contextLevel = useHeadingLevel(2);
  const Heading = `h${headingLevel ?? (contextLevel >= 3 ? 3 : 2)}` as "h2" | "h3";
  const autoId = useId();
  const sectionId = id ?? autoId;
  const titleId = `${sectionId}-title`;

  return (
    <section id={sectionId} aria-labelledby={titleId} className={cx("pt-form-section", className)} {...rest}>
      <div className="pt-form-section__inner">
        <div className="pt-form-section__intro">
          {icon ? (
            <span className="pt-form-section__tile" aria-hidden="true">
              <Icon name={icon} size="md" />
            </span>
          ) : null}
          <div className="pt-form-section__copy">
            <Heading id={titleId} className="pt-form-section__title">
              {title}
            </Heading>
            {description ? <p className="pt-form-section__description">{description}</p> : null}
          </div>
        </div>
        <div className="pt-form-section__content">{children}</div>
      </div>
    </section>
  );
}
