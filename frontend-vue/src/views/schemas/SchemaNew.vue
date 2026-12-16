<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useI18n } from 'vue-i18n';
import { schemasApiClient } from '@/api/client';
import { useCreateSchema } from '@/composables/schemas';

const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));

const form = reactive({
  subject: '',
  schemaType: 'AVRO',
  schema: '',
});

const creating = ref(false);
const checking = ref(false);
const { t } = useI18n();
const checkResult = ref<string>('');

const createSchema = useCreateSchema(clusterName);

async function checkCompatibility() {
  if (!form.subject || !form.schema) {
    ElMessage.warning(t('schemas.validationRequired'));
    return;
  }
  checking.value = true;
  try {
    const response = await schemasApiClient.checkSchemaCompatibility({
      clusterName: clusterName.value,
      subject: form.subject,
      newSchemaSubject: {
        subject: form.subject,
        schema: form.schema,
        schemaType: form.schemaType as never,
      },
    });
    const compatible = (response as unknown as { isCompatible?: boolean }).isCompatible;
    checkResult.value = compatible ? 'compatible' : 'incompatible';
    ElMessage.info(
      compatible ? t('schemas.compatibleMsg') : t('schemas.incompatibleMsg')
    );
  } catch (e) {
    checkResult.value = 'error';
    ElMessage.error(
      t('schemas.validationFailed', { msg: e instanceof Error ? e.message : String(e) })
    );
  } finally {
    checking.value = false;
  }
}

async function submit() {
  creating.value = true;
  try {
    await createSchema.mutateAsync({
      subject: form.subject,
      schema: form.schema,
      schemaType: form.schemaType as never,
    });
    ElMessage.success(t('schemas.createdNamed', { name: form.subject }));
    router.push(
      `/clusters/${clusterName.value}/schemas/${encodeURIComponent(form.subject)}`
    );
  } catch (e) {
    ElMessage.error(
      t('schemas.createFailed', { msg: e instanceof Error ? e.message : String(e) })
    );
  } finally {
    creating.value = false;
  }
}
</script>

<template>
  <div class="page-container">
    <div class="schema-form-header">
      <h2 class="page-title">{{ $t('schemas.newSchema') }}</h2>
      <el-button text @click="router.push(`/clusters/${clusterName}/schemas`)">
        ← Back to Schemas
      </el-button>
    </div>

    <el-form label-position="top" class="schema-form">
      <el-form-item :label="$t('schemas.subject')" required>
        <el-input v-model="form.subject" :placeholder="$t('schemas.subjectName')" />
      </el-form-item>

      <el-form-item :label="$t('schemas.schemaType')" required>
        <el-select v-model="form.schemaType" style="width: 240px">
          <el-option label="AVRO" value="AVRO" />
          <el-option label="JSON" value="JSON" />
          <el-option label="PROTOBUF" value="PROTOBUF" />
        </el-select>
      </el-form-item>

      <el-form-item :label="$t('schemas.schema')" required>
        <el-input
          v-model="form.schema"
          type="textarea"
          :rows="16"
          :placeholder="$t('schemas.pasteSchema')"
        />
      </el-form-item>

      <div class="schema-form__actions">
        <el-button :loading="checking" @click="checkCompatibility">
          {{ $t('schemas.checkCompatibility') }}
        </el-button>
        <el-tag v-if="checkResult" :type="checkResult === 'compatible' ? 'success' : 'danger'">
          {{ checkResult }}
        </el-tag>
        <el-button type="primary" :loading="creating" @click="submit">
          {{ $t('schemas.create') }}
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