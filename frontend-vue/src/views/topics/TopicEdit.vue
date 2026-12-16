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
import { topicsApiClient } from '@/api/client';
import { useI18n } from 'vue-i18n';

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
  configs: {} as Record<string, string>,
});

const expandedEdit = ref(false);

function startEdit() {
  expandedEdit.value = true;
  form.partitions = topicQuery.data.value?.partitionCount ?? 1;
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
      `Increase partitions from ${currentPartitions} to ${form.partitions}?`,
      'Confirmation',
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