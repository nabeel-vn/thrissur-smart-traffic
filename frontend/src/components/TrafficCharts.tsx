import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PlanSimulationResult } from "../types/traffic";

interface Props {
  baseline: PlanSimulationResult;
  adaptive: PlanSimulationResult;
}

export function TrafficCharts({ baseline, adaptive }: Props) {
  const kpiData = [
    {
      metric: "Avg Delay (s/PCU)",
      Baseline: baseline.avg_delay_sec_per_pcu,
      Adaptive: adaptive.avg_delay_sec_per_pcu,
    },
    {
      metric: "Avg End Queue (m)",
      Baseline: baseline.avg_end_queue_m,
      Adaptive: adaptive.avg_end_queue_m,
    },
    {
      metric: "Peak Queue (m)",
      Baseline: baseline.peak_queue_m,
      Adaptive: adaptive.peak_queue_m,
    },
    {
      metric: "Throughput (PCU)",
      Baseline: baseline.throughput_pcu,
      Adaptive: adaptive.throughput_pcu,
    },
  ];

  const phaseGreenData = adaptive.phases.map((advPhase) => {
    const basePhase = baseline.phases.find((p) => p.phase_id === advPhase.phase_id);
    return {
      phase: advPhase.phase_id,
      BaselineGreen: basePhase ? basePhase.recommended_green_sec : 0,
      AdaptiveGreen: advPhase.recommended_green_sec,
    };
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-100">
            Before / After Simulation KPIs
          </h2>
          <p className="text-xs text-slate-400">
            Fixed {baseline.simulated_horizon_sec}s horizon • Baseline cycle {baseline.cycle_sec}s vs.
            Adaptive cycle {adaptive.cycle_sec}s
          </p>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={kpiData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="metric" tick={{ fill: "#94a3b8", fontSize: 11 }} />
              <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  color: "#f8fafc",
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Baseline" fill="#64748b" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Adaptive" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-100">
            Phase Green Allocation (Seconds)
          </h2>
          <p className="text-xs text-slate-400">
            Clamped to configured min/max green and pedestrian clearance constraints
          </p>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={phaseGreenData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="phase" tick={{ fill: "#94a3b8", fontSize: 12 }} />
              <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  color: "#f8fafc",
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="BaselineGreen" name="Baseline Green (s)" fill="#64748b" radius={[4, 4, 0, 0]} />
              <Bar dataKey="AdaptiveGreen" name="Adaptive Green (s)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
