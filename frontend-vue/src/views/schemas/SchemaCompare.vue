<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { schemasApiClient } from '@/api/client';
import { useSchemaVersions } from '@/composables/schemas';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));
const subject = computed(() => String(route.params.subject));

const versionsQuery = useSchemaVersions(clusterName, subject);
const versions = computed(() => versionsQuery.data.value || []);

const leftVersion = ref<string | null>(null);
const rightVersion = ref<string | null>(null);

const leftSchema = computed(
  () => versions.value.find((v) => v.version === leftVersion.value)?.schema ?? ''
);
const rightSchema = computed(
  () => versions.value.find((v) => v.version === rightVersion.value)?.schema ?? ''
);

const diffRows = computed(() => {
  const leftLines = leftSchema.value.split('\n');
  const rightLines = rightSchema.value.split('\n');
  const max = Math.max(leftLines.length, rightLines.length);
  const rows: { left?: string; right?: string; changed?: boolean }[] = [];
  for (let i = 0; i < max; i += 1) {
    const left = leftLines[i];
    const right = rightLines[i];
    rows.push({ left, right, changed: left !== right });
  }
  return rows.filter((r) => r.left !== undefined || r.right !== undefined);
});
</script>

<template>
  <div class="page-container">
    <h2 class="page-title">Compare versions: {{ subject }}</h2>

    <div class="compare-selectors">
      <el-select v-model="leftVersion" :placeholder="$t('schemas.leftVersion')" style="width: 200px">
        <el-option
          v-for="v in versions"
          :key="v.version"
          :label="`Version ${v.version}`"
          :value="v.version"
        />
      </el-select>
      <el-select v-model="rightVersion" :placeholder="$t('schemas.rightVersion')" style="width: 200px">
        <el-option
          v-for="v in versions"
          :key="v.version"
          :label="`Version ${v.version}`"
          :value="v.version"
        />
      </el-select>
    </div>

    <el-table v-if="leftVersion !== null && rightVersion !== null" :data="diffRows" size="small" class="compare-table">
      <el-table-column :label="$t('schemas.left')" min-width="380">
        <template #default="{ row }">
          <pre :class="{ 'diff-changed': row.changed }">{{ row.left ?? '' }}</pre>
        </template>
      </el-table-column>
      <el-table-column :label="$t('schemas.right')" min-width="380">
        <template #default="{ row }">
          <pre :class="{ 'diff-changed': row.changed }">{{ row.right ?? '' }}</pre>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<style scoped>
.compare-selectors {
  display: flex;
  gap: 12px;
  margin-bottom: 12px;
}
.compare-table pre {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
}
.diff-changed {
  background: var(--el-color-warning-light-9);
}
</style>