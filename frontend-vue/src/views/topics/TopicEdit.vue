<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import type { TopicConfig } from '@/generated-sources';
import {
  useIncreaseTopicPartitions,
  useTopicConfigs,
  useTopicDetails,
  useUpdateTopic,
} from '@/composables/topics';
import { topicsApiClient, clustersApiClient } from '@/api/client';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';

const route = useRoute();
const { t } = useI18n();
const router = useRouter();

const clusterName = computed(() => String(route.params.clusterName));
const topicName = computed(() => String(route.params.topicName));

const topicQuery = useTopicDetails(clusterName, topicName);
const configsQuery = useTopicConfigs(clusterName, topicName);

const configs = computed(
  () => (configsQuery.data.value as unknown as TopicConfig[] | undefined) || []
);

const form = reactive({
  partitions: 1,
  replicationFactor: 1,
  configs: {} as Record<string, string>,
});

const expandedEdit = ref(false);

const clustersQuery = useQuery({
  queryKey: ['clusters'],
  queryFn: () => clustersApiClient.getClusters(),
});
const brokersCount = computed(
  () =>
    clustersQuery.data.value?.find((c) => c.name === clusterName.value)
      ?.brokerCount ?? 0
);

function startEdit() {
  expandedEdit.value = true;
  form.partitions = topicQuery.data.value?.partitionCount ?? 1;
  form.replicationFactor = topicQuery.data.value?.replicationFactor ?? 1;
  const initial: Record<string, string> = {};
  configs.value.forEach((c) => {
    initial[c.name] = c.value ?? '';
  });
  form.configs = initial;
}

const editedConfigs = computed(() => {
  const result: Record<string, string> = {};
  Object.entries(form.configs).forEach(([name, value]) => {
    const original = configs.value.find((c) => c.name === name)?.value;
    if (value !== original) {
      result[name] = value;
    }
  });
  return result;
});

const partitionsDelta = computed(
  () => form.partitions - (topicQuery.data.value?.partitionCount ?? 0)
);
const currentRf = computed(() => topicQuery.data.value?.replicationFactor ?? 1);
const rfDelta = computed(() => form.replicationFactor - currentRf.value);

interface RfPreviewRow {
  partition: number;
  current: number[];
  next: number[];
}

// client-side simulation of the backend greedy reassignment:
// for every partition fill up to the target RF picking brokers with the
// fewest total replicas that do not hold this partition yet
const rfPreview = computed<RfPreviewRow[]>(() => {
  if (rfDelta.value <= 0) return [];
  const target = form.replicationFactor;
  const rows: RfPreviewRow[] = [];
  const usage = new Map<number, number>();
  const partitions = (topicQuery.data.value?.partitions ?? [])
    .slice()
    .sort((a, b) => a.partition - b.partition);
  const known = new Set<number>();
  for (let id = 1; id <= brokersCount.value; id++) known.add(id);
  partitions.forEach((p) =>
    (p.replicas ?? []).forEach((r) => {
      if (r.broker !== undefined) {
        known.add(r.broker);
        usage.set(r.broker, (usage.get(r.broker) ?? 0) + 1);
      }
    })
  );
  for (const p of partitions) {
    const current = (p.replicas ?? [])
      .map((r) => r.broker)
      .filter((b): b is number => b !== undefined);
    const next = [...current];
    for (const broker of [...known].sort(
      (a, b) => (usage.get(a) ?? 0) - (usage.get(b) ?? 0) || a - b
    )) {
      if (next.length >= target) break;
      if (!next.includes(broker)) {
        next.push(broker);
        usage.set(broker, (usage.get(broker) ?? 0) + 1);
      }
    }
    rows.push({ partition: p.partition, current, next });
  }
  return rows;
});

const rfApplicable = computed(
  () =>
    rfDelta.value > 0 &&
    form.replicationFactor <= brokersCount.value &&
    rfPreview.value.every((r) => r.next.length === form.replicationFactor)
);

async function applyRf() {
  const from = currentRf.value;
  const to = form.replicationFactor;
  await ElMessageBox.confirm(
    t('topics.edit.rfConfirm1', { name: topicName.value, from, to }),
    t('common.confirm'),
    { type: 'warning', confirmButtonText: t('common.ok'), cancelButtonText: t('common.cancel') }
  );
  await ElMessageBox.prompt(
    t('topics.edit.rfConfirm2Prompt', { name: topicName.value }),
    t('common.confirm'),
    {
      type: 'warning',
      confirmButtonText: t('common.ok'),
      cancelButtonText: t('common.cancel'),
      inputValidator: (value: string) =>
        value === topicName.value || t('topics.edit.rfConfirm2Mismatch'),
    }
  );
  await topicsApiClient.changeReplicationFactor({
    clusterName: clusterName.value,
    topicName: topicName.value,
    replicationFactorChange: { totalReplicationFactor: to },
  });
  ElMessage.success(t('topics.edit.rfChanged'));
  topicQuery.refetch();
}


const updateTopic = useUpdateTopic(clusterName, topicName);
const increasePartitions = useIncreaseTopicPartitions(clusterName, topicName);

async function apply() {
  let currentPartitions = topicQuery.data.value?.partitionCount;
  if (currentPartitions === undefined) {
    // details may still be loading when the user acts fast; fetch directly
    const details = await topicsApiClient.getTopicDetails({
      clusterName: clusterName.value,
      topicName: topicName.value,
    });
    currentPartitions = details.partitionCount;
  }
  if (partitionsDelta.value > 0) {
    await ElMessageBox.confirm(
      t('topics.edit.increaseConfirm', { from: currentPartitions, to: form.partitions }),
      t('common.confirm'),
      { type: 'warning', confirmButtonText: t('common.ok'), cancelButtonText: t('common.cancel') }
    );
    await increasePartitions.mutateAsync(form.partitions);
  }
  if (Object.keys(editedConfigs.value).length > 0) {
    await updateTopic.mutateAsync({ configs: editedConfigs.value });
  }
  ElMessage.success(t('topics.edit.saved'));
  router.push(
    `/clusters/${clusterName.value}/all-topics/${encodeURIComponent(topicName.value)}/settings`
  );
}
</script>

<template>
  <div class="page-container">
    <el-alert type="warning" :closable="false" class="edit-warning">
      {{ $t('topics.edit.warning') }}
    </el-alert>

    <el-button type="primary" class="edit-trigger" @click="startEdit">
      {{ $t('topics.edit.title') }}
    </el-button>

    <template v-if="expandedEdit">
      <el-form label-position="top" class="edit-form">
        <el-form-item :label="$t('topics.edit.partitions')">
          <el-input-number
            v-model="form.partitions"
            :min="topicQuery.data.value?.partitionCount ?? 1"
            :max="500"
          />
          <span v-if="partitionsDelta > 0" class="edit-delta">
            {{ $t('topics.edit.partitionsAdded', { n: partitionsDelta }) }}
          </span>
        </el-form-item>

        <el-form-item :label="$t('topics.edit.replicationFactor')">
          <el-input-number
            v-model="form.replicationFactor"
            :min="currentRf"
            :max="brokersCount || undefined"
          />
          <span v-if="rfDelta > 0" class="edit-delta">
            {{ $t('topics.edit.rfDeltaHint', { from: currentRf, to: form.replicationFactor }) }}
          </span>
          <el-alert
            type="info"
            :closable="false"
            show-icon
            class="rf-increase-only"
          >
            {{ $t('topics.edit.rfIncreaseOnly') }}
          </el-alert>
          <template v-if="rfDelta > 0">
            <el-table :data="rfPreview" max-height="280" class="rf-preview">
              <el-table-column prop="partition" :label="$t('topics.edit.rfPreviewPartition')" width="100" />
              <el-table-column :label="$t('topics.edit.rfPreviewCurrent')" min-width="200">
                <template #default="{ row }">{{ row.current.join(', ') }}</template>
              </el-table-column>
              <el-table-column :label="$t('topics.edit.rfPreviewNew')" min-width="200">
                <template #default="{ row }">{{ row.next.join(', ') }}</template>
              </el-table-column>
            </el-table>
            <el-button
              type="primary"
              class="rf-apply"
              :disabled="!rfApplicable"
              @click="applyRf"
            >
              {{ $t('topics.edit.applyRf') }}
            </el-button>
          </template>
        </el-form-item>

        <el-divider content-position="left">{{ $t('topics.settings.topicConfig') }}</el-divider>
        <el-table :data="configs" max-height="480">
          <el-table-column prop="name" :label="$t('topics.settings.configName')" min-width="200" />
          <el-table-column :label="$t('common.value')" min-width="200">
            <template #default="{ row }">
              <el-input
                v-model="form.configs[row.name]"
                size="small"
                :disabled="row.isReadOnly || row.isSensitive"
              />
            </template>
          </el-table-column>
          <el-table-column prop="defaultValue" :label="$t('topics.settings.defaultValue')" min-width="140" />
          <el-table-column :label="$t('topics.edit.changed')" width="100">
            <template #default="{ row }">
              <el-tag v-if="row.name in editedConfigs" size="small" type="warning">
                changed
              </el-tag>
            </template>
          </el-table-column>
        </el-table>

        <div class="edit-form__actions">
          <el-button @click="expandedEdit = false">{{ $t('common.cancel') }}</el-button>
          <el-button type="primary" @click="apply">{{ $t('topics.edit.applyChanges') }}</el-button>
        </div>
      </el-form>
    </template>
  </div>
</template>

<style scoped>
.edit-warning {
  margin-bottom: 12px;
}
.edit-trigger {
  margin-bottom: 12px;
}
.edit-form {
  max-width: 960px;
}
.edit-delta {
  margin-left: 12px;
  color: var(--el-text-color-secondary);
}
.edit-form__actions {
  margin-top: 16px;
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
</style>

.rf-increase-only {
  margin-top: 8px;
  width: 100%;
}
.rf-preview {
  margin-top: 8px;
  width: 100%;
}
.rf-apply {
  margin-top: 12px;
}
