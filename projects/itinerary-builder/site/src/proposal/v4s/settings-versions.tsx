import { DateText, EmptyState, IconButton, ItemList, Menu, Panel, StatusBadge, type MenuItem } from "@paryatech/ui";
import { versionAvailable } from "../l-model";
import type { FrozenVersion } from "../l-types";
import { proposalVersionStatus } from "../v4q/proposal-versions";
import { deleteVersionIssue, duplicateVersionIssue } from "./saved-versions";

interface SettingsVersionsProps {
  versions: readonly FrozenVersion[];
  disabled: boolean;
  onOpen: (version: FrozenVersion) => void;
  onDuplicate: (version: FrozenVersion) => void;
  onDelete: (version: FrozenVersion) => void;
  onReview: (version: FrozenVersion) => void;
  onCopyLink: (version: FrozenVersion) => void;
  onRevoke: (version: FrozenVersion) => void;
  onBooking: (version: FrozenVersion) => void;
}

export function SettingsVersions({ versions, disabled, onOpen, onDuplicate, onDelete, onReview, onCopyLink, onRevoke, onBooking }: SettingsVersionsProps) {
  return <Panel title="Customer versions" padding="none">
    <ItemList items={[...versions].reverse().map((version) => {
      const label = `Version ${version.number}`;
      const duplicateIssue = duplicateVersionIssue(version);
      const deleteIssue = deleteVersionIssue(version);
      const items: MenuItem[] = [
        { id: "open", label: "Open version", icon: "file", onSelect: () => onOpen(version) },
        { id: "duplicate", label: "Duplicate version", icon: "duplicate",
          disabled: disabled || Boolean(duplicateIssue), description: duplicateIssue, onSelect: () => onDuplicate(version) },
        ...(version.share && !version.revoked ? [
          { id: "copy", label: "Copy customer link", icon: "link" as const, onSelect: () => onCopyLink(version) },
        ] : []),
        ...(!version.response && versionAvailable(version) ? [
          { id: "publish", label: version.share ? "Review customer copy" : "Review to publish", icon: "eye" as const,
            disabled, onSelect: () => onReview(version) },
        ] : []),
        ...(version.share && !version.response && !version.revoked && !version.supersededBy ? [
          { id: "revoke", label: "Revoke customer link", icon: "ban" as const, disabled, destructive: true, onSelect: () => onRevoke(version) },
        ] : []),
        ...(version.response?.status === "Accepted" && version.commercial ? [
          { id: "booking", label: "Create draft booking", icon: "calendar-check" as const, disabled, onSelect: () => onBooking(version) },
        ] : []),
        { id: "delete", label: "Delete version", icon: "trash", disabled: disabled || Boolean(deleteIssue),
          description: deleteIssue, destructive: true, onSelect: () => onDelete(version) },
      ];
      return {
        id: version.id,
        label,
        meta: <DateText value={version.created.slice(0, 10)} />,
        value: <StatusBadge domain="proposal" size="sm" status={proposalVersionStatus(version)} />,
        action: <Menu trigger={<IconButton id={`saved-proposal-version-${version.id}`} icon="more-vertical" size="sm" variant="ghost" label={`Actions for ${label}`} />} items={items} />,
      };
    })} empty={<EmptyState size="sm" icon="file" title="No customer versions yet"
      description="Save a version from the proposal version menu when it is ready to review." />} />
  </Panel>;
}
