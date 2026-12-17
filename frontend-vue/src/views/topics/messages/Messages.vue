<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import {
  PollingMode,
  SerdeUsage,
  TopicMessage,
} from '@/generated-sources';
import { ElMessage } from 'element-plus';
import { messagesApiClient, topicsApiClient } from '@/api/client';
import { useTopicMessages, type MessagesQueryParams } from '@/composables/topicMessages';
import { formatNumber } from '@/lib/format';
import {
  base64ToBytes,
  decodeMsgpack,
  jsonPretty,
  reinterpret,
  toHexDump,
  toYaml,
  utf8Decode,
  xmlPretty,
} from '@/lib/messageFormats';
import { useI18n } from 'vue-i18n';
import CodeViewer from './CodeViewer.vue';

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

const topicDetailsQuery = useQuery({
  queryKey: ['topic-partitions', clusterName, topicName],
  queryFn: () =>
    topicsApiClient.getTopicDetails({
      clusterName: clusterName.value,
      topicName: topicName.value,
    }),
});

const partitionOptions = computed<number[]>(
  () => (topicDetailsQuery.data.value as unknown as { partitions?: { partition: number }[] })?.partitions?.map((p) => p.partition) || []
);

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

function formatTimestamp(ts?: number | Date | string | null): string {
  if (!ts) return 'n/a';
  return new Date(ts).toLocaleString();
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

function loadNextPage() {
  if (!nextCursor.value) return;
  cursor.value = nextCursor.value;
  fetchData();
}

// ---------------------------------------------------------------- master-detail
const NUMERIC_FORMATS = ['int16', 'uint16', 'int32', 'uint32', 'int64', 'uint64', 'float32', 'float64'] as const;
type NumericFmt = (typeof NUMERIC_FORMATS)[number];

interface DisplayMessage extends TopicMessage {
  rowKey: string;
}

const displayMessages = computed<DisplayMessage[]>(() =>
  messages.value.map((m, i) => ({
    ...m,
    rowKey: `${m.partition}:${m.offset}:${m.timestamp ?? i}`,
  }))
);

const selected = ref<DisplayMessage | null>(null);
const panelTab = ref<'value' | 'key' | 'headers'>('value');
const valueFormat = ref('auto');
const keyFormat = ref('auto');
const numericEndian = ref<'be' | 'le'>('be');

const serdesOptions = computed<SerdeOption[]>(() => {
  const data = serdesQuery.data.value as unknown as { key?: SerdeOption[]; value?: SerdeOption[] } | undefined;
  const all = [...(data?.value || []), ...(data?.key || [])];
  return all.reduce<SerdeOption[]>((acc, s) => (acc.some((x) => x.name === s.name) ? acc : [...acc, s]), []);
});

const hasSrSerde = computed(() => serdesOptions.value.some((s) => s.name === 'SchemaRegistry'));
const hasEmbeddedAvro = computed(() => serdesOptions.value.some((s) => s.name === 'Avro (Embedded)'));

interface FormatOption {
  value: string;
  label: string;
  disabled?: boolean;
  hint?: string;
}

function buildFormatOptions(fetchSerde: string | undefined): FormatOption[] {
  const avroSrOk = hasSrSerde.value && fetchSerde === 'SchemaRegistry';
  const embeddedOk = hasEmbeddedAvro.value && fetchSerde === 'Avro (Embedded)';
  return [
    { value: 'auto', label: t('topics.messages.fmtAuto') },
    { value: 'raw', label: t('topics.messages.fmtRaw') },
    { value: 'json', label: t('topics.messages.fmtJson') },
    { value: 'xml', label: t('topics.messages.fmtXml') },
    { value: 'yaml', label: t('topics.messages.fmtYaml') },
    { value: 'hex', label: t('topics.messages.fmtHex') },
    { value: 'base64', label: 'Base64' },
    { value: 'utf8', label: t('topics.messages.fmtUtf8') },
    { value: 'msgpack', label: 'MsgPack' },
    { value: 'numeric', label: t('topics.messages.fmtNumeric') },
    { value: 'avro-sr', label: 'AVRO (Schema Registry)', disabled: !avroSrOk, hint: avroSrOk ? undefined : t('topics.messages.needSrFetch') },
    { value: 'avro-embedded', label: 'AVRO (Embedded)', disabled: !embeddedOk, hint: embeddedOk ? undefined : t('topics.messages.needEmbedded') },
  ];
}

const valueFormatOptions = computed(() => buildFormatOptions(selected.value?.valueSerde));
const keyFormatOptions = computed(() => buildFormatOptions(selected.value?.keySerde));

function usesRawBytes(format: string): boolean {
  return ['hex', 'base64', 'msgpack', 'numeric'].includes(format);
}

function rawBytesOf(message: TopicMessage, part: 'key' | 'value'): Uint8Array {
  const base64 = part === 'key' ? message.keyBase64 : message.valueBase64;
  const fromRaw = base64ToBytes(base64);
  if (fromRaw) return fromRaw;
  const text = part === 'key' ? (message.key ?? '') : (message.value ?? '');
  return new TextEncoder().encode(text);
}

const rawBytesMissing = computed(() => !!selected.value && !selected.value.valueBase64);
const keyRawBytesMissing = computed(() => !!selected.value && !selected.value.keyBase64);

const valueFormatError = ref('');
const keyFormatError = ref('');

watch([valueFormat, selected], () => {
  valueFormatError.value = '';
  if (valueFormat.value === 'msgpack' && selected.value) {
    if (!decodeMsgpack(rawBytesOf(selected.value, 'value')).ok) {
      valueFormatError.value = t('topics.messages.msgpackInvalid');
    }
  }
});

watch([keyFormat, selected], () => {
  keyFormatError.value = '';
  if (keyFormat.value === 'msgpack' && selected.value) {
    if (!decodeMsgpack(rawBytesOf(selected.value, 'key')).ok) {
      keyFormatError.value = t('topics.messages.msgpackInvalid');
    }
  }
});

watch(messages, () => {
  if (!selected.value) return;
  const stillThere = messages.value.find(
    (m) => m.partition === selected.value?.partition && m.offset === selected.value?.offset
  );
  selected.value = stillThere ? { ...stillThere, rowKey: selected.value.rowKey } : null;
});

function selectRow(row: TopicMessage) {
  const display = displayMessages.value.find(
    (m) => m.partition === row.partition && m.offset === row.offset && m.timestamp === row.timestamp
  );
  selected.value = display ?? { ...row, rowKey: `${row.partition}:${row.offset}` };
  panelTab.value = 'value';
  valueFormat.value = 'auto';
  keyFormat.value = 'auto';
  valueFormatError.value = '';
  keyFormatError.value = '';
}

function rowClassName({ row }: { row: DisplayMessage }): string {
  return selected.value?.partition === row.partition && selected.value?.offset === row.offset
    ? 'messages-list__row--selected'
    : '';
}

function renderText(message: DisplayMessage | null, part: 'key' | 'value', format: string): string {
  if (!message) return '';
  const deserialized = (part === 'key' ? message.key : message.value) ?? '';
  const bytes = rawBytesOf(message, part);
  switch (format) {
    case 'auto':
    case 'raw':
    case 'avro-sr':
    case 'avro-embedded':
      return deserialized;
    case 'json':
      return jsonPretty(deserialized) ?? deserialized;
    case 'json-raw': {
      const parsed = jsonPretty(deserialized);
      if (parsed !== null) {
        try {
          return JSON.stringify(JSON.parse(deserialized));
        } catch {
          return deserialized;
        }
      }
      return deserialized;
    }
    case 'xml':
      return xmlPretty(deserialized) ?? deserialized;
    case 'yaml': {
      const parsed = jsonPretty(deserialized);
      if (parsed !== null) return toYaml(JSON.parse(parsed));
      return deserialized;
    }
    case 'hex':
      return toHexDump(bytes);
    case 'base64': {
      const bin = Array.from(bytes.subarray(0, 4096));
      return bytes.length ? btoa(bin.map((b) => String.fromCharCode(b)).join('')) : '';
    }
    case 'utf8':
      return utf8Decode(bytes);
    case 'msgpack': {
      const r = decodeMsgpack(bytes);
      return r.ok ? r.text : r.text;
    }
    default:
      return deserialized;
  }
}

function usesCodeViewer(format: string): boolean {
  return ['auto', 'raw', 'json', 'json-raw', 'xml', 'yaml', 'avro-sr', 'avro-embedded', 'utf8'].includes(format);
}

function viewerLanguage(format: string): 'json' | 'xml' | 'yaml' | 'text' {
  if (format === 'json' || format === 'json-raw') return 'json';
  if (format === 'xml') return 'xml';
  if (format === 'yaml') return 'yaml';
  if (format === 'avro-sr' || format === 'avro-embedded') {
    const text = renderedValue.value || '';
    try {
      JSON.parse(text);
      return 'json';
    } catch {
      return 'text';
    }
  }
  return 'text';
}

const rawJsonValue = computed(() => (selected.value ? renderText(selected.value, 'value', 'raw') : ''));

const renderedValue = computed(() => renderText(selected.value, 'value', valueFormat.value));
const renderedKey = computed(() => renderText(selected.value, 'key', keyFormat.value));
const renderedHeaders = computed(() => {
  const headers = selected.value?.headers;
  if (!headers || Object.keys(headers).length === 0) return '{}';
  return JSON.stringify(headers, null, 2);
});

function reinterpretNumeric(message: DisplayMessage | null, part: 'key' | 'value', fmt: NumericFmt): string {
  if (!message) return 'n/a';
  return reinterpret(rawBytesOf(message, part), fmt, numericEndian.value === 'le');
}

function formatBytesBase(bytes?: number | null): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return 'n/a';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
// ------------------------------------------------ tailing runtime control
// countdown presets in seconds; 0 = unlimited (current behaviour)
const RUNTIME_PRESETS = [0, 30, 60, 300] as const;
const runtimePreset = ref<number>(0);
const runtimeCustom = ref<number | null>(null);
const runtimeDeadline = ref<number | null>(null);
const runtimeRemaining = ref(0);
let runtimeTimer: ReturnType<typeof setInterval> | null = null;

const runtimeSeconds = computed(() =>
  runtimePreset.value === 0 ? 0 : runtimePreset.value === -1 ? (runtimeCustom.value ?? 0) : runtimePreset.value
);

function stopRuntimeTimer() {
  if (runtimeTimer) {
    clearInterval(runtimeTimer);
    runtimeTimer = null;
  }
  runtimeDeadline.value = null;
  runtimeRemaining.value = 0;
}

function startRuntimeCountdown() {
  stopRuntimeTimer();
  const seconds = runtimeSeconds.value;
  if (!seconds || !isFetching.value) return;
  runtimeDeadline.value = Date.now() + seconds * 1000;
  runtimeRemaining.value = seconds;
  runtimeTimer = setInterval(() => {
    const left = Math.max(0, Math.ceil(((runtimeDeadline.value ?? 0) - Date.now()) / 1000));
    runtimeRemaining.value = left;
    if (left <= 0) {
      stopRuntimeTimer();
      abortFetchData();
    }
  }, 500);
}

function formatRemaining(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

watch(isFetching, (fetching) => {
  if (fetching) startRuntimeCountdown();
  else stopRuntimeTimer();
});

onBeforeUnmount(stopRuntimeTimer);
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
      >
        <el-option v-for="p in partitionOptions" :key="p" :label="String(p)" :value="String(p)" />
      </el-select>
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
      <template v-if="mode === 'FROM_OFFSET' || mode === 'TO_OFFSET'">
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
      <template v-if="mode === PollingMode.TAILING">
        <el-select
          v-model="runtimePreset"
          class="runtime-select"
          :placeholder="$t('topics.messages.runtimeLabel')"
          size="small"
        >
          <el-option :label="$t('topics.messages.runtimeUnlimited')" :value="0" />
          <el-option label="30 s" :value="30" />
          <el-option label="1 min" :value="60" />
          <el-option label="5 min" :value="300" />
          <el-option :label="$t('topics.messages.runtimeCustom')" :value="-1" />
        </el-select>
        <el-input-number
          v-if="runtimePreset === -1"
          v-model="runtimeCustom"
          :min="3"
          :max="3600"
          size="small"
          class="runtime-custom"
        />
        <span v-if="runtimeRemaining > 0" class="runtime-remaining">
          {{ $t('topics.messages.runtimeRemaining') }}
          <span class="runtime-remaining__value">{{ formatRemaining(runtimeRemaining) }}</span>
        </span>
      </template>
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

    <div class="messages-split">
      <el-table
        :data="displayMessages"
        row-key="rowKey"
        :row-class-name="rowClassName"
        @row-click="selectRow"
        :empty-text="$t('topics.messages.noMessages')"
        class="messages-list"
      >
        <el-table-column :label="$t('topics.messages.partition')" width="80">
          <template #default="{ row }">{{ row.partition }}</template>
        </el-table-column>
        <el-table-column :label="$t('topics.messages.offset')" width="110">
          <template #default="{ row }">{{ formatNumber(row.offset) }}</template>
        </el-table-column>
        <el-table-column :label="$t('topics.messages.timestamp')" width="170">
          <template #default="{ row }">{{ formatTimestamp(row.timestamp) }}</template>
        </el-table-column>
        <el-table-column :label="$t('topics.messages.key')" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">{{ preview(row.key || '') }}</template>
        </el-table-column>
        <el-table-column :label="$t('topics.messages.value')" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">{{ preview(row.value || '') }}</template>
        </el-table-column>
      </el-table>

      <aside class="message-panel">
        <template v-if="selected">
          <div class="message-panel__meta">
            <span>{{ $t('topics.messages.partition') }} {{ selected.partition }}</span>
            <span>{{ $t('topics.messages.offset') }} {{ formatNumber(selected.offset) }}</span>
            <span>{{ formatTimestamp(selected.timestamp) }}</span>
            <span>{{ formatBytesBase(selected.valueSize) }}</span>
          </div>
          <el-tabs v-model="panelTab" class="message-panel__tabs">
            <el-tab-pane :label="$t('topics.messages.value')" name="value">
              <div class="message-panel__toolbar">
                <el-select
                  v-model="valueFormat"
                  class="msg-format-select"
                  size="small"
                  :placeholder="$t('topics.messages.formatLabel')"
                >
                  <el-option
                    v-for="opt in valueFormatOptions"
                    :key="opt.value"
                    :label="opt.disabled ? (opt.label + ' — ' + opt.hint) : opt.label"
                    :value="opt.value"
                    :disabled="opt.disabled"
                  />
                </el-select>
                <el-button
                  v-if="valueFormat === 'json' && renderedValue !== rawJsonValue"
                  text
                  size="small"
                  @click="valueFormat = 'json-raw'"
                >
                  {{ $t('topics.messages.minify') }}
                </el-button>
                <el-button
                  v-if="valueFormat === 'json-raw'"
                  text
                  size="small"
                  @click="valueFormat = 'json'"
                >
                  {{ $t('topics.messages.pretty') }}
                </el-button>
                <el-tag v-if="rawBytesMissing && usesRawBytes(valueFormat)" size="small" type="warning">
                  {{ $t('topics.messages.noRawBytes') }}
                </el-tag>
                <el-tag v-if="valueFormatError" size="small" type="danger">{{ valueFormatError }}</el-tag>
              </div>
              <div class="message-panel__numeric" v-if="valueFormat === 'numeric'">
                <el-radio-group v-model="numericEndian" size="small">
                  <el-radio-button value="be">{{ $t('topics.messages.bigEndian') }}</el-radio-button>
                  <el-radio-button value="le">{{ $t('topics.messages.littleEndian') }}</el-radio-button>
                </el-radio-group>
                <table class="numeric-grid">
                  <tbody>
                    <tr v-for="fmt in NUMERIC_FORMATS" :key="fmt">
                      <td class="numeric-grid__name">{{ fmt }}</td>
                      <td class="numeric-grid__value">{{ reinterpretNumeric(selected, 'value', fmt) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <CodeViewer
                v-else-if="usesCodeViewer(valueFormat)"
                :content="renderedValue"
                :language="viewerLanguage(valueFormat)"
              />
              <pre v-else class="message-panel__content">{{ renderedValue }}</pre>
            </el-tab-pane>
            <el-tab-pane :label="$t('topics.messages.key')" name="key">
              <div class="message-panel__toolbar">
                <el-select
                  v-model="keyFormat"
                  class="msg-format-select"
                  size="small"
                  :placeholder="$t('topics.messages.formatLabel')"
                >
                  <el-option
                    v-for="opt in keyFormatOptions"
                    :key="opt.value"
                    :label="opt.disabled ? (opt.label + ' — ' + opt.hint) : opt.label"
                    :value="opt.value"
                    :disabled="opt.disabled"
                  />
                </el-select>
                <el-tag v-if="keyRawBytesMissing && usesRawBytes(keyFormat)" size="small" type="warning">
                  {{ $t('topics.messages.noRawBytes') }}
                </el-tag>
                <el-tag v-if="keyFormatError" size="small" type="danger">{{ keyFormatError }}</el-tag>
              </div>
              <div class="message-panel__numeric" v-if="keyFormat === 'numeric'">
                <el-radio-group v-model="numericEndian" size="small">
                  <el-radio-button value="be">{{ $t('topics.messages.bigEndian') }}</el-radio-button>
                  <el-radio-button value="le">{{ $t('topics.messages.littleEndian') }}</el-radio-button>
                </el-radio-group>
                <table class="numeric-grid">
                  <tbody>
                    <tr v-for="fmt in NUMERIC_FORMATS" :key="fmt">
                      <td class="numeric-grid__name">{{ fmt }}</td>
                      <td class="numeric-grid__value">{{ reinterpretNumeric(selected, 'key', fmt) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <CodeViewer
                v-else-if="usesCodeViewer(keyFormat)"
                :content="renderedKey"
                :language="viewerLanguage(keyFormat)"
              />
              <pre v-else class="message-panel__content">{{ renderedKey }}</pre>
            </el-tab-pane>
            <el-tab-pane :label="$t('topics.messages.headers')" name="headers">
              <pre class="message-panel__content">{{ renderedHeaders }}</pre>
            </el-tab-pane>
          </el-tabs>
        </template>
        <div v-else class="message-panel__placeholder">
          {{ $t('topics.messages.selectMessage') }}
        </div>
      </aside>
    </div>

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
.runtime-select {
  width: 150px;
}
.runtime-custom {
  width: 110px;
}
.runtime-remaining {
  font-family: var(--ui-mono);
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.runtime-remaining__value {
  color: var(--el-text-color-primary);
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
}
.smart-filter-panel__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
.messages-split {
  display: grid;
  grid-template-columns: minmax(0, 55%) minmax(0, 45%);
  gap: 1px;
  background: var(--ui-hairline);
  border: 1px solid var(--ui-hairline);
  border-radius: 12px;
  overflow: hidden;
  align-items: stretch;
}
@media (max-width: 1180px) {
  .messages-split {
    grid-template-columns: minmax(0, 1fr);
  }
}
.messages-list {
  background: var(--el-bg-color);
  min-width: 0;
}
.messages-list :deep(.el-table__empty-block) {
  min-height: 260px;
}
.messages-list :deep(.el-table__row) {
  cursor: pointer;
}
.messages-list :deep(.messages-list__row--selected td) {
  background: var(--el-fill-color-light) !important;
}
.message-panel {
  background: var(--el-bg-color);
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 16px;
  min-width: 0;
}
.message-panel__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-family: var(--ui-mono);
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.message-panel__tabs {
  flex: 1;
  min-height: 0;
}
.message-panel__toolbar {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}
.msg-format-select {
  width: 230px;
  max-width: 100%;
}
.message-panel__content {
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--ui-hairline);
  padding: 12px;
  border-radius: 8px;
  max-height: 380px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: var(--ui-mono);
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  margin: 0;
}
.message-panel__numeric {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.numeric-grid {
  width: 100%;
  border-collapse: collapse;
  font-family: var(--ui-mono);
  font-variant-numeric: tabular-nums;
  font-size: 12px;
}
.numeric-grid td {
  border-top: 1px solid var(--ui-hairline);
  padding: 4px 8px;
}
.numeric-grid__name {
  color: var(--el-text-color-secondary);
  width: 90px;
}
.messages-footer {
  display: flex;
  justify-content: center;
}
.message-panel__placeholder {
  margin: auto;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  padding: 48px 0;
}
</style>
