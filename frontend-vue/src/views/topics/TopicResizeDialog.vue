<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useI18n } from 'vue-i18n';
import { ClusterFeaturesEnum } from '@/generated-sources';
import { clustersApiClient, topicsApiClient } from '@/api/client';
import { useIncreaseTopicPartitions } from '@/composables/topics';
import { simulateRfReassignment } from '@/lib/rfPreview';

const props = defineProps<{
  clusterName: string;
  topicName: string;
  section: 'partitions' | 'rf';
}>();

const emit = defineEmits<{ (e: 'applied'): void }>();

const { t } = useI18n();

const topicQuery = useQuery({
  queryKey: ['topic-resize-details', props.clusterName, props.topicName],
  queryFn: () =>
    topicsApiClient.getTopicDetails({
      clusterName: props.clusterName,
      topicName: props.topicName,
    }),
});
const topic = computed(() => topicQuery.data.value);

const clustersQuery = useQuery({
  queryKey: ['clusters'],
  queryFn: () => clustersApiClient.getClusters(),
});
const brokersCount = computed(
  () => clustersQuery.data.value?.find((c) => c.name === props.clusterName)?.brokerCount ?? 0
);

const newPartitions = ref(0);
const newRf = ref(1);

watch(topic, (value) => {
  if (!value) return;
  newPartitions.value = value.partitionCount ?? 1;
  newRf.value = value.replicationFactor ?? 1;
});

const partitionsDelta = computed(
  () => newPartitions.value - (topic.value?.partitionCount ?? 0)
);
const currentRf = computed(() => topic.value?.replicationFactor ?? 1);
const rfDelta = computed(() => newRf.value - currentRf.value);

const rfPreview = computed(() =>
  simulateRfReassignment(topic.value?.partitions ?? [], brokersCount.value, newRf.value)
);

const rfApplicable = computed(
  () =>
    rfDelta.value > 0 &&
    newRf.value <= brokersCount.value &&
    rfPreview.value.every((r) => r.next.length === newRf.value)
);

const increasePartitions = useIncreaseTopicPartitions(
  computed(() => props.clusterName),
  computed(() => props.topicName)
);

const increasing = ref(false);
const applyingRf = ref(false);

async function applyPartitions() {
  const from = topic.value?.partitionCount ?? 0;
  const to = newPartitions.value;
  if (partitionsDelta.value <= 0) return;
  await ElMessageBox.confirm(
    t('topics.edit.increaseConfirm', { from, to }),
    t('common.confirm'),
    { type: 'warning', confirmButtonText: t('common.ok'), cancelButtonText: t('common.cancel') }
  );
  increasing.value = true;
  try {
    await increasePartitions.mutateAsync(to);
    ElMessage.success(t('topics.edit.saved'));
    topicQuery.refetch();
    emit('applied');
  } finally {
    increasing.value = false;
  }
}

async function applyRf() {
  const from = currentRf.value;
  const to = newRf.value;
  await ElMessageBox.confirm(
    t('topics.edit.rfConfirm1', { name: props.topicName, from, to }),
    t('common.confirm'),
    { type: 'warning', confirmButtonText: t('common.ok'), cancelButtonText: t('common.cancel') }
  );
  await ElMessageBox.prompt(
    t('topics.edit.rfConfirm2Prompt', { name: props.topicName }),
    t('common.confirm'),
    {
      type: 'warning',
      confirmButtonText: t('common.ok'),
      cancelButtonText: t('common.cancel'),
      inputValidator: (value: string) =>
        value === props.topicName || t('topics.edit.rfConfirm2Mismatch'),
    }
  );
  applyingRf.value = true;
  try {
    await topicsApiClient.changeReplicationFactor({
      clusterName: props.clusterName,
      topicName: props.topicName,
      replicationFactorChange: { totalReplicationFactor: to },
    });
    ElMessage.success(t('topics.edit.rfChanged'));
    topicQuery.refetch();
    emit('applied');
  } finally {
    applyingRf.value = false;
  }
}
</script>

<template>
  <div class="resize-dialog">
    <template v-if="section === 'partitions'">
      <el-form label-position="top">
        <el-form-item :label="$t('topics.edit.partitions')">
          <el-input-number v-model="newPartitions" :min="topic?.partitionCount ?? 1" :max="500" />
          <span v-if="partitionsDelta > 0" class="resize-delta">
            {{ $t('topics.edit.partitionsAdded', { n: partitionsDelta }) }}
          </span>
        </el-form-item>
      </el-form>
      <div class="resize-dialog__actions">
        <el-button
          type="primary"
          :loading="increasing"
          :disabled="partitionsDelta <= 0"
          @click="applyPartitions"
        >
          {{ $t('topics.resize.applyPartitions') }}
        </el-button>
      </div>
    </template>

    <template v-else>
      <el-form label-position="top">
        <el-form-item :label="$t('topics.edit.replicationFactor')">
          <el-input-number v-model="newRf" :min="currentRf" :max="brokersCount || undefined" />
          <span v-if="rfDelta > 0" class="resize-delta">
            {{ $t('topics.edit.rfDeltaHint', { from: currentRf, to: newRf }) }}
          </span>
          <el-alert type="info" :closable="false" show-icon class="resize-note">
            {{ $t('topics.edit.rfIncreaseOnly') }}
          </el-alert>
        </el-form-item>
      </el-form>
      <template v-if="rfDelta > 0">
        <el-table :data="rfPreview" max-height="240" class="rf-preview">
          <el-table-column prop="partition" :label="$t('topics.edit.rfPreviewPartition')" width="90" />
          <el-table-column :label="$t('topics.edit.rfPreviewCurrent')" min-width="170">
            <template #default="{ row }">{{ row.current.join(', ') }}</template>
          </el-table-column>
          <el-table-column :label="$t('topics.edit.rfPreviewNew')" min-width="170">
            <template #default="{ row }">{{ row.next.join(', ') }}</template>
          </el-table-column>
        </el-table>
        <div class="resize-dialog__actions">
          <el-button type="primary" :loading="applyingRf" :disabled="!rfApplicable" @click="applyRf">
            {{ $t('topics.edit.applyRf') }}
          </el-button>
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped>
.resize-dialog {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.resize-delta {
  margin-left: 12px;
  color: var(--el-text-color-secondary);
}
.resize-note {
  margin-top: 8px;
  width: 100%;
}
.resize-dialog__actions {
  display: flex;
  justify-content: flex-end;
}
</style>
