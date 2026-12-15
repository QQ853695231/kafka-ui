<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessageBox } from 'element-plus';
import {
  useConsumerGroupDetails,
  useDeleteConsumerGroup,
  useDeleteConsumerGroupOffsets,
} from '@/composables/consumerGroups';
import { formatNumber } from '@/lib/format';

const route = useRoute();
const router = useRouter();

const clusterName = computed(() => String(route.params.clusterName));
const groupId = computed(() => String(route.params.consumerGroupId));

const groupQuery = useConsumerGroupDetails(clusterName, groupId);
const group = computed(() => groupQuery.data.value);

const deleteGroup = useDeleteConsumerGroup(clusterName);
const deleteOffsets = useDeleteConsumerGroupOffsets(clusterName, groupId);

const partitions = computed(() => group.value?.partitions || []);
const topics = computed(() => {
  const seen = new Map<string, number>();
  partitions.value.forEach((p) => {
    if (p.topic) seen.set(p.topic, (seen.get(p.topic) || 0) + 1);
  });
  return [...seen.entries()].map(([topicName, count]) => ({ topicName, count }));
});

async function removeGroup() {
  await ElMessageBox.confirm(
    `Are you sure you want to delete consumer group ${groupId.value}?`,
    'Delete group',
    { type: 'warning' }
  );
  await deleteGroup.mutateAsync(groupId.value);
  router.push(`/clusters/${clusterName.value}/consumer-groups`);
}

async function removeTopicOffsets(topicName: string) {
  await ElMessageBox.confirm(
    `Delete group offsets for topic ${topicName}?`,
    'Delete offsets',
    { type: 'warning' }
  );
  await deleteOffsets.mutateAsync(topicName);
}

function goToReset() {
  router.push(
    `/clusters/${clusterName.value}/consumer-groups/${encodeURIComponent(
      groupId.value
    )}/reset-offsets`
  );
}
</script>

<template>
  <div class="page-container">
    <div class="cgd-header">
      <h2 class="page-title">
        Group: {{ groupId }}
        <el-tag
          size="small"
          :type="group?.state === 'STABLE' ? 'success' : 'info'"
          class="cgd-state"
        >
          {{ group?.state ?? 'n/a' }}
        </el-tag>
      </h2>
      <div class="cgd-actions">
        <el-button type="primary" @click="goToReset">Reset offsets</el-button>
        <el-button type="danger" @click="removeGroup">Delete group</el-button>
      </div>
    </div>

    <el-descriptions :column="4" border size="small" class="cgd-summary">
      <el-descriptions-item label="Members">
        {{ group?.members ?? 0 }}
      </el-descriptions-item>
      <el-descriptions-item label="Total lag">
        {{ formatNumber(group?.consumerLag) }}
      </el-descriptions-item>
      <el-descriptions-item label="Coordinator">
        Broker {{ group?.coordinator?.id ?? 'n/a' }}
      </el-descriptions-item>
      <el-descriptions-item label="Partition assignor">
        {{ group?.partitionAssignor ?? 'n/a' }}
      </el-descriptions-item>
    </el-descriptions>

    <el-table :data="partitions" v-loading="groupQuery.isLoading.value">
      <el-table-column prop="topic" label="Topic" min-width="180" />
      <el-table-column label="Partition" width="110">
        <template #default="{ row }">{{ row.partition }}</template>
      </el-table-column>
      <el-table-column label="Current offset" min-width="140">
        <template #default="{ row }">{{ formatNumber(row.currentOffset) }}</template>
      </el-table-column>
      <el-table-column label="End offset" min-width="140">
        <template #default="{ row }">{{ formatNumber(row.endOffset) }}</template>
      </el-table-column>
      <el-table-column label="Lag" min-width="120">
        <template #default="{ row }">{{ formatNumber(row.consumerLag) }}</template>
      </el-table-column>
      <el-table-column prop="consumerId" label="Consumer ID" min-width="160" />
      <el-table-column prop="host" label="Host" min-width="140" />
      <el-table-column label="" width="140">
        <template #default="{ row }">
          <el-button size="small" text type="danger" @click="removeTopicOffsets(row.topic)">
            Delete offsets
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<style scoped>
.cgd-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.cgd-state {
  margin-left: 8px;
}
.cgd-actions {
  display: flex;
  gap: 8px;
}
.cgd-summary {
  margin-bottom: 12px;
}
</style>