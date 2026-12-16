<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useExecuteKsql, useOpenKsqlResponsePipe } from '@/composables/ksqlDb';
import { useI18n } from 'vue-i18n';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));

const statement = ref('');
const executing = ref(false);
const results = ref<Record<string, unknown>[]>([]);
const columns = ref<string[]>([]);

const { t } = useI18n();
const executeKsql = useExecuteKsql(clusterName);
const openPipe = useOpenKsqlResponsePipe(clusterName);

interface KsqlResponseRow {
  table?: Record<string, unknown>;
  header?: Record<string, unknown>;
  properties?: Record<string, unknown>;
  error?: { errorCode?: number; message?: string; stackTrace?: string };
  finalMessage?: string;
}

async function execute() {
  if (!statement.value.trim()) return;
  executing.value = true;
  results.value = [];
  columns.value = [];
  try {
    const response = await executeKsql.mutateAsync(statement.value);
    const pipeId = (response as unknown as { pipeId?: string }).pipeId;
    if (!pipeId) {
      ElMessage.error(t('ksql.noPipe'));
      return;
    }
    const pipeResponse = await openPipe.mutateAsync(pipeId);
    const body = JSON.stringify(pipeResponse);
    // Pipe responses can be SSE-style lines or a JSON array of rows
    let rows: KsqlResponseRow[] = [];
    try {
      const parsed = JSON.parse(body);
      rows = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      rows = body
        .split('\n')
        .filter((line) => line.trim().startsWith('{'))
        .map((line) => JSON.parse(line));
    }

    for (const row of rows) {
      if (row.error?.message) {
        ElMessage.error(row.error.message);
        continue;
      }
      const data = (row.table ?? row.header ?? row.properties) as
        | Record<string, unknown>
        | undefined;
      if (data) {
        const keys = Object.keys(data);
        if (columns.value.length === 0) columns.value = keys;
        results.value.push(data);
      }
    }
  } catch (e) {
    ElMessage.error(
      `Failed to execute ksql: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    executing.value = false;
  }
}

const sampleStatements = [
  'show topics;',
  'show tables;',
  'show streams;',
  'SELECT * FROM my_topic EMIT CHANGES LIMIT 5;',
];
</script>

<template>
  <div class="page-container">
    <el-form label-position="top">
      <el-form-item :label="$t('ksql.statement')">
        <el-input
          v-model="statement"
          type="textarea"
          :rows="6"
          :placeholder="$t('ksql.placeholder')"
        />
      </el-form-item>
      <div class="ksql-toolbar">
        <el-button type="primary" :loading="executing" @click="execute">
          {{ $t('ksql.execute') }}
        </el-button>
        <el-button
          v-for="sample in sampleStatements"
          :key="sample"
          text
          size="small"
          @click="statement = sample"
        >
          {{ sample }}
        </el-button>
      </div>
    </el-form>

    <el-table v-if="columns.length" :data="results" class="ksql-results" max-height="480">
      <el-table-column
        v-for="column in columns"
        :key="column"
        :label="column"
        min-width="160"
      >
        <template #default="{ row }">{{ row[column] }}</template>
      </el-table-column>
    </el-table>
  </div>
</template>

<style scoped>
.ksql-toolbar {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.ksql-results {
  margin-top: 12px;
}
</style>