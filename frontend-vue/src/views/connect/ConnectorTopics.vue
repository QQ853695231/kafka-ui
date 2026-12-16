<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { kafkaConnectApiClient } from '@/api/client';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));
const connectName = computed(() => String(route.params.connectName));
const connectorName = computed(() => String(route.params.connectorName));

const connectorQuery = useQuery({
  queryKey: ['connector-topics', clusterName, connectName, connectorName],
  queryFn: () =>
    kafkaConnectApiClient.getConnector({
      clusterName: clusterName.value,
      connectName: connectName.value,
      connectorName: connectorName.value,
    }),
  refetchInterval: 5000,
});

const topics = computed(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const connector = connectorQuery.data.value as any;
  return (connector?.topics || []).map((topic: unknown) => ({
    topic: String(topic),
  }));
});
</script>

<template>
  <div class="page-container">
    <el-table :data="topics" v-loading="connectorQuery.isLoading.value">
      <el-table-column prop="topic" :label="$t('schemas.topic')" min-width="300" />
    </el-table>
  </div>
</template>