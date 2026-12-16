<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessageBox } from 'element-plus';
import { useI18n } from 'vue-i18n';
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

const searchInput = ref('');
const filteredPartitions = computed(() => {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) return partitions.value;
  return partitions.value.filter((p) => p.topic?.toLowerCase().includes(q));
});

const { t } = useI18n();

async function removeGroup() {
  await ElMessageBox.confirm(
    t('consumers.deleteConfirm', { name: groupId.value }),
    t('consumers.deleteGroup'),
    { type: 'warning', confirmButtonText: t('common.ok'), cancelButtonText: t('common.cancel') }
  );
  await deleteGroup.mutateAsync(groupId.value);
  router.push(`/clusters/${clusterName.value}/consumer-groups`);
}

async function removeTopicOffsets(topicName: string) {
  await ElMessageBox.confirm(
    t('consumers.deleteOffsetsConfirm', { name: topicName }),
    t('consumers.deleteOffsets'),
    { type: 'warning', confirmButtonText: t('common.ok'), cancelButtonText: t('common.cancel') }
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
        <el-button type="primary" @click="goToReset">{{ $t('consumers.resetOffsets') }}</el-button>
        <el-button type="danger" @click="removeGroup">{{ $t('consumers.deleteGroup') }}</el-button>
      </div>
    </div>

    <el-descriptions :column="4" border size="small" class="cgd-summary">
      <el-descriptions-item :label="$t('consumers.members')">
        {{ group?.members ?? 0 }}
      </el-descriptions-item>
      <el-descriptions-item :label="$t('consumers.assignedTopics')">
        {{ topics.length }}
      </el-descriptions-item>
      <el-descriptions-item :label="$t('consumers.assignedPartitions')">
        {{ partitions.length }}
      </el-descriptions-item>
      <el-descriptions-item :label="$t('consumers.totalLag')">
        {{ formatNumber(group?.consumerLag) }}
      </el-descriptions-item>
      <el-descriptions-item :label="$t('consumers.coordinator')">
        Broker {{ group?.coordinator?.id ?? 'n/a' }}
      </el-descriptions-item>
      <el-descriptions-item :label="$t('consumers.assigner')">
        {{ group?.partitionAssignor ?? 'n/a' }}
      </el-descriptions-item>
    </el-descriptions>

    <el-input
      v-model="searchInput"
      :placeholder="$t('consumers.searchByTopicName')"
      clearable
      class="cgd-search"
    />

    <el-table :data="filteredPartitions" v-loading="groupQuery.isLoading.value">
      <el-table-column prop="topic" :label="$t('consumers.topic')" min-width="180" />
      <el-table-column :label="$t('consumers.partition')" width="110">
        <template #default="{ row }">{{ row.partition }}</template>
      </el-table-column>
      <el-table-column :label="$t('consumers.currentOffset')" min-width="140">
        <template #default="{ row }">{{ formatNumber(row.currentOffset) }}</template>
      </el-table-column>
      <el-table-column :label="$t('consumers.endOffset')" min-width="140">
        <template #default="{ row }">{{ formatNumber(row.endOffset) }}</template>
      </el-table-column>
      <el-table-column :label="$t('consumers.lag')" min-width="120">
        <template #default="{ row }">{{ formatNumber(row.consumerLag) }}</template>
      </el-table-column>
      <el-table-column prop="consumerId" :label="$t('consumers.consumerId')" min-width="160" />
      <el-table-column prop="host" :label="$t('common.host')" min-width="140" />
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
.cgd-search {
  max-width: 320px;
}
</style>