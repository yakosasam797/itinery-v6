/**
 * V4 · M loading state (fix pass 1): the page while the builder's code loads, in M's own final layout, so nothing
 * jumps when it opens (TASTE principle 12: placeholders keep the final regions). The record header and record tabs
 * are the real record-page parts with skeletons in their slots; under them the section tab row (tabs, day jump,
 * options) and the one centered itinerary column: the big numeral, the day line and title, the description, the
 * wide region photo and rows on the axis. No left day column. Shown inside the J loading shell.
 */
import { useEffect, useState } from "react";
import { Panel, RecordHeader, RecordPageTemplate, Skeleton } from "@paryatech/ui";
import { JWorkspaceLoading } from "../v4j/j-loading";
import "../v4-proposal.css";
import "../v4j/j-builder.css";
import "../v4l/l-builder.css";
import "./m-builder.css";
import "../route-first/journey/itinerary.css";
import "../route-first/journey/itinerary-rail.css";
import "../route-first/journey/day-list.css";
import "../route-first/journey/planner.css";

const bar = (width: number, n: number) => <Skeleton key={n} width={`${width}rem`} height="var(--pt-size-control-xs)" radius="md" />;
const line = (width: string) => <Skeleton width={width} height="var(--pt-size-control-xs)" radius="md" />;

function RowSkeleton({ width, photo = true, tag = false }: { width: number; photo?: boolean; tag?: boolean }) {
  return <li className="mt-item">
    <span className="mt-sk-node"><Skeleton width="var(--mt-node)" height="var(--mt-node)" radius="pill" /></span>
    <span className="mt-row">
      {photo && <span className="mt-media"><Skeleton width="100%" height="100%" radius="md" /></span>}
      <span className="mt-text">
        {line(`min(${width}rem, 90%)`)}
        <Skeleton width="min(16rem, 80%)" height="var(--pt-space-3)" radius="md" />
        {tag && <Skeleton width="4.5rem" height="var(--pt-space-5)" radius="md" />}
      </span>
      <span className="mt-aside"><Skeleton width="2.75rem" height="var(--pt-space-3)" radius="md" /></span>
    </span>
  </li>;
}

function DaySkeleton({ first }: { first?: boolean }) {
  return <div className="mt-day" data-full="">
    <span className="mt-sk-num"><Skeleton width="60%" height="var(--mt-num-day)" radius="md" /><Skeleton width="100%" height="var(--mt-num-size)" radius="md" /></span>
    <div className="mt-head mt-sk-head">
      <span className="mt-sk-dayline">{line("10rem")}</span>
      <span className="mt-sk-title"><Skeleton width="min(24rem, 85%)" height="var(--mt-sk-title)" radius="md" /></span>
      {first && <span className="mt-sk-intro">
        <Skeleton width="min(36rem, 100%)" height="var(--pt-space-3)" />
        <Skeleton width="min(20rem, 60%)" height="var(--pt-space-3)" />
        <span className="mt-sk-intro-more"><Skeleton width="45%" height="var(--pt-space-3)" /></span>
      </span>}
    </div>
    <div className="mt-hero"><div className="mt-sk-hero"><Skeleton width="100%" height="100%" radius="md" /></div></div>
    <ol className="mt-line" aria-hidden="true">
      <RowSkeleton width={10} photo={false} tag />
      <RowSkeleton width={13} />
      <RowSkeleton width={8} />
    </ol>
  </div>;
}

/** The builder body: the section tab row (tabs, day jump, options), then the centered timeline. */
export function MBuilderSkeleton({ compactJourney }: { compactJourney?: boolean } = {}) {
  return <section className="jb lb mb mb-loading" aria-hidden="true" data-journey={compactJourney || undefined}
    data-journey-layout={compactJourney ? "compact" : undefined}>
    <div className="jb-head">
      <div className="jb-navrow lb-navrow">
        <div className="lb-tabs"><div className="jb-tabs-wrap mb-sk-tabs">{[4.5, 2.5, 4.5, 4.5, 3.5, 3, 2.5, 3, 7.5].map(bar)}</div></div>
        <div className="jb-options mb-sk-options">
          {!compactJourney && <span className="mb-jump">{line("3.5rem")}</span>}
          {!compactJourney && <Skeleton width="5.75rem" height="var(--pt-size-control-sm)" radius="pill" />}
          <span className="mb-sk-wide">{line("5.5rem")}</span>
        </div>
      </div>
    </div>
    <div className="jb-body">
      <div className="jb-main">{compactJourney ? <div className="journey-planner">
        <Panel title="Day-by-day itinerary" padding="none" className="journey-day-list" actions={line("5rem")}>
          <ol className="journey-day-list__rows">{Array.from({ length: 5 }, (_, index) =>
            <li key={index} className="journey-day-list__item journey-day-list__skeleton">
              <div className="journey-day-row__toggle">
                <span className="journey-day-row__number"><Skeleton width="100%" height="100%" /></span>
                <span className="journey-day-row__media"><Skeleton width="100%" height="100%" /></span>
                <span className="journey-day-row__identity">
                  <Skeleton width="min(5rem, 100%)" height="var(--pt-space-3)" />
                  {line("min(15rem, 95%)")}
                </span>
              </div>
            </li>)}</ol>
        </Panel>
      </div> : <div className="mt-trip" data-tab="itinerary"><DaySkeleton first /><DaySkeleton /></div>}</div>
    </div>
  </section>;
}

function useCompact() {
  const [compact, setCompact] = useState(() => window.matchMedia?.("(max-width: 600px)").matches ?? false);
  useEffect(() => {
    const query = window.matchMedia?.("(max-width: 600px)");
    if (!query) return;
    const sync = () => setCompact(query.matches);
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return compact;
}

/** The whole page while M loads: the L record header and tabs (as `V4RecordPage` draws them for L), then the body. */
export function MWorkspaceLoading({ compactJourney }: { compactJourney?: boolean } = {}) {
  const compact = useCompact();
  const status = <Skeleton width="3.75rem" height="var(--pt-size-control-xs)" radius="pill" />;
  const header = <RecordHeader className="v4j-record-heading v4l-record-heading" title={" "}
    tags={<span className="mb-sk-titleline">{line("min(22rem, 60vw)")}{!compact && status}</span>}
    actions={compact ? undefined : <div className="v4l-head-actions">
      {line("9.5rem")}
      <Skeleton className="mb-sk-view" width="8.25rem" height="var(--pt-size-control-sm)" radius="md" />
      <Skeleton width="6.25rem" height="var(--pt-size-control-sm)" radius="md" />
      <Skeleton width="var(--pt-size-control-sm)" height="var(--pt-size-control-sm)" radius="md" />
    </div>}
    meta={compact || compactJourney ? [<span key="loading-meta" className="mb-sk-titleline">
      <Skeleton width="3.75rem" height="var(--pt-space-5)" radius="pill" />
      <Skeleton width="8rem" height="var(--pt-space-5)" radius="md" />
    </span>] : undefined} />;
  const recordTabs = <span className="mb-sk-rtabs">{[5, 4.5, 4.5, 4].map(bar)}</span>;
  const tabs = compact
    ? <div className="v4j-tabs-row">{recordTabs}<div className="v4j-record-slot mb-sk-slot">
      {line("min(11rem, 40%)")}
      <Skeleton width="var(--pt-size-control-sm)" height="var(--pt-size-control-sm)" radius="md" />
      <Skeleton width="6.25rem" height="var(--pt-size-control-sm)" radius="md" />
    </div></div>
    : <div className="v4j-tabs-row v4l-tabs-row">{recordTabs}<div className="v4l-route-slot">{line("min(11rem, 30%)")}</div></div>;
  return <JWorkspaceLoading>
    <div className="v4-proposal" data-round="4" role="status" aria-busy="true" aria-label="Opening proposal">
      <div data-variant="B" data-builder="true" data-l-header="true" aria-hidden="true">
        <RecordPageTemplate header={header} tabs={compactJourney ? undefined : tabs} contentLabel="Itinerary">
          <MBuilderSkeleton compactJourney={compactJourney} />
        </RecordPageTemplate>
      </div>
    </div>
  </JWorkspaceLoading>;
}
