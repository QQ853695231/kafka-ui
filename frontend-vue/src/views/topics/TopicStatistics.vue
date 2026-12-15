<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useQuery } from '@tanstack/vue-query';
import { topicsApiClient } from '@/api/client';
import { formatBytes, formatNumber } from '@/lib/format';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));
const topicName = computed(() => String(route.params.topicName));

const analysisQuery = useQuery({
  queryKey: ['topic-analysis', clusterName, topicName],
  queryFn: () =>
    topicsApiClient.getTopicAnalysis({
      clusterName: clusterName.value,
      topicName: topicName.value,
    }),
  refetchInterval: (query) => {
    const data = query.state.data as
      | { progress?: { completenessPercent?: number } }
      | { result?: unknown }
      | undefined;
    if (!data) return 5000;
    if ('progress' in data && data.progress) return 5000;
    return false;
  },
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const analysis = computed(() => analysisQuery.data.value as any);
const progress = computed(() => analysis.value?.progress);
const result = computed(() => analysis.value?.result);
const isRunning = computed(() => Boolean(progress.value));
const completeness = computed(() => progress.value?.completenessPercent ?? 0);

const starting = ref(false);

async function startAnalysis() {
  starting.value = true;
  try {
    await topicsApiClient.analyzeTopic({
      clusterName: clusterName.value,
      topicName: topicName.value,
    });
    analysisQuery.refetch();
    ElMessage.success('Topic analysis started');
  } catch (e) {
    ElMessage.error(
      `Failed to start analysis: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    starting.value = false;
  }
}

async function cancelAnalysis() {
  try {
    await topicsApiClient.cancelTopicAnalysis({
      clusterName: clusterName.value,
      topicName: topicName.value,
    });
    ElMessage.info('Topic analysis cancelled');
    analysisQuery.refetch();
  } catch (e) {
    ElMessage.error(
      `Failed to cancel analysis: ${e instanceof Error ? e.message : String(e)}`
    );
  }
}

interface PartitionStatsRow {
  partition?: number;
  offsets?: { total?: number; min?: number; max?: number };
  sizeBytes?: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: unknown;
}

const partitionRows = computed<PartitionStatsRow[]>(() => {
  const stats = result.value?.partitionStats;
  if (!stats) return [];
  if (Array.isArray(stats)) return stats as PartitionStatsRow[];
  return Object.entries(stats as Record<string, unknown>).map(
    ([partition, value]) => ({
      partition: Number(partition),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...(value as Record<string, unknown>),
    })
  );
});

const totalStats = computed(() => {
  const stats = result.value?.totalStats;
  if (!stats) return undefined;
  if (Array.isArray(stats)) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return stats.reduce((acc: any, item: any) => (acc || item), undefined);
  }
  return stats as Record<string, unknown>;
});
</script>

<template>
  <div class="page-container">
    <div class="statistics-toolbar">
      <el-button
        type="primary"
        :loading="starting"
        :disabled="isRunning"
        @click="startAnalysis"
      >
        Start analysis
      </el-button>
      <el-button v-if="isRunning" type="warning" @click="cancelAnalysis">
        Cancel
      </el-button>
    </div>

    <div v-if="isRunning" class="statistics-progress">
      <el-progress :percentage="completeness" />
      <span class="statistics-progress__text">
        Scanned {{ formatNumber(progress?.msgsScanned ?? 0) }} messages /
        {{ formatBytes(progress?.bytesScanned) }}
      </span>
    </div>

    <el-alert
      v-if="result?.error"
      type="error"
      :closable="false"
      :title="`Analysis error: ${result.error}`"
    />

    <template v-if="result">
      <h3 class="section-title">Overall</h3>
      <el-descriptions v-if="totalStats" :column="3" border size="small">
        <el-descriptions-item label="Total messages">
          {{ formatNumber(totalStats?.totalMsgsScanned) }}
        </el-descriptions-item>
        <el-descriptions-item label="Total size">
          {{ formatBytes(totalStats?.totalSizeScanned) }}
        </el-descriptions-item>
        <el-descriptions-item label="Approx. distinct keys">
          {{ formatNumber(totalStats?.approxUniqueKeys) }}
        </el-descriptions-item>
      </el-descriptions>

      <h3 class="section-title">Partitions</h3>
      <el-table :data="partitionRows">
        <el-table-column label="Partition" width="120">
          <template #default="{ row }">{{ row.partition ?? row.partitionId }}</template>
        </el-table-column>
        <el-table-column label="Messages">
          <template #default="{ row }">
            {{ formatNumber(row.offsets?.total ?? row.totalMsgsScanned ?? 0) }}
          </template>
        </el-table-column>
        <el-table-column label="Size">
          <template #default="{ row }">
            {{ formatBytes(row.sizeBytes ?? row.totalSizeScanned) }}
          </template>
        </el-table-column>
        <el-table-column label="Min offset">
          <template #default="{ row }">{{ formatNumber(row.offsets?.min ?? 0) }}</template>
        </el-table-column>
        <el-table-column label="Max offset">
          <template #default="{ row }">{{ formatNumber(row.offsets?.max ?? 0) }}</template>
        </el-table-column>
      </el-table>
    </template>
  </div>
</template>

<style scoped>
.statistics-toolbar {
  display: flex;
  gap: 8px;
}
.statistics-progress {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 8px 0;
}
.statistics-progress__text {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>