const API_BASE = "http://127.0.0.1:8000";

export async function checkHealth(): Promise<{ status: string; mode: string }> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error("Backend health check failed");
  return res.json();
}

export async function uploadHistoricalCsv(file: File, junctionId: string) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("junction_id", junctionId);

  const res = await fetch(`${API_BASE}/api/ingestion/historical`, {
    method: "POST",
    body: formData,
  });
  return res.json();
}
