<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import {
  PollingMode,
  SerdeUsage,
  TopicMessage,
} from '@/generated-sources';
import { ElMessage } from 'element-plus';
import { messagesApiClient } from '@/api/client';
import { useTopicMessages, type MessagesQueryParams } from '@/composables/topicMessages';
import { formatNumber } from '@/lib/format';
import { useI18n } from 'vue-i18n';

const route = useRoute();
const { t } = useI18n();
const clusterName = computed(() => String(route.params.clusterName));
const topicName = computed(() => String(route.params.topicName));

const serdesQuery = useQuery({
  queryKey: ['serdes', clusterName, topicName],
  queryFn: async () => {
    const key = await messagesApiClient.getSerdes({
      clusterName: clusterName.value,
      topicName: topicName.value,
      use: SerdeUsage.DESERIALIZE,
    });
    return key;
  },
});

interface SerdeOption {
  name: string;
  preferred?: boolean;
}
const keySerdes = computed<SerdeOption[]>(
  () => (serdesQuery.data.value as unknown as { key?: SerdeOption[] })?.key || []
);
const valueSerdes = computed<SerdeOption[]>(
  () => (serdesQuery.data.value as unknown as { value?: SerdeOption[] })?.value || []
);

const MODES = computed(() => [
  { label: t('topics.messages.modes.tailing'), value: PollingMode.TAILING },
  { label: t('topics.messages.modes.earliest'), value: PollingMode.EARLIEST },
  { label: t('topics.messages.modes.latest'), value: PollingMode.LATEST },
  { label: t('topics.messages.modes.fromOffset'), value: PollingMode.FROM_OFFSET },
  { label: t('topics.messages.modes.toOffset'), value: PollingMode.TO_OFFSET },
  { label: t('topics.messages.modes.fromTimestamp'), value: PollingMode.FROM_TIMESTAMP },
  { label: t('topics.messages.modes.toTimestamp'), value: PollingMode.TO_TIMESTAMP },
]);

const mode = ref<PollingMode>((route.query.mode as PollingMode) || PollingMode.TAILING);
const limit = ref(Number(route.query.limit) || 100);
const partitionsInput = ref(String(route.query.partitions || ''));
const stringFilter = ref(String(route.query.stringFilter || ''));
const keySerde = ref('');
const valueSerde = ref('');
const offsetInput = ref(0);
const timestampInput = ref<Date | null>(new Date());
const cursor = ref<string>();

const params = computed<MessagesQueryParams>(() => ({
  mode: mode.value,
  limit: limit.value,
  partitions: partitionsInput.value || undefined,
  stringFilter: stringFilter.value || undefined,
  keySerde: keySerde.value || undefined,
  valueSerde: valueSerde.value || undefined,
  offset: mode.value === PollingMode.FROM_OFFSET || mode.value === PollingMode.TO_OFFSET ? offsetInput.value : undefined,
  timestamp:
    mode.value === PollingMode.FROM_TIMESTAMP || mode.value === PollingMode.TO_TIMESTAMP
      ? (timestampInput.value ? new Date(timestampInput.value).getTime() : Date.now())
      : undefined,
  cursor: cursor.value,
}));

const {
  messages,
  phase,
  consumptionStats,
  isFetching,
  nextCursor,
  connectionError,
  fetchData,
  abortFetchData,
} = useTopicMessages({
  clusterName,
  topicName,
  params,
});

watch(
  [mode, limit, partitionsInput, stringFilter, keySerde, valueSerde, offsetInput, timestampInput],
  () => {
    cursor.value = undefined;
  }
);

function preview(value: string): string {
  if (!value) return value;
  return value.length > 120 ? `${value.slice(0, 120)}…` : value;
}

function formatTimestamp(ts?: number): string {
  if (!ts) return 'n/a';
  return new Date(ts).toLocaleString();
}

function prettyJson(value?: string): string {
  if (!value) return '';
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

const smartFilterCode = ref('');
const smartFilterId = ref('');
const testingFilter = ref(false);

async function testSmartFilter() {
  if (!smartFilterCode.value.trim()) return;
  testingFilter.value = true;
  try {
    const sample = messages.value[0];
    const result = await messagesApiClient.executeSmartFilterTest({
      smartFilterTestExecution: {
        filterCode: smartFilterCode.value,
        key: sample?.key ?? '',
        value: sample?.value ?? '',
        headers: sample?.headers ?? {},
        partition: sample?.partition ?? 0,
        offset: sample?.offset ?? 0,
        timestampMs: sample?.timestamp ? new Date(sample.timestamp).getTime() : Date.now(),
      },
    });
    ElMessage.info(`Filter test result: ${JSON.stringify(result)}`);
  } catch (e) {
    ElMessage.error(`Filter test failed: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    testingFilter.value = false;
  }
}

async function applySmartFilter() {
  if (!smartFilterCode.value.trim()) return;
  try {
    const registration = await messagesApiClient.registerFilter({
      clusterName: clusterName.value,
      topicName: topicName.value,
      messageFilterRegistration: { filterCode: smartFilterCode.value },
    });
    smartFilterId.value = (registration as unknown as { id?: string })?.id || '';
    ElMessage.success(`Smart filter registered: ${smartFilterId.value}`);
    cursor.value = undefined;
    fetchData();
  } catch (e) {
    ElMessage.error(`Failed to register filter: ${e instanceof Error ? e.message : String(e)}`);
  }
}

const displayMessages = computed(() =>
  messages.value.map((m, i) => ({
    ...m,
    rowKey: `${m.partition}:${m.offset}:${m.timestamp ?? i}`,
  }))
);
const expandedKeys = ref<string[]>([]);
function onExpandChange(row: { rowKey?: string }, expanded: { rowKey?: string }[] | boolean) {
  if (Array.isArray(expanded)) {
    expandedKeys.value = expanded.map((r) => r.rowKey).filter((k): k is string => !!k);
  } else {
    const key = row.rowKey;
    if (!key) return;
    const has = expandedKeys.value.includes(key);
    if (expanded && !has) expandedKeys.value = [...expandedKeys.value, key];
    if (!expanded) expandedKeys.value = expandedKeys.value.filter((k) => k !== key);
  }
}

function loadNextPage() {
  if (!nextCursor.value) return;
  cursor.value = nextCursor.value;
  fetchData();
}

</script>

<template>
  <div class="page-container">
    <div class="messages-toolbar">
      <el-select v-model="mode" style="width: 180px" :placeholder="$t('topics.messages.mode')">
        <el-option
          v-for="m in MODES"
          :key="m.value"
          :label="m.label"
          :value="m.value"
        />
      </el-select>
      <el-input-number v-model="limit" :min="1" :max="10000" :placeholder="$t('topics.messages.limit')" />
      <el-select
        v-model="partitionsInput"
        style="width: 160px"
        :placeholder="$t('topics.messages.allPartitions')"
        clearable
        allow-create
        filterable
      />
      <el-select v-model="keySerde" style="width: 160px" :placeholder="$t('topics.messages.keySerde')" clearable>
        <el-option v-for="s in keySerdes" :key="s.name" :label="s.name" :value="s.name" />
      </el-select>
      <el-select v-model="valueSerde" style="width: 160px" :placeholder="$t('topics.messages.valueSerde')" clearable>
        <el-option v-for="s in valueSerdes" :key="s.name" :label="s.name" :value="s.name" />
      </el-select>
      <el-input
        v-model="stringFilter"
        :placeholder="$t('topics.messages.searchFilter')"
        clearable
        style="width: 240px"
      />
      <template
        v-if="mode === 'FROM_OFFSET' || mode === 'TO_OFFSET'"
      >
        <el-input-number v-model="offsetInput" :min="0" :placeholder="$t('topics.messages.offset')" />
      </template>
      <template v-if="mode === 'FROM_TIMESTAMP' || mode === 'TO_TIMESTAMP'">
        <el-date-picker
          v-model="timestampInput"
          type="datetime"
          :placeholder="$t('topics.messages.timestamp')"
        />
      </template>
      <el-button type="primary" :loading="isFetching" @click="fetchData">
        {{ $t('topics.messages.fetch') }}
      </el-button>
      <el-button v-if="isFetching" @click="abortFetchData">{{ $t('topics.messages.stop') }}</el-button>
    </div>

    <div v-if="phase || consumptionStats || connectionError" class="messages-status">
      <el-tag v-if="phase" size="small">{{ phase }}</el-tag>
      <span v-if="consumptionStats">
        {{ consumptionStats.messagesConsumed }} messages consumed,
        {{ formatNumber(consumptionStats.bytesConsumed) }} bytes,
        {{ consumptionStats.elapsedMs }}ms
      </span>
      <el-tag v-if="connectionError" type="danger" size="small">
        {{ connectionError }}
      </el-tag>
    </div>

    <div class="smart-filter-panel">
      <el-input
        v-model="smartFilterCode"
        type="textarea"
        :rows="2"
        placeholder="CEL smart filter code, e.g. record.value.contains('abc')"
      />
      <div class="smart-filter-panel__actions">
        <el-button :loading="testingFilter" @click="testSmartFilter">{{ $t('topics.messages.testFilter') }}</el-button>
        <el-button type="primary" @click="applySmartFilter">{{ $t('topics.messages.applyFilter') }}</el-button>
        <el-tag v-if="smartFilterId" size="small" type="success">
          filter: {{ smartFilterId }}
        </el-tag>
      </div>
    </div>

    <el-table
      :data="displayMessages"
      row-key="rowKey"
      :expand-row-keys="expandedKeys"
      @expand-change="onExpandChange"
      :empty-text="$t('topics.messages.noMessages')"
    >
      <el-table-column type="expand">
        <template #default="{ row }">
          <div class="message-detail">
            <div class="message-detail__section">
              <h4>{{ $t('topics.messages.key') }}</h4>
              <pre>{{ prettyJson(row.key) || row.key }}</pre>
            </div>
            <div class="message-detail__section">
              <h4>{{ $t('topics.messages.value') }}</h4>
              <pre>{{ prettyJson(row.value) || row.value }}</pre>
            </div>
            <div class="message-detail__section" v-if="row.headers?.length">
              <h4>{{ $t('topics.messages.headers') }}</h4>
              <pre>{{ JSON.stringify(row.headers, null, 2) }}</pre>
            </div>
          </div>
        </template>
      </el-table-column>
      <el-table-column :label="$t('topics.messages.partition')" width="100">
        <template #default="{ row }">{{ row.partition }}</template>
      </el-table-column>
      <el-table-column :label="$t('topics.messages.offset')" width="140">
        <template #default="{ row }">{{ formatNumber(row.offset) }}</template>
      </el-table-column>
      <el-table-column :label="$t('topics.messages.timestamp')" width="180">
        <template #default="{ row }">{{ formatTimestamp(row.timestamp) }}</template>
      </el-table-column>
      <el-table-column :label="$t('topics.messages.key')" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">{{ preview(row.key || '') }}</template>
      </el-table-column>
      <el-table-column :label="$t('topics.messages.value')" min-width="240" show-overflow-tooltip>
        <template #default="{ row }">{{ preview(row.value || '') }}</template>
      </el-table-column>
      <el-table-column :label="$t('topics.messages.valueFormat')" width="130">
        <template #default="{ row }">{{ row.valueFormat || 'n/a' }}</template>
      </el-table-column>
    </el-table>

    <div class="messages-footer">
      <el-button v-if="nextCursor" @click="loadNextPage">{{ $t('topics.messages.loadNextPage') }}</el-button>
    </div>
  </div>
</template>

<script lang="ts">
export default { name: 'MessagesPage' };
</script>

<style scoped>
.messages-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.messages-status {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.smart-filter-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 8px 0;
}
.smart-filter-panel__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
.message-detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 8px 16px;
}
.message-detail__section pre {
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--ui-hairline);
  padding: 12px;
  border-radius: 8px;
  max-height: 300px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: var(--ui-mono);
  font-size: 12px;
}
.messages-footer {
  display: flex;
  justify-content: center;
  margin-top: 8px;
}
</style>