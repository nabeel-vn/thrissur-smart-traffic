export type DataSource = "historical" | "live_video";

export type JunctionId = "ASW-01" | "PAT-02" | "JCT-03";

export interface JunctionMeta {
  junction_id: JunctionId;
  display_name: string;
  status: string;
  advisory_only: boolean;
  config_path: string;
}

export interface PhaseTiming {
  phase_id: string;
  description: string;
  served_approaches: string[];
  allowed_movements: string[];
  demand_pcu?: number;
  recommended_green_sec: number;
  amber_sec: number;
  all_red_sec: number;
  stage_total_sec: number;
  reason: string;
}

export interface PlanSimulationResult {
  mode: string;
  cycle_sec: number;
  simulated_horizon_sec: number;
  total_arrivals_pcu: number;
  throughput_pcu: number;
  avg_delay_sec_per_pcu: number;
  avg_end_queue_m: number;
  peak_queue_m: number;
  end_queue_m_by_approach: Record<string, number>;
  phases: PhaseTiming[];
}

export interface ComparisonDelta {
  delay_change_sec: number;
  delay_change_pct: number;
  avg_end_queue_change_m: number;
  throughput_change_pcu: number;
}

export interface SimulationComparisonResponse {
  junction_id: JunctionId;
  display_name: string;
  advisory_only: boolean;
  data_source: DataSource;
  estimated_hourly_pcu_by_approach: Record<string, number>;
  baseline: PlanSimulationResult;
  adaptive: PlanSimulationResult;
  comparison: ComparisonDelta;
}
