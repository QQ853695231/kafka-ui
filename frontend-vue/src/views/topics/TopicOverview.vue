<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useQueryClient } from '@tanstack/vue-query';
import { ElMessageBox } from 'element-plus';
import { useTopicDetails, topicKeys } from '@/composables/topics';
import { messagesApiClient } from '@/api/client';
import { formatBytes, formatNumber } from '@/lib/format';

const { t } = useI18n();
const route = useRoute();
const queryClient = useQueryClient();
const clusterName = computed(() => String(route.params.clusterName));
const topicName = computed(() => String(route.params.topicName));

const topicQuery = useTopicDetails(clusterName, topicName);
const topic = computed(() => topicQuery.data.value);

const partitions = computed(() => topic.value?.partitions || []);

const messageCountByPartition = computed(() => {
  const map = new Map<number, number>();
  for (const p of partitions.value) {
    map.set(
      p.partition,
      p.offsetMax !== undefined && p.offsetMin !== undefined
        ? p.offsetMax - p.offsetMin
        : 0
    );
  }
  return map;
});

const totalMessageCount = computed(() =>
  partitions.value.reduce((memo, p) => {
    const c = messageCountByPartition.value.get(p.partition) ?? 0;
    return memo + c;
  }, 0)
);

const clearingPartition = computed(() => topic.value?.internal || topic.value?.cleanUpPolicy !== 'DELETE');

async function clearPartitionMessages(partition: number) {
  try {
    await ElMessageBox.confirm(
      t('topics.overview.clearPartitionConfirm', { partition }),
      t('topics.messages.clearMessages'),
      { type: 'warning' }
    );
  } catch {
    return;
  }
  await messagesApiClient.deleteTopicMessages({
    clusterName: clusterName.value,
    topicName: topicName.value,
    partitions: [partition],
  });
  queryClient.invalidateQueries({ queryKey: topicKeys.details(clusterName.value, topicName.value) });
}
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
      <div class="metric">
        <span class="metric__label">{{ $t('topics.overview.messageCount') }}</span>
        <span class="metric__value">{{ formatNumber(totalMessageCount) }}</span>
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
      <el-table-column :label="$t('topics.overview.messageCount')" min-width="140">
        <template #default="{ row }">{{ formatNumber(messageCountByPartition.get(row.partition) ?? 0) }}</template>
      </el-table-column>
      <el-table-column :label="$t('common.actions')" width="130">
        <template #default="{ row }">
          <el-tooltip
            v-if="clearingPartition"
            :content="$t('topics.overview.clearDisabled')"
            placement="top"
          >
            <span><el-button size="small" text disabled>{{ $t('topics.messages.clearMessages') }}</el-button></span>
          </el-tooltip>
          <el-button
            v-else
            size="small"
            text
            type="danger"
            @click.stop="clearPartitionMessages(row.partition)"
          >
            {{ $t('topics.messages.clearMessages') }}
          </el-button>
        </template>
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