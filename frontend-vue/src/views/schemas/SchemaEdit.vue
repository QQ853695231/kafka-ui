<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useI18n } from 'vue-i18n';
import { schemasApiClient } from '@/api/client';
import { useCreateSchema, useLatestSchema } from '@/composables/schemas';

const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));
const subject = computed(() => String(route.params.subject));

const latestQuery = useLatestSchema(clusterName, subject);
const createSchemaMutation = useCreateSchema(clusterName);

const form = reactive({
  schema: '',
  schemaType: 'AVRO',
});

const creating = ref(false);
const checking = ref(false);
const { t } = useI18n();
const checkResult = ref<string>('');

// Initialize the editor once, when the latest schema arrives. Binding this
// to @focus raced with programmatic/keyboard input and corrupted the draft
// (old + new schema concatenated), so the "new version" POST could silently
// re-register the existing schema.
const initialized = ref(false);
watch(
  () => latestQuery.data.value,
  (latest) => {
    if (latest && !initialized.value && !form.schema) {
      initialized.value = true;
      form.schema = latest.schema ?? '';
      form.schemaType = latest.schemaType ?? 'AVRO';
    }
  },
  { immediate: true }
);

async function checkCompatibility() {
  checking.value = true;
  try {
    const response = await schemasApiClient.checkSchemaCompatibility({
      clusterName: clusterName.value,
      subject: subject.value,
      newSchemaSubject: {
        subject: subject.value,
        schema: form.schema,
        schemaType: form.schemaType as never,
      },
    });
    const compatible = (response as unknown as { isCompatible?: boolean }).isCompatible;
    checkResult.value = compatible ? 'compatible' : 'incompatible';
    ElMessage.info(
      compatible ? t('schemas.compatibleLatestMsg') : t('schemas.incompatibleMsg')
    );
  } catch (e) {
    checkResult.value = 'error';
    ElMessage.error(
      `Validation failed: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    checking.value = false;
  }
}

async function submit() {
  creating.value = true;
  try {
    await schemasApiClient.checkSchemaCompatibility({
      clusterName: clusterName.value,
      subject: subject.value,
      newSchemaSubject: {
        subject: subject.value,
        schema: form.schema,
        schemaType: form.schemaType as never,
      },
    });
    await createSchemaMutation.mutateAsync({
      subject: subject.value,
      schema: form.schema,
      schemaType: form.schemaType as never,
    });
    ElMessage.success(`New version of ${subject.value} created`);
    router.push(
      `/clusters/${clusterName.value}/schemas/${encodeURIComponent(subject.value)}`
    );
  } catch (e) {
    ElMessage.error(
      `Failed to create new version: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    creating.value = false;
  }
}

</script>

<template>
  <div class="page-container">
    <div class="schema-form-header">
      <h2 class="page-title">{{ $t('schemas.editTitle', { name: subject }) }}</h2>
      <el-button text @click="router.back()">← Back</el-button>
    </div>

    <el-form label-position="top" class="schema-form">
      <el-form-item :label="$t('schemas.schemaType')">
        <el-select v-model="form.schemaType" style="width: 240px" disabled>
          <el-option label="AVRO" value="AVRO" />
          <el-option label="JSON" value="JSON" />
          <el-option label="PROTOBUF" value="PROTOBUF" />
        </el-select>
      </el-form-item>

      <el-form-item :label="$t('schemas.newVersionDef')">
        <el-input
          v-model="form.schema"
          type="textarea"
          :rows="16"
        />
      </el-form-item>

      <div class="schema-form__actions">
        <el-button :loading="checking" @click="checkCompatibility">
          Check compatibility
        </el-button>
        <el-tag v-if="checkResult" :type="checkResult === 'compatible' ? 'success' : 'danger'">
          {{ checkResult }}
        </el-tag>
        <el-button type="primary" :loading="creating" @click="submit">
          Create new version
        </el-button>
      </div>
    </el-form>
  </div>
</template>

<style scoped>
.schema-form-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.schema-form {
  max-width: 860px;
}
.schema-form__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>