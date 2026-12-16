<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useI18n } from 'vue-i18n';
import { useCreateTopic } from '@/composables/topics';
import { Close } from '@element-plus/icons-vue';

const route = useRoute();
const { t } = useI18n();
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
  { required: true, message: t('topics.new.nameRequired'), trigger: 'blur' },
  {
    pattern: /^[a-zA-Z0-9._-]+$/,
    message:
      t('topics.new.namePattern'),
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
    ElMessage.success(t('topics.new.createdNamed', { name: form.name }));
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
      <h2 class="page-title">{{ isCopy ? $t('topics.new.headingCopy') : $t('topics.new.headingCreate') }}</h2>
      <el-button text @click="cancel">← {{ $t('topics.new.backToTopics') }}</el-button>
    </div>

    <el-form ref="formRef" :model="form" label-position="top" class="topic-form">
      <el-form-item :label="$t('topics.new.name')" prop="name" :rules="nameRules" required>
        <el-input v-model="form.name" :placeholder="$t('topics.new.name')" />
      </el-form-item>

      <el-row :gutter="16">
        <el-col :span="6">
          <el-form-item :label="$t('topics.new.partitions')" required>
            <el-input-number v-model="form.partitions" :min="1" :max="500" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item :label="$t('topics.new.replicationFactor')" required>
            <el-input-number v-model="form.replicationFactor" :min="1" :max="10" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item :label="$t('topics.new.inSyncReplicas')">
            <el-input-number v-model="form.minInSyncReplicas" :min="1" :max="10" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item :label="$t('topics.new.cleanupPolicy')">
            <el-select v-model="form.cleanupPolicy">
              <el-option :label="$t('topics.cleanupDelete')" value="delete" />
              <el-option :label="$t('topics.cleanupCompact')" value="compact" />
              <el-option :label="$t('topics.cleanupCompactDelete')" value="compact,delete" />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>

      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item :label="$t('topics.new.retentionMs')">
            <el-input-number v-model="form.retentionMs" :min="0" :step="86400000" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item :label="$t('topics.new.maxMessageBytes')">
            <el-input-number v-model="form.maxMessageBytes" :min="1" :step="1024" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">{{ $t('topics.new.customParams') }}</el-divider>
      <div
        v-for="(param, index) in form.customParams"
        :key="index"
        class="param-row"
      >
        <el-input v-model="param.name" :placeholder="$t('topics.new.configNamePlaceholder')" />
        <el-input v-model="param.value" :placeholder="$t('common.value')" />
        <el-button text type="danger" @click="removeCustomParam(index)"><el-icon :size="12"><Close /></el-icon></el-button>
      </div>
      <el-button text type="primary" @click="addCustomParam">
        {{ $t('topics.new.addCustomParam') }}
      </el-button>

      <div class="topic-form__actions">
        <el-button @click="cancel">{{ $t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isCopy ? $t('topics.new.createCopy') : $t('topics.new.createTopic') }}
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