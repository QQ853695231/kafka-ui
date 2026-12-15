<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import type { CreateTopicMessage, TopicSerdeSuggestion } from '@/generated-sources';
import { messagesApiClient } from '@/api/client';

const props = defineProps<{
  clusterName: string;
  topicName: string;
  modelValue: boolean;
  partitionOptions?: number[];
  initialMessage?: { key?: string; value?: string; partition?: number } | null;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
});

const form = reactive({
  partition: undefined as number | undefined,
  key: '',
  value: '',
  headers: '',
  keySerde: '',
  valueSerde: '',
});

const sending = ref(false);

const serdesQuery = watch(visible, (open) => {
  if (open) {
    form.partition = props.initialMessage?.partition ?? undefined;
    form.key = props.initialMessage?.key ?? '';
    form.value = props.initialMessage?.value ?? '';
  }
});

const serdes = ref<TopicSerdeSuggestion | undefined>(undefined);
void serdes;

async function loadSerdes() {
  try {
    const [keySerdes, valueSerdes] = await Promise.all([
      messagesApiClient.getSerdes({
        clusterName: props.clusterName,
        topicName: props.topicName,
        use: 'SERIALIZE' as never,
      }),
      messagesApiClient.getSerdes({
        clusterName: props.clusterName,
        topicName: props.topicName,
        use: 'SERIALIZE' as never,
      }),
    ]);
    void keySerdes;
    void valueSerdes;
  } catch {
    // serdes endpoint optional
  }
}
void loadSerdes;

async function send() {
  if (!form.value) {
    ElMessage.error('Message value is required');
    return;
  }
  sending.value = true;
  try {
    const entry = {
      key: form.key || undefined,
      value: form.value,
      headers: {},
      ...(form.partition !== undefined ? { partition: form.partition } : {}),
    } as CreateTopicMessage;
    await messagesApiClient.sendTopicMessages({
      clusterName: props.clusterName,
      topicName: props.topicName,
      createTopicMessage: entry,
    });
    ElMessage.success('Message sent');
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
      <el-form-item label="Partition">
        <el-select
          v-model="form.partition"
          placeholder="Auto (round robin)"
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
      <el-form-item label="Key">
        <el-input v-model="form.key" type="textarea" :rows="2" />
      </el-form-item>
      <el-form-item label="Value" required>
        <el-input v-model="form.value" type="textarea" :rows="8" />
      </el-form-item>
      <el-form-item label="Headers (JSON object)">
        <el-input v-model="form.headers" type="textarea" :rows="2" placeholder="{}" />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">Cancel</el-button>
      <el-button type="primary" :loading="sending" @click="send">Send</el-button>
    </template>
  </el-dialog>
</template>