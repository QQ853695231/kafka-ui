<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useI18n } from 'vue-i18n';
import type { TopicConfig } from '@/generated-sources';
import { useTopicConfigs, useUpdateTopic } from '@/composables/topics';
import { formatBytes } from '@/lib/format';

const route = useRoute();
const { t } = useI18n();
const clusterName = computed(() => String(route.params.clusterName));
const topicName = computed(() => String(route.params.topicName));

const configsQuery = useTopicConfigs(clusterName, topicName);
const configs = computed(
  () => (configsQuery.data.value as unknown as TopicConfig[] | undefined) || []
);

const editValues = ref<Record<string, string>>({});
const saving = ref(false);

const updateTopic = useUpdateTopic(clusterName, topicName);

const dirtyConfigs = computed(() => {
  const result: Record<string, string> = {};
  Object.entries(editValues.value).forEach(([name, value]) => {
    const original = configs.value.find((c) => c.name === name)?.value;
    if (value !== original) {
      result[name] = value;
    }
  });
  return result;
});

async function save() {
  if (Object.keys(dirtyConfigs.value).length === 0) return;
  saving.value = true;
  try {
    await updateTopic.mutateAsync({ configs: dirtyConfigs.value });
    editValues.value = {};
    ElMessage.success(t('topics.settings.configUpdated'));
    configsQuery.refetch();
  } catch (e) {
    ElMessage.error(
      `Failed to update configs: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    saving.value = false;
  }
}

function isDirty(name: string): boolean {
  return name in dirtyConfigs.value;
}

function configUnit(name: string): 'ms' | 'bytes' | undefined {
  if (name.endsWith('.ms') || name.endsWith('.timeout.ms')) return 'ms';
  if (name.endsWith('.bytes') || name.endsWith('.size.max') || name.endsWith('.max.bytes')) return 'bytes';
  return undefined;
}

function formatUnitValue(value: string | null | undefined, unit: 'ms' | 'bytes' | undefined): string {
  if (!value || !unit) return '';
  const num = Number.parseInt(value, 10);
  if (Number.isNaN(num)) return '';
  if (unit === 'ms') {
    if (num < 0) return '';
    if (num === 0) return '0 ms';
    if (num < 1000) return `${num} ms`;
    const seconds = num / 1000;
    if (seconds < 60) return `${seconds} s`;
    const minutes = seconds / 60;
    if (minutes < 60) return `${minutes.toFixed(1)} min`;
    return `${(minutes / 60).toFixed(1)} h`;
  }
  if (num <= 0) return '';
  return formatBytes(num, 2);
}
</script>

<template>
  <div class="page-container">
    <el-table :data="configs" v-loading="configsQuery.isLoading.value">
      <el-table-column prop="name" :label="$t('topics.settings.configName')" min-width="220" />
      <el-table-column :label="$t('common.value')" min-width="200">
        <template #default="{ row }">
          <el-input
            v-if="editValues[row.name] !== undefined"
            v-model="editValues[row.name]"
            size="small"
          />
          <span v-else-if="row.isSensitive" class="sensitive-value">**********</span>
          <span v-else>
            {{ row.value ?? '—' }}
            <span v-if="formatUnitValue(row.value, configUnit(row.name))" class="unit-hint">
              ({{ formatUnitValue(row.value, configUnit(row.name)) }})
            </span>
          </span>
        </template>
      </el-table-column>
      <el-table-column prop="source" :label="$t('brokers.source')" width="160" />
      <el-table-column prop="defaultValue" :label="$t('topics.settings.defaultValue')" min-width="160" />
      <el-table-column :label="$t('common.actions')" width="180">
        <template #default="{ row }">
          <el-button
            v-if="editValues[row.name] === undefined"
            size="small"
            :disabled="row.isReadOnly || row.isSensitive"
            @click="editValues[row.name] = row.value ?? ''"
          >
            Edit
          </el-button>
          <template v-else>
            <el-button size="small" text @click="delete editValues[row.name]">
              Cancel
            </el-button>
            <el-tag v-if="isDirty(row.name)" size="small" type="warning">
              changed
            </el-tag>
          </template>
        </template>
      </el-table-column>
    </el-table>

    <div v-if="Object.keys(editValues).length" class="settings-actions">
      <el-button type="primary" :loading="saving" @click="save">
        Update {{ Object.keys(dirtyConfigs).length }} config(s)
      </el-button>
    </div>
  </div>
</template>

<style scoped>
.settings-actions {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}
.sensitive-value {
  font-family: var(--ui-mono);
  color: var(--el-text-color-secondary);
}
.unit-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>