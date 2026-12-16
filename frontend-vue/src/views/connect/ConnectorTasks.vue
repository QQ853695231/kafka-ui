<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { kafkaConnectApiClient } from '@/api/client';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));
const { t } = useI18n();
const connectName = computed(() => String(route.params.connectName));
const connectorName = computed(() => String(route.params.connectorName));

const tasksQuery = useQuery({
  queryKey: ['connector-tasks', clusterName, connectName, connectorName],
  queryFn: () =>
    kafkaConnectApiClient.getConnectorTasks({
      clusterName: clusterName.value,
      connectName: connectName.value,
      connectorName: connectorName.value,
    }),
  refetchInterval: 5000,
});

const tasks = computed(
  () =>
    (tasksQuery.data.value as unknown as Record<string, unknown>[]) || []
);
const restartingId = ref('');

async function restartTask(taskId: number) {
  restartingId.value = String(taskId);
  try {
    await kafkaConnectApiClient.restartConnectorTask({
      clusterName: clusterName.value,
      connectName: connectName.value,
      connectorName: connectorName.value,
      taskId,
    });
    ElMessage.success(t('connect.taskRestartRequested'));
    tasksQuery.refetch();
  } catch (e) {
    ElMessage.error(
      `Failed to restart task: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    restartingId.value = '';
  }
}
</script>

<template>
  <div class="page-container">
    <el-table :data="tasks" v-loading="tasksQuery.isLoading.value">
      <el-table-column :label="$t('connect.workerId')" min-width="180">
        <template #default="{ row }">{{ row.workerId ?? row.id?.worker }}</template>
      </el-table-column>
      <el-table-column :label="$t('connect.taskId')" width="110">
        <template #default="{ row }">{{ row.id?.task ?? row.taskId }}</template>
      </el-table-column>
      <el-table-column :label="$t('consumers.state')" width="140">
        <template #default="{ row }">
          <el-tag size="small" :type="row.status?.state === 'RUNNING' ? 'success' : 'danger'">
            {{ row.status?.state ?? 'n/a' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column :label="$t('connect.trace')" min-width="260">
        <template #default="{ row }">{{ row.status?.trace || '—' }}</template>
      </el-table-column>
      <el-table-column :label="$t('common.actions')" width="140">
        <template #default="{ row }">
          <el-button
            size="small"
            :loading="restartingId === String(row.id?.task ?? row.taskId ?? '')"
            @click="restartTask(Number(row.id?.task ?? row.taskId ?? 0))"
          >
            Restart
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>