<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { brokersApiClient } from '@/api/client';
import { formatBytes, formatNumber } from '@/lib/format';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));
const brokerId = computed(() => Number(route.params.brokerId));

const metricsQuery = useQuery({
  queryKey: ['broker-metrics', clusterName, brokerId],
  queryFn: () =>
    brokersApiClient.getBrokersMetrics({
      clusterName: clusterName.value,
      id: brokerId.value,
    }),
  refetchInterval: 5000,
});

const metrics = computed<Record<string, string>>(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = metricsQuery.data.value as any;
  return data?.metrics || {};
});

const rows = computed(() =>
  Object.entries(metrics.value).map(([name, value]) => ({ name, value }))
);

void formatBytes;
void formatNumber;
</script>

<template>
  <div class="page-container">
    <el-descriptions v-if="metricsQuery.data.value" :column="3" border size="small">
      <el-descriptions-item :label="$t('topics.overview.segmentSize')">
        {{ formatBytes((metricsQuery.data.value as unknown as { segmentSize?: number }).segmentSize) }}
      </el-descriptions-item>
      <el-descriptions-item :label="$t('topics.overview.segmentCount')">
        {{ formatNumber((metricsQuery.data.value as unknown as { segmentCount?: number }).segmentCount) }}
      </el-descriptions-item>
    </el-descriptions>

    <el-table :data="rows" v-loading="metricsQuery.isLoading.value">
      <el-table-column prop="name" :label="$t('brokers.metric')" min-width="320" />
      <el-table-column prop="value" :label="$t('common.value')" min-width="160" />
    </el-table>
  </div>
</template>