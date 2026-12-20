import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { Avatar, IconButton } from "../../primitives";
import type { AvatarTone } from "../../primitives";
import { Menu } from "../../overlays";
import type { MenuItem } from "../../overlays";
import { cx } from "../../utils/cx";

export interface RecordHeaderMedia {
  /** Thumbnail URL (70px, radius md). Decorative: the title names the record. */
  src?: string;
  /** Name for an initials tile when there is no image. */
  name?: string;
  /** Icon tile when the record has no image or initials (e.g. a service type icon). */
  icon?: IconName;
  /**
   * Tone of the initials tile: `person` (pink) for people and families, `work` (teal, default)
   * for organisations — vendors, agencies, corporates.
   */
  tone?: AvatarTone;
}

export interface RecordHeaderProps extends Omit<HTMLAttributes<HTMLElement>, "title" | "children"> {
  /** Record name, e.g. "Trailmakers Experiences". */
  title: string;
  /** Region and its parent in the context row, e.g. Munnar · Kerala. */
  region?: string;
  parentRegion?: string;
  media?: RecordHeaderMedia;
  /**
   * Meta items joined with "·": `<IconText icon="map-pin">Kochi, India</IconText>`, `<IdChip/>`, dates.
   * Each separator leads its item, so wrapping never leaves a dangling dot; below 520px the dots drop.
   */
  meta?: ReactNode[];
  /** Small tags shown beside the title. */
  tags?: ReactNode;
  /** Right-aligned record actions, normally a tertiary sm Button ("Edit vendor"). */
  actions?: ReactNode;
  /** Additional working record actions, shown in a contextual kebab beside actions. */
  moreActions?: MenuItem[];
}

function RecordMedia({ media }: { media: RecordHeaderMedia }) {
  if (media.src) {
    return <img className="pt-record-header__media pt-record-header__media--image" src={media.src} alt="" />;
  }
  if (media.icon) {
    return (
      <span className="pt-record-header__media pt-record-header__media--icon" aria-hidden="true">
        <Icon name={media.icon} size="xl" />
      </span>
    );
  }
  if (media.name) {
    return <Avatar className="pt-record-header__media" name={media.name} size="xl" tone={media.tone ?? "work"} aria-hidden="true" />;
  }
  return null;
}

/**
 * Record detail header card: [media] title on row one, "·"-joined meta on
 * row two, actions on the right. Narrow cards reflow the complete identity below
 * media/actions — no eyebrow or descriptive copy.
 */
export function RecordHeader({ title, region, parentRegion, media, meta, tags, actions, moreActions, className, ...rest }: RecordHeaderProps) {
  const metaItems = [region, parentRegion, ...(meta ?? [])].filter((item) => item != null && item !== false && item !== "");
  const hasMoreActions = moreActions?.some((item) => item.type === "radio-group" ? item.items.some((option) => !option.disabled) : item.type !== "label" && item.type !== "separator" && !item.disabled);
  return (
    <header className={cx("pt-record-header", className)} {...rest}>
      <div className="pt-record-header__layout">
        {media && <RecordMedia media={media} />}
        <div className="pt-record-header__main">
          <div className="pt-record-header__title-row">
            <h1 className="pt-record-header__title" title={title}>
              {title}
            </h1>
            {tags != null && <span className="pt-record-header__tags">{tags}</span>}
          </div>
          {metaItems.length > 0 && (
            <div className="pt-record-header__meta">
              {metaItems.map((item, index) => (
                // The separator lives inside the item it precedes, so a wrapped line never ends in "·".
                <span key={index} className="pt-record-header__meta-item">
                  {index > 0 && (
                    <span className="pt-record-header__separator" aria-hidden="true">
                      ·
                    </span>
                  )}
                  {item}
                </span>
              ))}
            </div>
          )}
        </div>
        {(actions != null || hasMoreActions) && <div className="pt-record-header__actions">
          {actions}
          {hasMoreActions && <Menu trigger={<IconButton icon="more-vertical" variant="ghost" size="sm" label={`More actions for ${title}`} tooltip={false} />} items={moreActions!} />}
        </div>}
      </div>
    </header>
  );
}
