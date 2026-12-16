<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { brokersApiClient, clustersApiClient } from '@/api/client';
import { CircleCheckFilled } from '@element-plus/icons-vue';
import { formatBytes } from '@/lib/format';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));

const brokersQuery = useQuery({
  queryKey: ['brokers', clusterName],
  queryFn: () => brokersApiClient.getBrokers({ clusterName: clusterName.value }),
  refetchInterval: 5000,
});

const statsQuery = useQuery({
  queryKey: ['cluster-stats', clusterName],
  queryFn: () => clustersApiClient.getClusterStats({ clusterName: clusterName.value }),
});

const clustersQuery = useQuery({
  queryKey: ['clusters'],
  queryFn: () => clustersApiClient.getClusters(),
});

const brokers = computed(() => brokersQuery.data.value || []);
const stats = computed(() => statsQuery.data.value);
const cluster = computed(() =>
  clustersQuery.data.value?.find((c) => c.name === clusterName.value)
);

const activeControllers = computed(() => stats.value?.activeControllers);
const offlinePartitionCount = computed(() => stats.value?.offlinePartitionCount ?? 0);
const onlinePartitionCount = computed(() => stats.value?.onlinePartitionCount ?? 0);
const underReplicatedPartitionCount = computed(
  () => stats.value?.underReplicatedPartitionCount ?? 0
);
const inSyncReplicasCount = computed(() => stats.value?.inSyncReplicasCount ?? 0);
const outOfSyncReplicasCount = computed(() => stats.value?.outOfSyncReplicasCount ?? 0);
const totalReplicas = computed(() => inSyncReplicasCount.value + outOfSyncReplicasCount.value);
const areAllInSync = computed(
  () => totalReplicas.value > 0 && totalReplicas.value === inSyncReplicasCount.value
);
const partitionIsOffline = computed(() => offlinePartitionCount.value > 0);

const controllerType = computed(() => {
  switch (cluster.value?.controller) {
    case 'KRAFT':
      return 'KRaft';
    case 'ZOOKEEPER':
      return 'ZooKeeper';
    default:
      return t('brokers.unknown');
  }
});

function skewValue(skew: number | undefined | null): string {
  return skew ? `${skew.toFixed(2)}%` : '-';
}

function skewClass(skew: number | undefined | null): string {
  if (skew === undefined || skew === null) return '';
  if (skew >= 20) return 'cell-attention';
  if (skew >= 10) return 'cell-warn';
  return '';
}

function diskUsageCell(row: { id: number }): string {
  const usage = diskUsageByBroker.value.get(row.id);
  if (!usage || usage.segmentSize === undefined || usage.segmentSize === null) return 'n/a';
  return `${formatBytes(usage.segmentSize, 2)}, ${usage.segmentCount ?? 0} ${t('brokers.segments')}`;
}

const diskUsageByBroker = computed(() => {
  const map = new Map<number, { segmentSize?: number; segmentCount?: number }>();
  for (const d of stats.value?.diskUsage || []) map.set(d.brokerId, d);
  return map;
});

async function downloadCsv() {
  const header = [
    t('brokers.brokerId'),
    t('brokers.diskUsage'),
    t('brokers.inSyncReplicas'),
    t('brokers.replicas'),
    t('brokers.partitionsSkew'),
    t('brokers.leaders'),
    t('brokers.leadersSkew'),
    t('brokers.port'),
    t('brokers.host'),
  ];
  const rows: string[][] = [
    header,
    ...brokers.value.map((row) =>
      [
        `${row.id}${row.id === activeControllers.value ? ' (Active)' : ''}`,
        diskUsageCell(row),
        row.inSyncPartitions ?? '',
        row.partitions ?? '',
        skewValue(row.partitionsSkew),
        row.partitionsLeader ?? '',
        skewValue(row.leadersSkew),
        row.port ?? '',
        row.host ?? '',
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`)
    ),
  ];
  const csv = rows.map((l) => l.join(',')).join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `brokers-${clusterName.value}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
</script>

<template>
  <div class="page-container">
    <div class="brokers-header">
      <h2 class="page-title">{{ $t('nav.brokers') }}</h2>
      <div class="brokers-header__actions">
        <el-button @click="downloadCsv">{{ $t('brokers.exportCsv') }}</el-button>
        <el-button @click="router.push(`/clusters/${clusterName}/brokers`)">
          Refresh
        </el-button>
      </div>
    </div>

    <div class="stats-section">
      <span class="stats-section__title">{{ $t('brokers.sectionUptime') }}</span>
      <div class="ui-stat-strip">
        <div class="ui-stat-strip__item">
          <span class="ui-stat-strip__label">{{ $t('brokers.brokerCount') }}</span>
          <span class="ui-stat-strip__value">{{ stats?.brokerCount ?? 'n/a' }}</span>
        </div>
        <div class="ui-stat-strip__item">
          <span class="ui-stat-strip__label">{{ $t('brokers.activeController') }}</span>
          <span
            class="ui-stat-strip__value"
            :class="{ 'ui-stat-strip__value--danger': activeControllers === undefined }"
          >
            {{ activeControllers ?? $t('brokers.noActiveController') }}
          </span>
        </div>
        <div class="ui-stat-strip__item">
          <span class="ui-stat-strip__label">{{ $t('common.version') }}</span>
          <span class="ui-stat-strip__value">{{ stats?.version ?? 'n/a' }}</span>
        </div>
      </div>
    </div>

    <div class="stats-section">
      <span class="stats-section__title">{{ $t('brokers.sectionPartitions') }}</span>
      <div class="ui-stat-strip">
        <div class="ui-stat-strip__item">
          <span class="ui-stat-strip__label">{{ $t('brokers.online') }}</span>
          <span class="ui-stat-strip__value" :class="{ 'ui-stat-strip__value--danger': partitionIsOffline }">
            {{ onlinePartitionCount }}
            <span class="ui-stat-strip__light">{{ onlinePartitionCount + offlinePartitionCount }}</span>
          </span>
        </div>
        <div class="ui-stat-strip__item">
          <span class="ui-stat-strip__label">{{ $t('brokers.urp') }}</span>
          <span class="ui-stat-strip__value" :class="{ 'ui-stat-strip__value--danger': underReplicatedPartitionCount > 0 }">
            {{ underReplicatedPartitionCount }}
          </span>
        </div>
        <div class="ui-stat-strip__item">
          <span class="ui-stat-strip__label">{{ $t('brokers.inSyncReplicas') }}</span>
          <span class="ui-stat-strip__value" :class="{ 'ui-stat-strip__value--danger': !areAllInSync }">
            {{ inSyncReplicasCount }}
            <span class="ui-stat-strip__light">{{ totalReplicas }}</span>
          </span>
        </div>
        <div class="ui-stat-strip__item">
          <span class="ui-stat-strip__label">{{ $t('brokers.outOfSyncReplicas') }}</span>
          <span class="ui-stat-strip__value">{{ outOfSyncReplicasCount }}</span>
        </div>
        <div class="ui-stat-strip__item">
          <span class="ui-stat-strip__label">{{ $t('brokers.controllerType') }}</span>
          <span class="ui-stat-strip__value">{{ controllerType }}</span>
        </div>
      </div>
    </div>

    <el-table
      :data="brokers"
      v-loading="brokersQuery.isLoading.value"
      @row-click="(row: { id: number }) => router.push(`/clusters/${clusterName}/brokers/${row.id}`)"
    >
      <el-table-column :label="$t('brokers.brokerId')" width="130">
        <template #default="{ row }">
          <span>{{ row.id }}</span>
          <el-tooltip
            v-if="row.id === activeControllers"
            :content="$t('brokers.activeController')"
            placement="right"
          >
            <el-icon class="broker-active-check"><CircleCheckFilled /></el-icon>
          </el-tooltip>
        </template>
      </el-table-column>
      <el-table-column :label="$t('brokers.diskUsage')" min-width="170">
        <template #default="{ row }">{{ diskUsageCell(row as { id: number }) }}</template>
      </el-table-column>
      <el-table-column :label="$t('brokers.inSyncReplicas')" width="120">
        <template #default="{ row }">
          <span :class="{ 'cell-attention': (row.inSyncPartitions ?? 0) < (row.partitions ?? 0) }">
            {{ row.inSyncPartitions ?? '' }}
          </span>
        </template>
      </el-table-column>
      <el-table-column prop="partitions" :label="$t('brokers.replicas')" width="100" />
      <el-table-column :label="$t('brokers.partitionsSkew')" width="120">
        <template #default="{ row }">
          <span :class="skewClass(row.partitionsSkew)">{{ skewValue(row.partitionsSkew) }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="partitionsLeader" :label="$t('brokers.leaders')" width="100" />
      <el-table-column :label="$t('brokers.leadersSkew')" width="120">
        <template #default="{ row }">
          <span :class="skewClass(row.leadersSkew)">{{ skewValue(row.leadersSkew) }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="port" :label="$t('brokers.port')" width="100" />
      <el-table-column prop="host" :label="$t('brokers.host')" min-width="180" />
      <el-table-column :label="$t('brokers.productionRate')" width="130">
        <template #default="{ row }">{{ formatBytes(row.bytesInPerSec) }}</template>
      </el-table-column>
      <el-table-column :label="$t('brokers.consumptionRate')" width="140">
        <template #default="{ row }">{{ formatBytes(row.bytesOutPerSec) }}</template>
      </el-table-column>
    </el-table>
  </div>
</template>

<style scoped>
.brokers-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.brokers-header__actions {
  display: flex;
  gap: 8px;
}
.stats-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.stats-section__title {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.broker-active-check {
  margin-left: 6px;
  color: var(--el-color-success);
}
.cell-warn {
  color: var(--el-color-warning);
}
.cell-attention {
  color: var(--el-color-danger);
}
</style>
