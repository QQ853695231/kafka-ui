<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useI18n } from 'vue-i18n';
import {
  ConsumerGroupOffsetsResetType,
  type ConsumerGroupTopicPartition,
} from '@/generated-sources';
import {
  useConsumerGroupDetails,
  useResetConsumerGroupOffsets,
} from '@/composables/consumerGroups';

const route = useRoute();
const router = useRouter();

const clusterName = computed(() => String(route.params.clusterName));
const groupId = computed(() => String(route.params.consumerGroupId));

const groupQuery = useConsumerGroupDetails(clusterName, groupId);
const partitions = computed(
  () => groupQuery.data.value?.partitions || []
);

const resetTypes = computed(() => [
  { label: t('consumers.reset.earliestOffset'), value: ConsumerGroupOffsetsResetType.EARLIEST },
  { label: t('consumers.reset.latestOffset'), value: ConsumerGroupOffsetsResetType.LATEST },
  { label: t('consumers.reset.timestamp'), value: ConsumerGroupOffsetsResetType.TIMESTAMP },
  { label: t('consumers.reset.offset'), value: ConsumerGroupOffsetsResetType.OFFSET },
]);

const form = reactive({
  topic: '',
  resetType: ConsumerGroupOffsetsResetType.EARLIEST,
  partitions: [] as number[],
  resetToTimestamp: new Date(),
  partitionOffsets: [] as { partition: number; offset: number }[],
});

const topicOptions = computed(() => {
  const seen = new Set<string>();
  partitions.value.forEach((p) => {
    if (p.topic) seen.add(p.topic);
  });
  return [...seen].map((topic) => ({
    topic,
    partitions: partitions.value
      .filter((p) => p.topic === topic)
      .map((p: ConsumerGroupTopicPartition) => p.partition),
  }));
});

const selectedTopic = computed(() =>
  topicOptions.value.find((t) => t.topic === form.topic)
);

const { t } = useI18n();
const resetMutation = useResetConsumerGroupOffsets(clusterName, groupId);
const submitting = ref(false);

async function submit() {
  if (!form.topic) {
    ElMessage.error(t('consumers.reset.selectTopic'));
    return;
  }
  submitting.value = true;
  try {
    await resetMutation.mutateAsync({
      topic: form.topic,
      resetType: form.resetType,
      partitions:
        form.resetType === ConsumerGroupOffsetsResetType.OFFSET ||
        form.resetType === ConsumerGroupOffsetsResetType.TIMESTAMP
          ? form.partitions.map(Number)
          : undefined,
      resetToTimestamp:
        form.resetType === ConsumerGroupOffsetsResetType.TIMESTAMP
          ? new Date(form.resetToTimestamp).getTime()
          : undefined,
      partitionsOffsets:
        form.resetType === ConsumerGroupOffsetsResetType.OFFSET
          ? form.partitionOffsets
          : undefined,
    });
    ElMessage.success(t('consumers.reset.executed'));
    router.push(
      `/clusters/${clusterName.value}/consumer-groups/${encodeURIComponent(
        groupId.value
      )}`
    );
  } catch (e) {
    ElMessage.error(
      `Failed to reset offsets: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="page-container">
    <h2 class="page-title">Reset offsets for {{ groupId }}</h2>

    <el-form label-position="top" class="reset-form">
      <el-form-item :label="$t('consumers.topic')" required>
        <el-select
          v-model="form.topic"
          :placeholder="$t('consumers.reset.selectTopicPlaceholder')"
          style="width: 420px"
        >
          <el-option
            v-for="t in topicOptions"
            :key="t.topic"
            :label="t.topic"
            :value="t.topic"
          />
        </el-select>
      </el-form-item>

      <el-form-item :label="$t('consumers.resetOffsetsMethod')" required>
        <el-select v-model="form.resetType" style="width: 420px">
          <el-option
            v-for="rt in resetTypes"
            :key="rt.value"
            :label="rt.label"
            :value="rt.value"
          />
        </el-select>
      </el-form-item>

      <el-form-item
        v-if="selectedTopic &&
          (form.resetType === ConsumerGroupOffsetsResetType.OFFSET ||
            form.resetType === ConsumerGroupOffsetsResetType.TIMESTAMP)"
        :label="$t('topics.partitions')"
      >
        <el-select
          v-model="form.partitions"
          multiple
          :placeholder="$t('consumers.reset.allPartitionsIfEmpty')"
          style="width: 420px"
        >
          <el-option
            v-for="p in selectedTopic.partitions"
            :key="p"
            :label="`${$t('consumers.partition')} ${p}`"
            :value="p"
          />
        </el-select>
      </el-form-item>

      <el-form-item
        v-if="form.resetType === ConsumerGroupOffsetsResetType.TIMESTAMP"
        :label="$t('consumers.reset.resetToTimestamp')"
      >
        <el-date-picker v-model="form.resetToTimestamp" type="datetime" />
      </el-form-item>

      <template v-if="form.resetType === ConsumerGroupOffsetsResetType.OFFSET">
        <el-form-item :label="$t('consumers.reset.customOffsets')">
          <div
            v-for="p in selectedTopic?.partitions || []"
            :key="p"
            class="offset-row"
          >
            <span class="offset-row__label">Partition {{ p }}</span>
            <el-input-number
              :model-value="
                form.partitionOffsets.find((o) => o.partition === p)?.offset ?? 0
              "
              :min="0"
              @update:model-value="
                (value?: number) => {
                  const existing = form.partitionOffsets.find(
                    (o) => o.partition === p
                  );
                  if (existing) existing.offset = value ?? 0;
                  else form.partitionOffsets.push({ partition: p, offset: value ?? 0 });
                }
              "
            />
          </div>
        </el-form-item>
      </template>

      <el-alert type="warning" :closable="false" class="reset-warning">
        {{ $t('consumers.reset.warning') }}
      </el-alert>

      <div class="reset-form__actions">
        <el-button @click="router.back()">{{ $t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ $t('consumers.reset.execute') }}
        </el-button>
      </div>
    </el-form>
  </div>
</template>

<style scoped>
.reset-form {
  max-width: 640px;
}
.offset-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}
.offset-row__label {
  width: 120px;
}
.reset-warning {
  margin-top: 12px;
}
.reset-form__actions {
  margin-top: 16px;
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
</style>