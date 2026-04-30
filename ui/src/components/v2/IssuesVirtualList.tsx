import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { IssueRowV2 } from "./IssueRowV2";

interface IssueLike {
  id: string;
  identifier?: string | null;
  title: string;
  status: string;
  priority?: string | null;
  assigneeName?: string | null;
  updatedAt: string;
  hasLiveRun?: boolean;
}

interface Props {
  issues: IssueLike[];
  hrefFor: (i: IssueLike) => string;
  rowHeight?: number;
}

export function IssuesVirtualList({ issues, hrefFor, rowHeight = 36 }: Props) {
  const parentRef = useRef<HTMLDivElement>(null);

  const virtual = useVirtualizer({
    count: issues.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => rowHeight,
    overscan: 8,
  });

  return (
    <div ref={parentRef} className="h-[calc(100vh-200px)] overflow-auto">
      <div style={{ height: virtual.getTotalSize(), position: "relative" }}>
        {virtual.getVirtualItems().map((vi) => {
          const issue = issues[vi.index];
          return (
            <div
              key={issue.id}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                transform: `translateY(${vi.start}px)`,
              }}
            >
              <IssueRowV2 {...issue} href={hrefFor(issue)} />
            </div>
          );
        })}
      </div>
      {issues.length > 0 && (
        <div className="px-3 py-2 text-[11px] text-muted-foreground/45">
          {issues.length} issue{issues.length === 1 ? "" : "s"}
        </div>
      )}
    </div>
  );
}
