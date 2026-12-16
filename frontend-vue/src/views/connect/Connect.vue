<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { kafkaConnectApiClient } from '@/api/client';

const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));

const connectsQuery = useQuery({
  queryKey: ['connects', clusterName],
  queryFn: () =>
    kafkaConnectApiClient.getConnects({ clusterName: clusterName.value }),
  refetchInterval: 5000,
});

const connectorsQuery = useQuery({
  queryKey: ['connectors-all', clusterName],
  queryFn: () =>
    kafkaConnectApiClient.getAllConnectors({
      clusterName: clusterName.value,
    }),
  refetchInterval: 5000,
});

const connectors = computed(
  () =>
    (connectorsQuery.data.value as unknown as Record<string, unknown>[]) || []
);
</script>

<template>
  <div class="page-container">
    <h3 class="section-title">{{ $t('nav.kafkaConnect') }}</h3>
    <el-table :data="connectsQuery.data.value || []" v-loading="connectsQuery.isLoading.value">
      <el-table-column prop="name" :label="$t('common.name')" min-width="160" />
      <el-table-column prop="address" :label="$t('connect.address')" min-width="220" />
      <el-table-column prop="connectorsCount" :label="$t('connect.connectors')" width="130" />
      <el-table-column prop="failedConnectorsCount" :label="$t('connect.failedConnectors')" width="170" />
      <el-table-column prop="tasksCount" :label="$t('connect.tasks')" width="110" />
      <el-table-column prop="failedTasksCount" :label="$t('connect.failedTasks')" width="140" />
    </el-table>

    <h3 class="section-title connectors-title">{{ $t('connect.allConnectors') }}</h3>
    <el-table :data="connectors" v-loading="connectorsQuery.isLoading.value">
      <el-table-column prop="connect" :label="$t('connect.connectClusters')" min-width="150" />
      <el-table-column prop="name" :label="$t('connect.connector')" min-width="200" />
      <el-table-column prop="connectorClass" :label="$t('connect.class')" min-width="220" />
      <el-table-column prop="type" :label="$t('common.type')" width="120" />
      <el-table-column :label="$t('connect.status')" width="130">
        <template #default="{ row }">{{ row.status?.state ?? 'n/a' }}</template>
      </el-table-column>
      <el-table-column :label="$t('nav.topics')" min-width="180">
        <template #default="{ row }">{{ (row.topics || []).join(', ') }}</template>
      </el-table-column>
      <el-table-column :label="$t('common.actions')" width="170">
        <template #default="{ row }">
          <el-button
            text
            type="primary"
            @click="router.push(`/clusters/${clusterName}/kafka-connect/connectors/create-new?connect=${encodeURIComponent(row.name)}`)"
          >
            Create connector
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<style scoped>
.connectors-title {
  margin-top: 20px;
}
</style>