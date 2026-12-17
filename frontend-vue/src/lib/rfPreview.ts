export interface RfPreviewRow {
  partition: number;
  current: number[];
  next: number[];
}

interface PartitionReplicaInfo {
  partition: number;
  replicas?: { broker?: number }[];
}

// client-side simulation of the backend greedy reassignment:
// for every partition fill up to the target RF picking brokers with the
// fewest total replicas that do not hold this partition yet
export function simulateRfReassignment(
  partitions: PartitionReplicaInfo[],
  brokersCount: number,
  targetRf: number
): RfPreviewRow[] {
  const rows: RfPreviewRow[] = [];
  const usage = new Map<number, number>();
  const sorted = partitions.slice().sort((a, b) => a.partition - b.partition);
  const known = new Set<number>();
  for (let id = 1; id <= brokersCount; id++) known.add(id);
  sorted.forEach((p) =>
    (p.replicas ?? []).forEach((r) => {
      if (r.broker !== undefined) {
        known.add(r.broker);
        usage.set(r.broker, (usage.get(r.broker) ?? 0) + 1);
      }
    })
  );
  for (const p of sorted) {
    const current = (p.replicas ?? [])
      .map((r) => r.broker)
      .filter((b): b is number => b !== undefined);
    const next = [...current];
    for (const broker of [...known].sort(
      (a, b) => (usage.get(a) ?? 0) - (usage.get(b) ?? 0) || a - b
    )) {
      if (next.length >= targetRf) break;
      if (!next.includes(broker)) {
        next.push(broker);
        usage.set(broker, (usage.get(broker) ?? 0) + 1);
      }
    }
    rows.push({ partition: p.partition, current, next });
  }
  return rows;
}
