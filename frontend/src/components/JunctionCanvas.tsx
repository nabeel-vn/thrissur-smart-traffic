import { useEffect, useRef, useState } from "react";
import type { PlanSimulationResult } from "../types/traffic";

interface Props {
  plan: PlanSimulationResult;
  hourlyPcuByApproach: Record<string, number>;
}

type SignalLight = "GREEN" | "AMBER" | "RED";

interface MovingVehicle {
  approach: "North" | "South" | "East" | "West";
  progress: number; // 0 = entry, 1 = stop line
  speed: number;
}

const APPROACHES: Array<"North" | "South" | "East" | "West"> = [
  "North",
  "South",
  "East",
  "West",
];

function getSignalForApproach(
  approach: "North" | "South" | "East" | "West",
  phases: PlanSimulationResult["phases"],
  cycleTimeSec: number
): SignalLight {
  if (!phases.length || cycleTimeSec <= 0) return "RED";

  const t = cycleTimeSec % phases.reduce((acc, p) => acc + p.stage_total_sec, 0);
  let cursor = 0;

  for (const phase of phases) {
    const start = cursor;
    const greenEnd = start + phase.recommended_green_sec;
    const amberEnd = greenEnd + phase.amber_sec;
    const stageEnd = amberEnd + phase.all_red_sec;

    const servesApproach = phase.served_approaches.includes(approach);

    if (t >= start && t < greenEnd && servesApproach) {
      return "GREEN";
    }
    if (t >= greenEnd && t < amberEnd && servesApproach) {
      return "AMBER";
    }
    cursor = stageEnd;
  }

  return "RED";
}

export function JunctionCanvas({ plan, hourlyPcuByApproach }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [simClockSec, setSimClockSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const vehiclesRef = useRef<MovingVehicle[]>([]);

  // Seed initial moving vehicles across approaches
  useEffect(() => {
    const seeded: MovingVehicle[] = [];
    for (const app of APPROACHES) {
      const flow = hourlyPcuByApproach[app] ?? 200;
      const count = Math.min(8, Math.max(2, Math.round(flow / 180)));
      for (let i = 0; i < count; i++) {
        seeded.push({
          approach: app,
          progress: i / count,
          speed: 0.22 + (flow / 3000),
        });
      }
    }
    vehiclesRef.current = seeded;
  }, [hourlyPcuByApproach]);

  // Advance simulation clock at ~30fps
  useEffect(() => {
    if (!isPlaying) return;

    let lastTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      setSimClockSec((prev) => (prev + dtSec * 4) % Math.max(1, plan.cycle_sec));

      const nextVehicles: MovingVehicle[] = [];
      for (const v of vehiclesRef.current) {
        const light = getSignalForApproach(v.approach, plan.phases, simClockSec);
        // Stop before stop-line if RED or AMBER and near intersection
        const shouldStop = light !== "GREEN" && v.progress >= 0.72 && v.progress <= 0.88;
        const nextProgress = shouldStop ? v.progress : v.progress + v.speed * dtSec * 0.65;
        if (nextProgress > 1.05) {
          nextVehicles.push({ ...v, progress: 0 });
        } else {
          nextVehicles.push({ ...v, progress: nextProgress });
        }
      }
      vehiclesRef.current = nextVehicles;

      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [isPlaying, plan.cycle_sec, plan.phases, simClockSec]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const roadHalf = 46;
    const boxHalf = 58;

    ctx.clearRect(0, 0, w, h);

    // Background ground
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, w, h);

    // North-South & East-West road arms
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(cx - roadHalf, 0, roadHalf * 2, h);
    ctx.fillRect(0, cy - roadHalf, w, roadHalf * 2);

    // Center junction box
    ctx.fillStyle = "#273549";
    ctx.fillRect(cx - boxHalf, cy - boxHalf, boxHalf * 2, boxHalf * 2);

    // Center dashed lane dividers
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, cy - boxHalf);
    ctx.moveTo(cx, cy + boxHalf);
    ctx.lineTo(cx, h);
    ctx.moveTo(0, cy);
    ctx.lineTo(cx - boxHalf, cy);
    ctx.moveTo(cx + boxHalf, cy);
    ctx.lineTo(w, cy);
    ctx.stroke();
    ctx.restore();

    // Draw approach signals, labels, and queue bars
    for (const app of APPROACHES) {
      const light = getSignalForApproach(app, plan.phases, simClockSec);
      const queueM = plan.end_queue_m_by_approach[app] ?? 0;
      const queueBarLen = Math.min(110, Math.max(4, queueM * 2.2));
      const flowHr = Math.round(hourlyPcuByApproach[app] ?? 0);

      const lightColor =
        light === "GREEN" ? "#10b981" : light === "AMBER" ? "#f59e0b" : "#ef4444";

      if (app === "North") {
        // Signal head near stop line
        ctx.fillStyle = lightColor;
        ctx.beginPath();
        ctx.arc(cx + roadHalf + 14, cy - boxHalf - 10, 7, 0, Math.PI * 2);
        ctx.fill();

        // Queue bar extending upward from stop line
        ctx.fillStyle = "rgba(251, 191, 36, 0.75)";
        ctx.fillRect(cx - roadHalf - 14, cy - boxHalf - queueBarLen, 8, queueBarLen);

        ctx.fillStyle = "#e2e8f0";
        ctx.font = "12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`North (${flowHr} PCU/h • ${queueM}m)`, cx, 18);
      } else if (app === "South") {
        ctx.fillStyle = lightColor;
        ctx.beginPath();
        ctx.arc(cx - roadHalf - 14, cy + boxHalf + 10, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(251, 191, 36, 0.75)";
        ctx.fillRect(cx + roadHalf + 6, cy + boxHalf, 8, queueBarLen);

        ctx.fillStyle = "#e2e8f0";
        ctx.font = "12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`South (${flowHr} PCU/h • ${queueM}m)`, cx, h - 10);
      } else if (app === "East") {
        ctx.fillStyle = lightColor;
        ctx.beginPath();
        ctx.arc(cx + boxHalf + 10, cy + roadHalf + 14, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(251, 191, 36, 0.75)";
        ctx.fillRect(cx + boxHalf, cy - roadHalf - 14, queueBarLen, 8);

        ctx.fillStyle = "#e2e8f0";
        ctx.font = "12px sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(`East (${flowHr} PCU/h • ${queueM}m)`, w - 12, cy - roadHalf - 22);
      } else if (app === "West") {
        ctx.fillStyle = lightColor;
        ctx.beginPath();
        ctx.arc(cx - boxHalf - 10, cy - roadHalf - 14, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(251, 191, 36, 0.75)";
        ctx.fillRect(cx - boxHalf - queueBarLen, cy + roadHalf + 6, queueBarLen, 8);

        ctx.fillStyle = "#e2e8f0";
        ctx.font = "12px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(`West (${flowHr} PCU/h • ${queueM}m)`, 12, cy + roadHalf + 30);
      }
    }

    // Draw moving vehicles along each approach
    for (const v of vehiclesRef.current) {
      ctx.fillStyle = "#38bdf8";
      if (v.approach === "North") {
        const y = v.progress * (cy - boxHalf);
        ctx.fillRect(cx - 22, y, 10, 16);
      } else if (v.approach === "South") {
        const y = h - v.progress * (h - (cy + boxHalf));
        ctx.fillRect(cx + 12, y - 16, 10, 16);
      } else if (v.approach === "East") {
        const x = w - v.progress * (w - (cx + boxHalf));
        ctx.fillRect(x - 16, cy - 22, 16, 10);
      } else if (v.approach === "West") {
        const x = v.progress * (cx - boxHalf);
        ctx.fillRect(x, cy + 12, 16, 10);
      }
    }
  }, [plan, hourlyPcuByApproach, simClockSec]);

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Top-Down Junction Schematic — ASW-01 ({plan.mode})
          </h2>
          <p className="text-xs text-slate-400">
            Amber bars show end-of-horizon queue length (m); colored circles show live cycle phase state
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-slate-300">
            Cycle t = {Math.floor(simClockSec)}s / {plan.cycle_sec}s
          </span>
          <button
            onClick={() => setIsPlaying((p) => !p)}
            className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
          >
            {isPlaying ? "Pause Flow" : "Resume Flow"}
          </button>
        </div>
      </div>

      <div className="flex justify-center overflow-x-auto">
        <canvas
          ref={canvasRef}
          width={680}
          height={440}
          className="rounded-lg border border-slate-800 max-w-full"
        />
      </div>
    </section>
  );
}
