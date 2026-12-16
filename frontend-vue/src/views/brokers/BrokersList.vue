<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { brokersApiClient } from '@/api/client';
import { formatBytes } from '@/lib/format';

const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));

const brokersQuery = useQuery({
  queryKey: ['brokers', clusterName],
  queryFn: () => brokersApiClient.getBrokers({ clusterName: clusterName.value }),
  refetchInterval: 5000,
});

const brokers = computed(() => brokersQuery.data.value || []);
</script>

<template>
  <div class="page-container">
    <div class="brokers-header">
      <h2 class="page-title">{{ $t('nav.brokers') }}</h2>
      <el-button @click="router.push(`/clusters/${clusterName}/brokers`)">
        Refresh
      </el-button>
    </div>

    <el-table
      :data="brokers"
      v-loading="brokersQuery.isLoading.value"
      @row-click="(row: { id: number }) => router.push(`/clusters/${clusterName}/brokers/${row.id}`)"
    >
      <el-table-column prop="id" :label="$t('brokers.brokerId')" width="110" />
      <el-table-column :label="$t('common.host')" min-width="220">
        <template #default="{ row }">{{ row.host }}:{{ row.port }}</template>
      </el-table-column>
      <el-table-column :label="$t('brokers.partitionsLeaderAllIsr')" min-width="220">
        <template #default="{ row }">
          {{ row.partitionsLeader }} / {{ row.partitions }} / {{ row.inSyncPartitions }}
        </template>
      </el-table-column>
      <el-table-column :label="$t('brokers.partitionsSkew')" width="140">
        <template #default="{ row }">{{ row.partitionsSkew ?? 'n/a' }}</template>
      </el-table-column>
      <el-table-column :label="$t('brokers.leadersSkew')" width="130">
        <template #default="{ row }">{{ row.leadersSkew ?? 'n/a' }}</template>
      </el-table-column>
      <el-table-column :label="$t('brokers.productionRate')" width="140">
        <template #default="{ row }">{{ formatBytes(row.bytesInPerSec) }}</template>
      </el-table-column>
      <el-table-column :label="$t('brokers.consumptionRate')" width="150">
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
</style>