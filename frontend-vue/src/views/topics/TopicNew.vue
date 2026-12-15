<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useCreateTopic } from '@/composables/topics';
import { Close } from '@element-plus/icons-vue';

const route = useRoute();
const router = useRouter();

const clusterName = computed(() => String(route.params.clusterName));
const isCopy = computed(() => Boolean(route.query.name));

const form = reactive({
  name: String(route.query.name || ''),
  partitions: Number(route.query.partitionCount) || 1,
  replicationFactor: Number(route.query.replicationFactor) || 1,
  minInSyncReplicas: Number(route.query.inSyncReplicas) || 1,
  cleanupPolicy: String(route.query.cleanUpPolicy || 'delete'),
  retentionMs: 604800000,
  maxMessageBytes: 1048588,
  customParams: [] as { name: string; value: string }[],
});

const submitting = ref(false);
const formRef = ref();

const nameRules = [
  { required: true, message: 'Topic name is required', trigger: 'blur' },
  {
    pattern: /^[a-zA-Z0-9._-]+$/,
    message:
      'The topic name can contain letters, numbers, dots, underscores and dashes',
    trigger: 'blur',
  },
];

function addCustomParam() {
  form.customParams.push({ name: '', value: '' });
}
function removeCustomParam(index: number) {
  form.customParams.splice(index, 1);
}

async function submit() {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;

  submitting.value = true;
  try {
    const configs: Record<string, string> = {};
    if (form.cleanupPolicy) configs['cleanup.policy'] = form.cleanupPolicy;
    if (String(form.retentionMs) !== '')
      configs['retention.ms'] = String(form.retentionMs);
    if (String(form.maxMessageBytes) !== '')
      configs['max.message.bytes'] = String(form.maxMessageBytes);
    if (String(form.minInSyncReplicas) !== '')
      configs['min.insync.replicas'] = String(form.minInSyncReplicas);
    form.customParams.forEach(({ name, value }) => {
      if (name) configs[name] = value;
    });

    await useCreateTopicExecutor({
      name: form.name,
      partitions: Number(form.partitions),
      replicationFactor: Number(form.replicationFactor),
      configs,
    });
    ElMessage.success(`Topic ${form.name} created`);
    router.push(
      `/clusters/${clusterName.value}/all-topics/${encodeURIComponent(form.name)}`
    );
  } catch (e) {
    ElMessage.error(
      `Failed to create topic: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    submitting.value = false;
  }
}

const createTopic = useCreateTopic(clusterName);

function useCreateTopicExecutor(payload: Parameters<typeof createTopic.mutate>[0]) {
  return createTopic.mutateAsync(payload);
}

function cancel() {
  router.push(`/clusters/${clusterName.value}/all-topics`);
}
</script>

<template>
  <div class="page-container">
    <div class="topics-header">
      <h2 class="page-title">{{ isCopy ? 'Copy' : 'Create' }} topic</h2>
      <el-button text @click="cancel">← Back to Topics</el-button>
    </div>

    <el-form ref="formRef" :model="form" label-position="top" class="topic-form">
      <el-form-item label="Topic name" prop="name" :rules="nameRules" required>
        <el-input v-model="form.name" placeholder="Topic name" />
      </el-form-item>

      <el-row :gutter="16">
        <el-col :span="6">
          <el-form-item label="Number of partitions" required>
            <el-input-number v-model="form.partitions" :min="1" :max="500" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="Replication factor" required>
            <el-input-number v-model="form.replicationFactor" :min="1" :max="10" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="In-sync replicas">
            <el-input-number v-model="form.minInSyncReplicas" :min="1" :max="10" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="Cleanup policy">
            <el-select v-model="form.cleanupPolicy">
              <el-option label="Delete" value="delete" />
              <el-option label="Compact" value="compact" />
              <el-option label="Compact,Delete" value="compact,delete" />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>

      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="Time to retain data (ms)">
            <el-input-number v-model="form.retentionMs" :min="0" :step="86400000" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="Maximum message size (bytes)">
            <el-input-number v-model="form.maxMessageBytes" :min="1" :step="1024" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">Custom parameters</el-divider>
      <div
        v-for="(param, index) in form.customParams"
        :key="index"
        class="param-row"
      >
        <el-input v-model="param.name" placeholder="Config name (e.g. compression.type)" />
        <el-input v-model="param.value" placeholder="Value" />
        <el-button text type="danger" @click="removeCustomParam(index)"><el-icon :size="12"><Close /></el-icon></el-button>
      </div>
      <el-button text type="primary" @click="addCustomParam">
        + Add custom parameter
      </el-button>

      <div class="topic-form__actions">
        <el-button @click="cancel">Cancel</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isCopy ? 'Create copy' : 'Create topic' }}
        </el-button>
      </div>
    </el-form>
  </div>
</template>

<style scoped>
.topics-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.param-row {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}
.param-row .el-input {
  flex: 1;
}
.topic-form {
  max-width: 960px;
}
.topic-form__actions {
  margin-top: 24px;
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
</style>