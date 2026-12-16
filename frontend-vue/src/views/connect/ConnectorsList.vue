<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { kafkaConnectApiClient } from '@/api/client';
import type { FullConnectorInfo } from '@/generated-sources';
import { formatNumber } from '@/lib/format';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));
const connectName = computed(() => String(route.params.connectName || ''));

// The cluster-level /kafka-connect/connectors route has no :connectName —
// list every connector across all connect clusters there.
const connectorsQuery = useQuery({
  queryKey: ['connectors', clusterName.value, connectName.value || 'all'],
  queryFn: async (): Promise<FullConnectorInfo[]> => {
    if (connectName.value) {
      const list = await kafkaConnectApiClient.getConnectors({
        clusterName: clusterName.value,
        connectName: connectName.value,
      });
      return (list as unknown as string[]).map(
        (name) => ({ name }) as unknown as FullConnectorInfo
      );
    }
    return kafkaConnectApiClient.getAllConnectors({
      clusterName: clusterName.value,
    });
  },
  refetchInterval: 5000,
});

const connectors = computed(
  () =>
    (connectorsQuery.data.value as unknown as Record<string, unknown>[]) || []
);

const tasksQuery = useQuery({
  queryKey: ['connector-tasks-count', clusterName, connectName],
  queryFn: () =>
    kafkaConnectApiClient.getConnectorTasks({
      clusterName: clusterName.value,
      connectName: connectName.value,
      connectorName: selectedConnector.value || '',
    }),
  enabled: false,
});

const selectedConnector = ref('');
</script>

<template>
  <div class="page-container">
    <h2 class="page-title">Connectors{{ connectName ? ` on ${connectName}` : '' }}</h2>
    <el-table :data="connectors" v-loading="connectorsQuery.isLoading.value">
      <el-table-column prop="name" :label="$t('connect.connector')" min-width="220" />
      <el-table-column prop="connectorClass" :label="$t('connect.class')" min-width="240" />
      <el-table-column prop="type" :label="$t('common.type')" width="130" />
      <el-table-column :label="$t('nav.topics')" min-width="180">
        <template #default="{ row }">{{ (row.topics || []).join(', ') }}</template>
      </el-table-column>
      <el-table-column :label="$t('connect.status')" width="140">
        <template #default="{ row }">
          <el-tag size="small" :type="row.status?.state === 'RUNNING' ? 'success' : 'danger'">
            {{ row.status?.state ?? 'n/a' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column :label="$t('connect.tasksCount')" width="130">
        <template #default="{ row }">{{ formatNumber(row.tasksCount ?? 0) }}</template>
      </el-table-column>
    </el-table>
  </div>
</template>