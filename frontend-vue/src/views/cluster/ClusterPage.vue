<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { clustersApiClient } from '@/api/client';
import { useI18n } from 'vue-i18n';

const route = useRoute();
const { t } = useI18n();
const clusterName = computed(() => String(route.params.clusterName));

const clustersQuery = useQuery({
  queryKey: ['clusters'],
  queryFn: () => clustersApiClient.getClusters(),
});

const cluster = computed(() =>
  clustersQuery.data.value?.find((c) => c.name === clusterName.value)
);

const stats = computed(() => [
  { label: t('common.version'), value: cluster.value?.version || 'n/a' },
  { label: t('cluster.brokers'), value: cluster.value?.brokerCount ?? 'n/a' },
  { label: t('cluster.partitions'), value: cluster.value?.onlinePartitionCount ?? 'n/a' },
  { label: t('cluster.topics'), value: cluster.value?.topicCount ?? 'n/a' },
  { label: t('cluster.production'), value: cluster.value?.bytesInPerSec ?? 'n/a' },
  { label: t('cluster.consumption'), value: cluster.value?.bytesOutPerSec ?? 'n/a' },
]);
</script>

<template>
  <div class="page-container">
    <el-breadcrumb class="cluster-breadcrumb">
      <el-breadcrumb-item :to="{ path: '/' }">{{ $t('nav.clusters') }}</el-breadcrumb-item>
      <el-breadcrumb-item>{{ clusterName }}</el-breadcrumb-item>
    </el-breadcrumb>

    <div v-if="cluster" class="ui-stat-strip cluster-summary">
      <div v-for="stat in stats" :key="stat.label" class="ui-stat-strip__item">
        <span class="ui-stat-strip__label">{{ stat.label }}</span>
        <span class="ui-stat-strip__value">{{ stat.value }}</span>
      </div>
    </div>

    <router-view />
  </div>
</template>

<style scoped>
.cluster-breadcrumb {
  margin-bottom: -4px;
}
</style>
