import type { AnchorHTMLAttributes, MouseEvent, Ref } from "react";
import { Icon } from "../../icons";
import { cx } from "../../utils/cx";
import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";

export interface TextLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "onClick"> {
  href?: string;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  /** Opens in a new tab with rel="noreferrer" and shows the external-link icon. */
  external?: boolean;
  ref?: Ref<HTMLAnchorElement>;
}

/**
 * Inline teal link inside text. With `href` renders an anchor; without it renders a
 * button styled as a link.
 */
export function TextLink({ href, onClick, external = false, className, children, target, rel, ...rest }: TextLinkProps) {
  const classes = cx("pt-text-link", className);
  if (href === undefined) {
    return (
      <button
        type="button"
        className={classes}
        onClick={onClick}
        id={rest.id}
        title={rest.title}
        aria-label={rest["aria-label"]}
      >
        {children}
      </button>
    );
  }
  return (
    <a
      href={href}
      onClick={onClick}
      className={classes}
      target={external ? "_blank" : target}
      rel={external ? "noreferrer" : rel}
      {...rest}
    >
      {children}
      {external && (
        <>
          <Icon name="external-link" size="xs" className="pt-text-link__external" />
          <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
        </>
      )}
    </a>
  );
}
