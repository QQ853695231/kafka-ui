<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { kafkaConnectApiClient } from '@/api/client';

const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));
const connectName = computed(() => String(route.params.connectName));
const connectorName = computed(() => String(route.params.connectorName));
const { t } = useI18n();

const connectorQuery = useQuery({
  queryKey: ['connector', clusterName, connectName, connectorName],
  queryFn: () =>
    kafkaConnectApiClient.getConnector({
      clusterName: clusterName.value,
      connectName: connectName.value,
      connectorName: connectorName.value,
    }),
  refetchInterval: 5000,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const connector = computed(() => connectorQuery.data.value as any);

const editingName = ref('');
const editingValue = ref('');
const saving = ref(false);

function editConfig(name: string, value: string) {
  editingName.value = name;
  editingValue.value = value;
}

async function saveConfig() {
  saving.value = true;
  try {
    const config: Record<string, unknown> = {
      ...connector.value?.config,
      [editingName.value]: editingValue.value,
    };
    await kafkaConnectApiClient.setConnectorConfig({
      clusterName: clusterName.value,
      connectName: connectName.value,
      connectorName: connectorName.value,
      requestBody: config,
    });
    editingName.value = '';
    ElMessage.success(t('connect.configUpdated'));
    connectorQuery.refetch();
  } catch (e) {
    ElMessage.error(
      `Failed to update config: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    saving.value = false;
  }
}

async function errorBodyText(e: unknown): Promise<string> {
  try {
    const body = await (e as Response).clone().json();
    return body?.message ?? JSON.stringify(body).slice(0, 200);
  } catch {
    return String(e);
  }
}

async function runAction(action: 'restart' | 'pause' | 'resume') {
  try {
    await kafkaConnectApiClient.updateConnectorState({
      clusterName: clusterName.value,
      connectName: connectName.value,
      connectorName: connectorName.value,
      // backend enum is uppercase (RESTART/PAUSE/RESUME)
      action: action.toUpperCase() as never,
    });
    ElMessage.success(`Action ${action} executed`);
    connectorQuery.refetch();
  } catch (e) {
    ElMessage.error(
      `Failed to run action: ${e instanceof Error ? e.message : await errorBodyText(e)}`
    );
  }
}

async function deleteConnector() {
  await ElMessageBox.confirm(
    t('connect.deleteConfirm', { name: connectorName.value }),
    `${t('common.delete')} ${t('connect.connector')}`,
    { type: 'warning', confirmButtonText: t('common.ok'), cancelButtonText: t('common.cancel') }
  );
  await kafkaConnectApiClient.deleteConnector({
    clusterName: clusterName.value,
    connectName: connectName.value,
    connectorName: connectorName.value,
  });
  ElMessage.success(t('connect.connectorDeleted'));
  router.push(`/clusters/${clusterName.value}/kafka-connect`);
}

const configRows = computed(() =>
  Object.entries(connector.value?.config || {}).map(([name, value]) => ({
    name,
    value,
  }))
);
</script>

<template>
  <div class="page-container">
    <div class="config-actions">
      <el-button @click="runAction('restart')">{{ $t('connect.restart') }}</el-button>
      <el-button @click="runAction('pause')">{{ $t('connect.pause') }}</el-button>
      <el-button @click="runAction('resume')">{{ $t('connect.resume') }}</el-button>
      <el-button type="danger" @click="deleteConnector">{{ $t('common.delete') }}</el-button>
    </div>

    <el-table :data="configRows" v-loading="connectorQuery.isLoading.value">
      <el-table-column prop="name" :label="$t('topics.settings.configName')" min-width="220" />
      <el-table-column :label="$t('common.value')" min-width="300">
        <template #default="{ row }">
          <span v-if="editingName !== row.name">{{ row.value }}</span>
          <el-input v-else v-model="editingValue" size="small" />
        </template>
      </el-table-column>
      <el-table-column :label="$t('common.actions')" width="140">
        <template #default="{ row }">
          <el-button
            v-if="editingName !== row.name"
            size="small"
            text
            @click="editConfig(row.name, String(row.value ?? ''))"
          >
            Edit
          </el-button>
          <el-button
            v-else
            size="small"
            type="primary"
            :loading="saving"
            @click="saveConfig"
          >
            Save
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<style scoped>
.config-actions {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}
</style>