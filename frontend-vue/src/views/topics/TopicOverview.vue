<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useTopicDetails } from '@/composables/topics';
import { formatBytes, formatNumber } from '@/lib/format';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));
const topicName = computed(() => String(route.params.topicName));

const topicQuery = useTopicDetails(clusterName, topicName);
const topic = computed(() => topicQuery.data.value);

const partitions = computed(() => topic.value?.partitions || []);
</script>

<template>
  <div class="page-container">
    <div class="metrics-row">
      <div class="metric">
        <span class="metric__label">{{ $t('topics.overview.partitions') }}</span>
        <span class="metric__value">{{ topic?.partitionCount ?? 'n/a' }}</span>
      </div>
      <div class="metric">
        <span class="metric__label">{{ $t('topics.overview.replicationFactor') }}</span>
        <span class="metric__value">{{ topic?.replicationFactor ?? 'n/a' }}</span>
      </div>
      <div class="metric">
        <span class="metric__label">{{ $t('topics.overview.underReplicated') }}</span>
        <span
          class="metric__value"
          :class="{ 'metric__value--danger': topic?.underReplicatedPartitions }"
        >
          {{ topic?.underReplicatedPartitions ?? 'n/a' }}
        </span>
      </div>
      <div class="metric">
        <span class="metric__label">{{ $t('topics.overview.inSyncReplicas') }}</span>
        <span
          class="metric__value"
          :class="{ 'metric__value--danger': (topic?.inSyncReplicas ?? 0) < (topic?.replicas ?? 0) }"
        >
          {{ topic?.inSyncReplicas ?? 'n/a' }}
        </span>
        <span class="metric__light"> {{ $t('topics.overview.of') }} {{ topic?.replicas ?? 'n/a' }}</span>
      </div>
      <div class="metric">
        <span class="metric__label">{{ $t('topics.overview.type') }}</span>
        <span class="metric__value">
          {{ topic?.internal ? $t('topics.overview.internal') : $t('topics.overview.external') }}
        </span>
      </div>
      <div class="metric">
        <span class="metric__label">{{ $t('topics.overview.segmentSize') }}</span>
        <span class="metric__value">{{ formatBytes(topic?.segmentSize) }}</span>
      </div>
      <div class="metric">
        <span class="metric__label">{{ $t('topics.overview.segmentCount') }}</span>
        <span class="metric__value">{{ topic?.segmentCount ?? 'n/a' }}</span>
      </div>
      <div class="metric">
        <span class="metric__label">{{ $t('topics.overview.cleanUpPolicy') }}</span>
        <span class="metric__value">{{ topic?.cleanUpPolicy ?? 'n/a' }}</span>
      </div>
    </div>

    <el-table :data="partitions" v-loading="topicQuery.isLoading.value">
      <el-table-column :label="$t('brokers.partitionId')" width="140">
        <template #default="{ row }">{{ row.partition }}</template>
      </el-table-column>
      <el-table-column :label="$t('brokers.leader')" min-width="220">
        <template #default="{ row }">
          <span v-if="row.leader !== undefined">Broker {{ row.leader }}</span>
          <span v-else class="danger">{{ $t('brokers.noLeader') }}</span>
        </template>
      </el-table-column>
      <el-table-column :label="$t('brokers.replicas')" min-width="320">
        <template #default="{ row }">
          <div class="replica-badges">
            <el-tag
              v-for="(replica, index) in row.replicas"
              :key="index"
              size="small"
              :type="replica.leader ? 'success' : replica.inSync ? 'info' : 'danger'"
              effect="plain"
            >
              {{ replica.broker }}
            </el-tag>
          </div>
        </template>
      </el-table-column>
      <el-table-column :label="$t('brokers.firstOffset')" min-width="140">
        <template #default="{ row }">{{ formatNumber(row.offsetMin) }}</template>
      </el-table-column>
      <el-table-column :label="$t('brokers.nextOffset')" min-width="140">
        <template #default="{ row }">{{ formatNumber(row.offsetMax) }}</template>
      </el-table-column>
    </el-table>
  </div>
</template>

<style scoped>
.metrics-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 1px;
  background: var(--ui-hairline);
  border: 1px solid var(--ui-hairline);
  border-radius: 12px;
  overflow: hidden;
}
.metric {
  background: var(--el-bg-color);
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.metric__label {
  font-size: 12px;
  line-height: 16px;
  color: var(--el-text-color-secondary);
}
.metric__value {
  font-family: var(--ui-mono);
  font-variant-numeric: tabular-nums;
  font-size: 15px;
  line-height: 20px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}
.metric__value--danger {
  color: var(--el-color-danger);
}
.metric__light {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-family: var(--el-font-family);
}
.replica-badges {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.danger {
  color: var(--el-color-danger);
}
</style>