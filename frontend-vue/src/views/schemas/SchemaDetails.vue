<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { schemasApiClient } from '@/api/client';
import { useLatestSchema, useSchemaVersions } from '@/composables/schemas';

const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));
const subject = computed(() => String(route.params.subject));

const latestQuery = useLatestSchema(clusterName, subject);
const versionsQuery = useSchemaVersions(clusterName, subject);
const versions = computed(() => versionsQuery.data.value || []);

const selectedVersion = ref<string | null>(null);
const currentSchema = computed(() => {
  if (selectedVersion.value === null) return latestQuery.data.value;
  return (
    versions.value.find((v) => v.version === selectedVersion.value) ||
    latestQuery.data.value
  );
});

async function deleteVersion(version: string) {
  await ElMessageBox.confirm(
    `Delete version ${version} of subject ${subject.value}?`,
    'Delete version',
    { type: 'warning' }
  );
  try {
    await schemasApiClient.deleteSchemaByVersion({
      clusterName: clusterName.value,
      subject: subject.value,
      version: Number(version),
    });
    ElMessage.success(`Version ${version} deleted`);
    versionsQuery.refetch();
  } catch (e) {
    ElMessage.error(
      `Failed to delete version: ${e instanceof Error ? e.message : String(e)}`
    );
  }
}

async function deleteSubject() {
  await ElMessageBox.confirm(
    `Delete subject ${subject.value} with all versions?`,
    'Delete subject',
    { type: 'warning' }
  );
  try {
    await schemasApiClient.deleteSchema({
      clusterName: clusterName.value,
      subject: subject.value,
    });
    ElMessage.success('Subject deleted');
    router.push(`/clusters/${clusterName.value}/schemas`);
  } catch (e) {
    ElMessage.error(
      `Failed to delete subject: ${e instanceof Error ? e.message : String(e)}`
    );
  }
}

function goTo(path: string) {
  router.push(
    `/clusters/${clusterName.value}/schemas/${encodeURIComponent(
      subject.value
    )}/${path}`
  );
}
</script>

<template>
  <div class="page-container">
    <div class="schema-header">
      <h2 class="page-title">Subject: {{ subject }}</h2>
      <div class="schema-header__actions">
        <el-button @click="goTo('edit')">Edit schema</el-button>
        <el-button @click="goTo('compare')">Compare versions</el-button>
        <el-button type="danger" @click="deleteSubject">Delete subject</el-button>
      </div>
    </div>

    <div class="schema-columns">
      <div class="schema-columns__versions">
        <h3 class="section-title">Versions</h3>
        <el-table
          :data="versions"
          v-loading="versionsQuery.isLoading.value"
          highlight-current-row
          @row-click="(row: { version?: string }) => (selectedVersion = row.version ?? null)"
        >
          <el-table-column prop="version" label="Version" width="110" />
          <el-table-column prop="id" label="ID" width="90" />
          <el-table-column label="Actions" width="120">
            <template #default="{ row }">
              <el-button size="small" text type="danger" @click.stop="deleteVersion(row.version)">
                Delete
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div class="schema-columns__content">
        <h3 class="section-title">Schema {{ selectedVersion === null ? '(latest)' : `(v${selectedVersion})` }}</h3>
        <el-descriptions :column="2" border size="small" class="schema-meta">
          <el-descriptions-item label="ID">{{ currentSchema?.id }}</el-descriptions-item>
          <el-descriptions-item label="Type">{{ currentSchema?.schemaType ?? 'AVRO' }}</el-descriptions-item>
          <el-descriptions-item label="Compatibility">
            {{ currentSchema?.compatibilityLevel ?? 'n/a' }}
          </el-descriptions-item>
          <el-descriptions-item label="Topic">{{ currentSchema?.topic ?? '—' }}</el-descriptions-item>
        </el-descriptions>
        <pre class="schema-content">{{ currentSchema?.schema ?? '' }}</pre>
      </div>
    </div>
  </div>
</template>

<style scoped>
.schema-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.schema-header__actions {
  display: flex;
  gap: 8px;
}
.schema-columns {
  display: grid;
  grid-template-columns: 320px 1fr;
  gap: 16px;
}
.schema-content {
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  padding: 12px;
  overflow: auto;
  max-height: 480px;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>