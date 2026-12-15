<script setup lang="ts">
import { computed, ref } from 'vue';
import { ElMessageBox } from 'element-plus';
import { useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { ServerStatus, ResourceType } from '@/generated-sources';
import { clustersApiClient, authApiClient, appConfigApiClient } from '@/api/client';
import { formatBytes } from '@/lib/format';

const router = useRouter();
const showOfflineOnly = ref(false);

const clustersQuery = useQuery({
  queryKey: ['clusters'],
  queryFn: () => clustersApiClient.getClusters(),
  refetchInterval: 5000,
});

const appInfoQuery = useQuery({
  queryKey: ['app', 'info'],
  queryFn: async () => {
    // the typed client returns the parsed /api/info body directly
    const response = (await appConfigApiClient.getApplicationInfo()) as unknown as {
      enabledFeatures?: string[];
    };
    return { redirect: false, response };
  },
  retry: false,
});

const userInfoQuery = useQuery({
  queryKey: ['userInfo'],
  queryFn: () => authApiClient.getUserAuthInfo(),
});

const hasDynamicConfig = computed(() => {
  const info = appInfoQuery.data.value as unknown as
    | { response?: { enabledFeatures?: string[] }; enabledFeatures?: string[] }
    | undefined;
  const features = info?.response?.enabledFeatures ?? info?.enabledFeatures;
  return Boolean(features?.includes('DYNAMIC_CONFIG'));
});

const hasPermissions = computed(() => {
  const data = userInfoQuery.data.value;
  if (!data?.rbacEnabled) return true;
  return Boolean(
    data.userInfo?.permissions?.some(
      (permission) => permission.resource === ResourceType.APPLICATIONCONFIG
    )
  );
});

const clusters = computed(() => clustersQuery.data.value || []);

const filteredClusters = computed(() =>
  showOfflineOnly.value
    ? clusters.value.filter((c) => c.status === ServerStatus.OFFLINE)
    : clusters.value
);

const onlineCount = computed(
  () =>
    clusters.value.length -
    clusters.value.filter((c) => c.status === ServerStatus.OFFLINE).length
);
const offlineCount = computed(
  () => clusters.value.filter((c) => c.status === ServerStatus.OFFLINE).length
);


const deleteClusterConfirm = ref(false);

async function deleteCluster(name: string) {
  try {
    await ElMessageBox.confirm(
      `Are you sure you want to delete cluster ${name}?`,
      'Delete cluster',
      { type: 'warning' }
    );
  } catch {
    return;
  }
  try {
    const cfg = (await appConfigApiClient.getCurrentConfig()) as unknown as Record<string, any>;
    const clusters = ((cfg?.properties as any)?.kafka?.clusters || []).filter(
      (c: Record<string, unknown>) => c.name !== name
    );
    await appConfigApiClient.restartWithConfig({
      restartRequest: { config: { ...cfg, properties: { ...cfg.properties, kafka: { clusters } } } },
    });
    clustersQuery.refetch();
  } catch (e) {
    console.error('Failed to delete cluster', e);
  }
}

function openCluster(name: string) {
  router.push(`/clusters/${encodeURIComponent(name)}/brokers`);
}
</script>

<template>
  <div class="page-container">
    <h2 class="page-title">Dashboard</h2>

    <div class="dashboard-metrics">
      <div class="dashboard-metric">
        <span class="ui-dot ui-dot--online"></span>
        <span class="dashboard-metric__label">Online</span>
        <span class="dashboard-metric__value">{{ onlineCount }}</span>
      </div>
      <div class="dashboard-metric">
        <span class="ui-dot"></span>
        <span class="dashboard-metric__label">Offline</span>
        <span class="dashboard-metric__value">{{ offlineCount }}</span>
      </div>
    </div>

    <div class="dashboard-toolbar">
      <el-checkbox v-model="showOfflineOnly">Only offline clusters</el-checkbox>
      <el-button
        v-if="hasDynamicConfig"
        type="primary"
        :disabled="!hasPermissions"
        @click="router.push('/clusters/create-new-cluster')"
      >
        Configure new cluster
      </el-button>
    </div>

    <el-table
      :data="filteredClusters"
      highlight-current-row
      empty-text="No clusters found"
      @row-click="(row: { name: string }) => openCluster(row.name)"
    >
      <el-table-column label="Cluster name" min-width="220">
        <template #default="{ row }">
          <span class="cluster-name">{{ row.name }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="version" label="Version" width="120" />
      <el-table-column prop="brokerCount" label="Brokers count" width="130" />
      <el-table-column
        prop="onlinePartitionCount"
        label="Partitions"
        width="110"
      />
      <el-table-column prop="topicCount" label="Topics" width="90" />
      <el-table-column label="Production" width="130">
        <template #default="{ row }">
          {{ formatBytes(row.bytesInPerSec) }}
        </template>
      </el-table-column>
      <el-table-column label="Consumption" width="130">
        <template #default="{ row }">
          {{ formatBytes(row.bytesOutPerSec) }}
        </template>
      </el-table-column>
      <el-table-column v-if="hasDynamicConfig" label="Actions" width="220">
        <template #default="{ row }">
          <el-button
            size="small"
            :disabled="!hasPermissions"
            @click.stop="router.push(`/clusters/${encodeURIComponent(row.name)}/config`)"
          >
            Configure
          </el-button>
          <el-button
            size="small"
            type="danger"
            :disabled="!hasPermissions"
            @click.stop="deleteCluster(row.name)"
          >
            Delete
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<style scoped>
.page-title {
  margin: 0;
}
.dashboard-metrics {
  display: flex;
  gap: 12px;
}
.dashboard-metric {
  background: var(--el-bg-color);
  border: 1px solid var(--ui-hairline);
  border-radius: 12px;
  padding: 10px 16px;
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.dashboard-metric .ui-dot {
  align-self: center;
}
.dashboard-metric__value {
  font-family: var(--ui-mono);
  font-variant-numeric: tabular-nums;
  font-size: 18px;
  font-weight: 500;
  line-height: 24px;
}
.dashboard-metric__label {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.dashboard-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.cluster-name {
  color: var(--el-color-primary);
  cursor: pointer;
}
</style>