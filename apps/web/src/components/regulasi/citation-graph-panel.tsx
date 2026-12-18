"use client";

import "@xyflow/react/dist/style.css";

import {
  Background,
  Controls,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import { GitFork, Link2 } from "lucide-react";
import { useMemo } from "react";
import type { OfficialArticleConnection } from "@/lib/official-analysis";

const EDGE_LABEL_PROPS: Pick<
  Edge,
  "labelStyle" | "labelShowBg" | "labelBgStyle" | "labelBgPadding" | "labelBgBorderRadius"
> = {
  labelStyle: {
    stroke: "none",
    strokeWidth: 0,
    fontWeight: 600,
    fontSize: 11,
    fill: "var(--ws-ink)",
  },
  labelShowBg: true,
  labelBgStyle: {
    stroke: "var(--ws-border)",
    strokeWidth: 1,
    fill: "var(--ws-surface)",
    fillOpacity: 0.96,
  },
  labelBgPadding: [6, 3],
  labelBgBorderRadius: 6,
};

export function CitationGraphPanel({
  activeNumber,
  connections,
  onSelectArticle,
}: {
  activeNumber: string;
  connections: OfficialArticleConnection[];
  onSelectArticle: (articleNumber: string) => void;
}) {
  const { nodes, edges } = useMemo(() => {
    const centerNode: Node = {
      id: "active",
      position: { x: 160, y: 120 },
      data: { label: `Pasal ${activeNumber}` },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      draggable: false,
      style: {
        background: "var(--ws-ink)",
        color: "var(--ws-surface)",
        border: "1px solid var(--ws-ink)",
        borderRadius: "10px",
        padding: "8px 14px",
        fontSize: "13px",
        fontWeight: 700,
        width: 112,
        textAlign: "center",
      },
    };

    const explicitList = connections.filter((item) => item.relationType === "explicit");
    const similarList = connections.filter((item) => item.relationType === "similarity");

    const builtNodes: Node[] = [centerNode];
    const builtEdges: Edge[] = [];

    explicitList.forEach((conn, index) => {
      const id = `node-${conn.key}`;
      const y = 30 + index * 64;
      builtNodes.push({
        id,
        position: { x: 330, y },
        data: { label: conn.targetLabel, targetNumber: conn.targetNumber },
        targetPosition: Position.Left,
        sourcePosition: Position.Right,
        draggable: false,
        style: {
          background: "var(--ws-surface)",
          color: "var(--ws-ink)",
          border: conn.targetNumber ? "1.5px solid var(--ws-ink)" : "1px dashed var(--cnl-faint)",
          borderRadius: "9px",
          padding: "7px 12px",
          fontSize: "12px",
          fontWeight: 600,
          width: 112,
          textAlign: "center",
          cursor: conn.targetNumber ? "pointer" : "default",
        },
      });
      builtEdges.push({
        id: `edge-${conn.key}`,
        source: "active",
        target: id,
        label: "Rujukan",
        ...EDGE_LABEL_PROPS,
        markerEnd: { type: MarkerType.ArrowClosed, color: "#141414" },
        style: { stroke: "var(--ws-ink)", strokeWidth: 1.7 },
      });
    });

    similarList.forEach((conn, index) => {
      const id = `node-${conn.key}`;
      const y = 30 + index * 64;
      builtNodes.push({
        id,
        position: { x: 0, y },
        data: { label: conn.targetLabel, targetNumber: conn.targetNumber },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        draggable: false,
        style: {
          background: "var(--ws-bg)",
          color: "var(--ws-ink)",
          border: "1px solid var(--cnl-faint)",
          borderRadius: "9px",
          padding: "7px 12px",
          fontSize: "12px",
          fontWeight: 600,
          width: 112,
          textAlign: "center",
          cursor: conn.targetNumber ? "pointer" : "default",
        },
      });
      builtEdges.push({
        id: `edge-${conn.key}`,
        source: id,
        target: "active",
        label: conn.score ? `${Math.round(conn.score * 100)}%` : "Serupa",
        ...EDGE_LABEL_PROPS,
        style: { stroke: "var(--ws-ink-muted)", strokeWidth: 1.5, strokeDasharray: "6 4" },
      });
    });

    return { nodes: builtNodes, edges: builtEdges };
  }, [activeNumber, connections]);

  const explicitEdges = connections.filter((c) => c.relationType === "explicit");
  const similarityEdges = connections.filter((c) => c.relationType === "similarity");

  return (
    <section aria-label="Peta rujukan dan kemiripan pasal" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--ws-ink-muted)]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ws-ink)]">
          <GitFork className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Peta keterkaitan</span>
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-[2px] w-4 bg-[var(--ws-ink)]" />
            <span>Rujukan</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-0 w-4 border-t-2 border-dashed border-[var(--ws-ink-muted)]" />
            <span>Topik serupa</span>
          </span>
        </div>
      </div>

      {connections.length === 0 ? (
        <div className="rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-4 text-[13px] leading-[1.5] text-[var(--ws-ink-muted)]">
          Belum ditemukan rujukan pasal eksplisit maupun kemiripan topik yang kuat untuk Pasal {activeNumber}.
        </div>
      ) : (
        <>
          <div
            aria-label={`Graf rujukan untuk Pasal ${activeNumber}`}
            className="h-[260px] w-full overflow-hidden rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] [&_svg_text]:[stroke:none] [&_svg_text]:[stroke-width:0] [&_.react-flow__background]:[stroke:none] [&_.react-flow__background]:[stroke-width:0] [&_.react-flow__controls-button_svg]:[stroke:none] [&_.react-flow__controls-button_svg]:[stroke-width:0]"
          >
            <ReactFlow
              nodes={nodes}
              edges={edges}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              nodesConnectable={false}
              elementsSelectable={false}
              proOptions={{ hideAttribution: true }}
              onNodeClick={(_event, node) => {
                const target = (node.data as { targetNumber?: string | null }).targetNumber;
                if (target) onSelectArticle(target);
              }}
            >
              <Background gap={16} size={1} color="var(--ws-border)" />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>

          <div className="space-y-3">
            {explicitEdges.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-[12px] font-semibold text-[var(--ws-ink-muted)]">
                  Rujukan eksplisit ({explicitEdges.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {explicitEdges.map((edge) =>
                    edge.targetNumber ? (
                      <button
                        key={edge.key}
                        type="button"
                        onClick={() => onSelectArticle(edge.targetNumber!)}
                        className="ws-interactive inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] border border-[var(--ws-ink)] bg-[var(--ws-surface)] px-3 text-[12px] font-semibold text-[var(--ws-ink)] hover:bg-[var(--ws-surface-muted)]"
                      >
                        <Link2 className="h-3 w-3" aria-hidden="true" />
                        <span>{edge.targetLabel}</span>
                      </button>
                    ) : (
                      <span
                        key={edge.key}
                        className="inline-flex min-h-[34px] items-center rounded-[10px] border border-dashed border-[var(--ws-border)] bg-[var(--ws-bg)] px-3 text-[12px] font-medium text-[var(--ws-ink-muted)]"
                      >
                        {edge.targetLabel}
                      </span>
                    ),
                  )}
                </div>
              </div>
            ) : null}

            {similarityEdges.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-[12px] font-semibold text-[var(--ws-ink-muted)]">
                  Kemiripan topik ({similarityEdges.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {similarityEdges.map((edge) => (
                    <button
                      key={edge.key}
                      type="button"
                      disabled={!edge.targetNumber}
                      onClick={() => edge.targetNumber && onSelectArticle(edge.targetNumber)}
                      className="ws-interactive inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 text-[12px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                    >
                      <span>{edge.targetLabel}</span>
                      {typeof edge.score === "number" ? (
                        <span className="ws-tabular text-[var(--ws-ink-muted)]">
                          {Math.round(edge.score * 100)}%
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
