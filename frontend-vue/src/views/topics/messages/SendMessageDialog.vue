<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { useI18n } from 'vue-i18n';
import type { CreateTopicMessage } from '@/generated-sources';
import { messagesApiClient } from '@/api/client';

const props = defineProps<{
  clusterName: string;
  topicName: string;
  modelValue: boolean;
  partitionOptions?: number[];
  initialMessage?: { key?: string; value?: string; partition?: number } | null;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { t } = useI18n();

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
});

interface SerdeOption {
  name: string;
  preferred?: boolean;
}

const form = reactive({
  partition: undefined as number | undefined,
  key: '',
  value: '',
  headers: '',
  keySerde: 'String',
  valueSerde: 'String',
});

const keySerdeOptions = ref<SerdeOption[]>([]);
const valueSerdeOptions = ref<SerdeOption[]>([]);
const sending = ref(false);

function pickPreferred(options: SerdeOption[]): string {
  const preferred = options.find((o) => o.preferred);
  return preferred?.name || options[0]?.name || 'String';
}

async function loadSerdes() {
  try {
    const response = (await messagesApiClient.getSerdes({
      clusterName: props.clusterName,
      topicName: props.topicName,
      use: 'SERIALIZE' as never,
    })) as unknown as { key?: SerdeOption[]; value?: SerdeOption[] };
    keySerdeOptions.value = response?.key || [];
    valueSerdeOptions.value = response?.value || [];
    form.keySerde = pickPreferred(keySerdeOptions.value);
    form.valueSerde = pickPreferred(valueSerdeOptions.value);
  } catch {
    // serdes endpoint is optional
  }
}

watch(visible, (open) => {
  if (open) {
    form.partition = props.initialMessage?.partition ?? undefined;
    form.key = props.initialMessage?.key ?? '';
    form.value = props.initialMessage?.value ?? '';
    form.headers = '';
    loadSerdes();
  }
});

function parseHeaders(): Record<string, string> {
  if (!form.headers.trim()) return {};
  try {
    return JSON.parse(form.headers);
  } catch {
    throw new Error(t('topics.produce.headersJsonError'));
  }
}

async function send() {
  if (!form.value) {
    ElMessage.error(t('topics.produce.valueRequired'));
    return;
  }
  sending.value = true;
  try {
    const headers = parseHeaders();
    const entry: CreateTopicMessage = {
      partition: form.partition ?? 0,
      key: form.key || undefined,
      value: form.value,
      headers,
      keySerde: form.keySerde || undefined,
      valueSerde: form.valueSerde || undefined,
    };
    await messagesApiClient.sendTopicMessages({
      clusterName: props.clusterName,
      topicName: props.topicName,
      createTopicMessage: entry,
    });
    ElMessage.success(t('topics.produce.sent'));
    visible.value = false;
  } catch (e) {
    ElMessage.error(
      `Failed to send message: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="Produce message"
    width="640px"
    :close-on-click-modal="false"
  >
    <el-form label-position="top">
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item :label="$t('topics.messages.valueSerde')">
            <el-select v-model="form.valueSerde" style="width: 100%">
              <el-option
                v-for="o in valueSerdeOptions"
                :key="o.name"
                :label="o.name"
                :value="o.name"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item :label="$t('topics.messages.keySerde')">
            <el-select v-model="form.keySerde" style="width: 100%">
              <el-option
                v-for="o in keySerdeOptions"
                :key="o.name"
                :label="o.name"
                :value="o.name"
              />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item :label="$t('topics.messages.partition')">
        <el-select
          v-model="form.partition"
          :placeholder="$t('topics.produce.autoRoundRobin')"
          clearable
          style="width: 100%"
        >
          <el-option
            v-for="p in props.partitionOptions || []"
            :key="p"
            :label="`Partition ${p}`"
            :value="p"
          />
        </el-select>
      </el-form-item>
      <el-form-item :label="$t('topics.messages.key')">
        <el-input v-model="form.key" type="textarea" :rows="2" />
      </el-form-item>
      <el-form-item :label="$t('topics.messages.value')" required>
        <el-input v-model="form.value" type="textarea" :rows="8" />
      </el-form-item>
      <el-form-item :label="$t('topics.produce.headersJson')">
        <el-input v-model="form.headers" type="textarea" :rows="2" placeholder="{}" />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">{{ $t('common.cancel') }}</el-button>
      <el-button type="primary" :loading="sending" @click="send">{{ $t('topics.produce.send') }}</el-button>
    </template>
  </el-dialog>
</template>