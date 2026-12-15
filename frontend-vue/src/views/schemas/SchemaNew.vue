<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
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
const checkResult = ref<string>('');

const createSchema = useCreateSchema(clusterName);

async function checkCompatibility() {
  if (!form.subject || !form.schema) {
    ElMessage.warning('Subject and schema are required for validation');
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
      compatible ? 'Schema is compatible' : 'Schema is NOT compatible'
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
    await createSchema.mutateAsync({
      subject: form.subject,
      schema: form.schema,
      schemaType: form.schemaType as never,
    });
    ElMessage.success(`Schema ${form.subject} created`);
    router.push(
      `/clusters/${clusterName.value}/schemas/${encodeURIComponent(form.subject)}`
    );
  } catch (e) {
    ElMessage.error(
      `Failed to create schema: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    creating.value = false;
  }
}
</script>

<template>
  <div class="page-container">
    <div class="schema-form-header">
      <h2 class="page-title">Create a new schema</h2>
      <el-button text @click="router.push(`/clusters/${clusterName}/schemas`)">
        ← Back to Schemas
      </el-button>
    </div>

    <el-form label-position="top" class="schema-form">
      <el-form-item label="Subject" required>
        <el-input v-model="form.subject" placeholder="Subject name" />
      </el-form-item>

      <el-form-item label="Schema type" required>
        <el-select v-model="form.schemaType" style="width: 240px">
          <el-option label="AVRO" value="AVRO" />
          <el-option label="JSON" value="JSON" />
          <el-option label="PROTOBUF" value="PROTOBUF" />
        </el-select>
      </el-form-item>

      <el-form-item label="Schema definition" required>
        <el-input
          v-model="form.schema"
          type="textarea"
          :rows="16"
          placeholder="Paste schema definition (JSON)"
        />
      </el-form-item>

      <div class="schema-form__actions">
        <el-button :loading="checking" @click="checkCompatibility">
          Validate schema
        </el-button>
        <el-tag v-if="checkResult" :type="checkResult === 'compatible' ? 'success' : 'danger'">
          {{ checkResult }}
        </el-tag>
        <el-button type="primary" :loading="creating" @click="submit">
          Create schema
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