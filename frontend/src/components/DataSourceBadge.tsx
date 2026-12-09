import type { DataSource } from "../types/traffic";

interface DataSourceBadgeProps {
  source: DataSource;
}

export function DataSourceBadge({ source }: DataSourceBadgeProps) {
  const isLiveVideo = source === "live_video";

  return (
    <span
      data-testid="data-source-badge"
      className={
        isLiveVideo
          ? "rounded border border-cyan-500/50 bg-cyan-500/15 px-2 py-0.5 text-xs font-semibold text-cyan-300"
          : "rounded border border-slate-600/60 bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-300"
      }
    >
      {isLiveVideo ? "DATA SOURCE: LIVE_VIDEO" : "DATA SOURCE: HISTORICAL"}
    </span>
  );
}
