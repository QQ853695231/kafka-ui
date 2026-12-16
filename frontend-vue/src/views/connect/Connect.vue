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
    <h3 class="section-title">Kafka Connect clusters</h3>
    <el-table :data="connectsQuery.data.value || []" v-loading="connectsQuery.isLoading.value">
      <el-table-column prop="name" label="Name" min-width="160" />
      <el-table-column prop="address" label="Address" min-width="220" />
      <el-table-column prop="connectorsCount" label="Connectors" width="130" />
      <el-table-column prop="failedConnectorsCount" label="Failed connectors" width="170" />
      <el-table-column prop="tasksCount" label="Tasks" width="110" />
      <el-table-column prop="failedTasksCount" label="Failed tasks" width="140" />
    </el-table>

    <h3 class="section-title connectors-title">All connectors</h3>
    <el-table :data="connectors" v-loading="connectorsQuery.isLoading.value">
      <el-table-column prop="connect" label="Connect" min-width="150" />
      <el-table-column prop="name" label="Connector" min-width="200" />
      <el-table-column prop="connectorClass" label="Class" min-width="220" />
      <el-table-column prop="type" label="Type" width="120" />
      <el-table-column label="Status" width="130">
        <template #default="{ row }">{{ row.status?.state ?? 'n/a' }}</template>
      </el-table-column>
      <el-table-column label="Topics" min-width="180">
        <template #default="{ row }">{{ (row.topics || []).join(', ') }}</template>
      </el-table-column>
      <el-table-column label="Actions" width="170">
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