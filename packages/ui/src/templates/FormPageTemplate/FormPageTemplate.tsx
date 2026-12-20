import type { FormEvent, HTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/cx";

export interface FormPageTemplateProps extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onSubmit"> {
  /** `<PageHeader title />` — "Add vendor". Rendered in a 64px raised band. */
  header: ReactNode;
  /** Message under the header band, in the gutter: `<Banner tone="warning" title="…" />` (e.g. "Draft restored"). */
  banner?: ReactNode;
  /** `<FormSection/>`s, stacked edge to edge with hairlines between them. */
  children: ReactNode;
  /** `<FormFooter><Button>Cancel</Button><Button variant="primary" type="submit">Create</Button></FormFooter>` — sticky. */
  footer: ReactNode;
  /** When set, sections and footer are wrapped in a `<form>` so the primary `type="submit"` button submits. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /** Accessible name of the form (defaults to none; the page h1 names the page). */
  formLabel?: string;
}

/**
 * Create/edit page: raised header band, optional Banner (gutter), full-width FormSections, sticky FormFooter.
 * Bleeds to the workspace edges; FormSection and FormFooter align to the gutter.
 */
export function FormPageTemplate({ header, banner, children, footer, onSubmit, formLabel, className, ...rest }: FormPageTemplateProps) {
  const body = (
    <>
      <div className="pt-form-page__body" data-region="sections">
        {children}
      </div>
      {/* display: contents so the sticky FormFooter sticks within the whole page, not this wrapper. */}
      <div className="pt-form-page__footer" data-region="footer">
        {footer}
      </div>
    </>
  );
  return (
    <div className={cx("pt-form-page", className)} data-template="form" {...rest}>
      <div className="pt-form-page__header" data-region="header">
        {header}
      </div>
      {banner != null && (
        <div className="pt-form-page__banner" data-region="banner">
          {banner}
        </div>
      )}
      {onSubmit ? (
        <form
          className="pt-form-page__form"
          aria-label={formLabel}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(event);
          }}
        >
          {body}
        </form>
      ) : (
        body
      )}
    </div>
  );
}
