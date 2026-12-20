import { Panel, RecordHeader, RecordPageTemplate, Skeleton } from "@paryatech/ui";
import { isVariantQ } from "../variant";
import { JWorkspaceLoading } from "../v4j/j-loading";
import "./n-overview.css";
import "./n-loading.css";

const tabs = ["4rem", "4rem", "4rem", "4rem", "7rem", "4rem", "4rem"];

function LoadingPanel({ rows }: { rows: number }) {
  return <Panel>
    <div className="n-loading__panel">
      <Skeleton width="8rem" height="var(--pt-size-control-xs)" />
      <Skeleton lines={rows} height="var(--pt-size-control-md)" />
    </div>
  </Panel>;
}

function PreviewLoading() {
  return <div className="v4-preview" data-record-preview>
    <div className="v4-preview-toolbar v4-preview-record-toolbar">
      <Skeleton className="v4-preview-device" width="9rem" height="var(--pt-size-control-md)" radius="md" />
      <Skeleton className="v4-preview-compact" width="9rem" height="var(--pt-size-control-sm)" radius="md" />
      <div className="v4-preview-actions">
        {["7rem", "8rem", "4rem"].map((width) => <Skeleton key={width} width={width} height="var(--pt-size-control-sm)" radius="md" />)}
      </div>
    </div>
    <div className="v4-preview-grid">
      <div className="v4-preview-canvas n-loading__preview">
        <Skeleton width="20%" height="var(--pt-size-control-lg)" />
        <Skeleton lines={2} width="70%" height="var(--pt-size-control-md)" />
        <Skeleton lines={2} width="85%" />
        <div className="n-loading__preview-image"><Skeleton height="100%" radius="md" /></div>
      </div>
      <aside className="v4-preview-rail"><LoadingPanel rows={4} /></aside>
    </div>
  </div>;
}

export function NWorkspaceLoading({ section }: { section: "Overview" | "Activity" | "Settings" | "Preview" | "Costing" }) {
  const preview = section === "Preview";
  return <JWorkspaceLoading>
    <div className="v4-proposal" data-round="4" role="status" aria-busy="true" aria-label={`Loading proposal ${section.toLowerCase()}`}>
      <div data-variant="B" data-builder="true" data-m-header="true" inert>
        <RecordPageTemplate contentLabel={section} header={<RecordHeader className="v4m-record-heading" title=" "
          media={{ icon: "route" }} tags={<Skeleton width="min(25rem, 58vw)" height="var(--pt-size-control-sm)" />}
          meta={[<Skeleton key="meta" width="min(16rem, 60vw)" />]} />}>
          <div className="jb lb mb" aria-hidden="true">
            <div className="jb-head">
              <div className="jb-navrow lb-navrow">
                <div className="lb-tabs"><div className="jb-tabs-wrap mb-sk-tabs">
                  {tabs.map((width, index) => <Skeleton key={index} width={width} height="var(--pt-size-control-xs)" />)}
                </div></div>
              </div>
            </div>
            <div className="jb-body">
              <div className={preview || section === "Costing" ? "jb-main" : "jb-main n-overview"} data-record-preview={preview || undefined}>
                {preview ? <PreviewLoading /> : section === "Costing" ? <div className="n-loading__costing">
                  <LoadingPanel rows={9} /><LoadingPanel rows={4} />
                </div> : section === "Overview" ? <div className="n-overview__columns">
                  {isVariantQ() ? <>
                    <div className="n-overview__stack"><LoadingPanel rows={6} /><LoadingPanel rows={5} /></div>
                    <div className="n-overview__stack"><LoadingPanel rows={4} /><LoadingPanel rows={2} /></div>
                  </> : <>
                    <LoadingPanel rows={4} /><LoadingPanel rows={4} />
                    <LoadingPanel rows={5} /><LoadingPanel rows={1} />
                  </>}
                </div> : section === "Settings" ? <div className="n-loading__settings">
                  <LoadingPanel rows={4} /><LoadingPanel rows={3} />
                </div> : <LoadingPanel rows={6} />}
              </div>
            </div>
          </div>
        </RecordPageTemplate>
      </div>
    </div>
  </JWorkspaceLoading>;
}
