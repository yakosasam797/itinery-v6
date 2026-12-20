import { useEffect, useState } from "react";
import type { HTMLAttributes } from "react";
import { Icon } from "../../icons";
import { cx } from "../../utils/cx";

/** person = pink (people), work = teal (teams/orgs), warm = amber, channel = blue, neutral = slate. */
export type AvatarTone = "person" | "work" | "warm" | "channel" | "neutral";
/** xs20, chip24 (compact rounded media), sm26 (default), md 32, lg 40, xl 48. */
export type AvatarSize = "xs" | "chip" | "sm" | "md" | "lg" | "xl";

export interface AvatarProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /**
   * Full name; used for initials and the accessible name.
   * `null` renders the unassigned slot: a dashed ring with a user-plus glyph, named by `unassignedLabel`.
   */
  name: string | null;
  /** Accessible name of the unassigned slot (`name={null}`). Default "Unassigned". */
  unassignedLabel?: string;
  /** Photo URL. Falls back to initials if it fails to load. */
  src?: string;
  size?: AvatarSize;
  tone?: AvatarTone;
}

/** First letters of the first and last words: "Asha Rao Menon" → "AM". */
export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0][0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** Person/entity avatar: photo or initials on a tone background. */
export function Avatar({
  name,
  src,
  size = "sm",
  tone = "person",
  unassignedLabel = "Unassigned",
  className,
  ...rest
}: AvatarProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  if (name === null) {
    // Empty owner/assignee slot keeps the rounded shape with a dashed outline.
    return (
      <span
        role="img"
        aria-label={unassignedLabel}
        className={cx("pt-avatar", `pt-avatar--${size}`, "pt-avatar--rounded", "pt-avatar--unassigned", className)}
        {...rest}
      >
        <Icon name="user-plus" size={size === "lg" || size === "xl" ? "md" : "xs"} />
      </span>
    );
  }

  const showImage = Boolean(src) && !failed;

  return (
    <span
      role="img"
      aria-label={name}
      className={cx(
        "pt-avatar",
        `pt-avatar--${size}`,
        `pt-avatar--${tone}`,
        "pt-avatar--rounded",
        showImage && "pt-avatar--image",
        className,
      )}
      {...rest}
    >
      {showImage ? (
        <img className="pt-avatar__image" src={src} alt="" onError={() => setFailed(true)} />
      ) : (
        <span className="pt-avatar__initials" aria-hidden="true">
          {getInitials(name)}
        </span>
      )}
    </span>
  );
}
