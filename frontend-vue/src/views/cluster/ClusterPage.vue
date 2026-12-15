<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { clustersApiClient } from '@/api/client';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));

const clustersQuery = useQuery({
  queryKey: ['clusters'],
  queryFn: () => clustersApiClient.getClusters(),
});

const cluster = computed(() =>
  clustersQuery.data.value?.find((c) => c.name === clusterName.value)
);
</script>

<template>
  <div class="page-container">
    <el-breadcrumb class="cluster-breadcrumb">
      <el-breadcrumb-item :to="{ path: '/' }">Clusters</el-breadcrumb-item>
      <el-breadcrumb-item>{{ clusterName }}</el-breadcrumb-item>
    </el-breadcrumb>

    <el-descriptions v-if="cluster" :column="6" size="small" class="cluster-summary" border>
      <el-descriptions-item label="Version">{{ cluster.version || 'n/a' }}</el-descriptions-item>
      <el-descriptions-item label="Brokers">{{ cluster.brokerCount ?? 'n/a' }}</el-descriptions-item>
      <el-descriptions-item label="Partitions">{{ cluster.onlinePartitionCount ?? 'n/a' }}</el-descriptions-item>
      <el-descriptions-item label="Topics">{{ cluster.topicCount ?? 'n/a' }}</el-descriptions-item>
      <el-descriptions-item label="Production">
        {{ cluster.bytesInPerSec ?? 'n/a' }}
      </el-descriptions-item>
      <el-descriptions-item label="Consumption">
        {{ cluster.bytesOutPerSec ?? 'n/a' }}
      </el-descriptions-item>
    </el-descriptions>

    <router-view />
  </div>
</template>

<style scoped>
.cluster-breadcrumb {
  margin-bottom: 8px;
}
.cluster-summary {
  margin-bottom: 12px;
}
</style>