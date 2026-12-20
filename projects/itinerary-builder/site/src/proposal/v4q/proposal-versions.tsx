import { Button, Menu, StatusBadge } from "@paryatech/ui";
import { versionAvailable } from "../l-model";
import type { FrozenVersion } from "../l-types";

const draftId = "draft";

export function proposalVersionStatus(version: FrozenVersion) {
  if (version.revoked) return "Revoked";
  if (version.response) return version.response.status;
  if (version.supersededBy) return "Superseded";
  if (!versionAvailable(version)) return "Expired";
  return version.share ? "Sent" : "Saved";
}

export function ProposalVersionSwitcher({ versions, selected, archived, workspace, onSelect, onSaveVersion, saveVersionDisabled }: {
  versions: readonly FrozenVersion[];
  selected?: FrozenVersion;
  archived: boolean;
  workspace?: boolean;
  onSelect: (version?: FrozenVersion) => void;
  onSaveVersion?: () => void;
  saveVersionDisabled?: string;
}) {
  const draftStatus = archived ? "Archived" : "Draft";
  const status = selected ? proposalVersionStatus(selected) : draftStatus;
  const label = selected ? `Version ${selected.number}` : "Working draft";
  const compactLabel = selected ? `V${selected.number}` : "Draft";

  return <Menu
    aria-label="Proposal versions"
    align="start"
    trigger={<Button size="sm" variant="secondary" trailingIcon="chevron-down" data-proposal-version-trigger
      aria-label={selected ? `Proposal version V${selected.number}, ${status}` : `Proposal version, working draft${archived ? ", archived" : ""}`}>
      {workspace ? <><span className="v4s-draft-full">{label}</span><span className="v4s-draft-short">{compactLabel}</span></>
        : <span>{selected ? compactLabel : label}</span>}
      {(!workspace && (selected || archived) || workspace && archived) && <StatusBadge size="sm" domain="proposal" status={status} />}
    </Button>}
    items={[{
      type: "radio-group",
      id: "proposal-versions",
      value: selected?.id ?? draftId,
      onValueChange: (id) => onSelect(versions.find((version) => version.id === id)),
      items: [
        { value: draftId, label: "Working draft", description: draftStatus },
        ...[...versions].reverse().map((version) => ({
          value: version.id,
          label: `Version ${version.number}`,
          description: proposalVersionStatus(version),
        })),
      ],
    }, ...(onSaveVersion ? [
      { type: "separator" as const, id: "save-version-separator" },
      { id: "save-version", label: "Save as new version", icon: "file-plus" as const, disabled: Boolean(saveVersionDisabled),
        description: saveVersionDisabled ?? "Keep a copy for review and sharing", onSelect: onSaveVersion },
    ] : [])]}
  />;
}
