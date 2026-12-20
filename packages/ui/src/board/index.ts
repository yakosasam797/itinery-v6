// Barrel for the board area: KanbanBoard + KanbanCard and their vocabulary (StageLabel, KanbanSignal,
// PriorityDot), the record preview drawer used by board and list pages, and the Board | List switch.
export { KanbanBoard } from "./KanbanBoard/KanbanBoard";
export type { KanbanBoardProps, KanbanCardState, KanbanColumnSummary } from "./KanbanBoard/KanbanBoard";
export { KanbanCard } from "./KanbanCard/KanbanCard";
export type { KanbanCardProps, KanbanCardDensity, KanbanCardAssign, KanbanCardAssignee, KanbanCardRelatedRecord } from "./KanbanCard/KanbanCard";
export { KanbanSignal, describeKanbanSignal } from "./KanbanSignal/KanbanSignal";
export type { KanbanSignalProps, KanbanDueSignalProps, KanbanAgeSignalProps, KanbanFlagSignalProps, KanbanSignalText } from "./KanbanSignal/KanbanSignal";
export { StageLabel } from "./StageLabel/StageLabel";
export type { StageLabelProps } from "./StageLabel/StageLabel";
export { PriorityDot, PRIORITY_LEVELS, PRIORITY_LEVEL_IDS } from "./PriorityDot/PriorityDot";
export type { PriorityDotProps, PriorityLevel } from "./PriorityDot/PriorityDot";
export { RecordPreviewPanel, RecordPreviewSection } from "./RecordPreviewPanel/RecordPreviewPanel";
export type { RecordPreviewPanelProps, RecordPreviewSectionProps } from "./RecordPreviewPanel/RecordPreviewPanel";
export { BoardViewSwitch } from "./BoardViewSwitch/BoardViewSwitch";
export type { BoardViewSwitchProps, BoardView } from "./BoardViewSwitch/BoardViewSwitch";
export type { KanbanColumn, KanbanDropZone, KanbanMove, KanbanMoveResult } from "./shared/types";
