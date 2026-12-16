<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { kafkaConnectApiClient } from '@/api/client';

const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));
const { t } = useI18n();
const connectName = computed(() => String(route.params.connectName));
const connectorName = computed(() => String(route.params.connectorName));

const configJson = ref('');

const connectorQuery = useQuery({
  queryKey: ['connector-config', clusterName, connectName, connectorName],
  queryFn: () =>
    kafkaConnectApiClient.getConnectorConfig({
      clusterName: clusterName.value,
      connectName: connectName.value,
      connectorName: connectorName.value,
    }),
});

const config = computed(() => connectorQuery.data.value || {});

const saving = ref(false);

async function save() {
  saving.value = true;
  try {
    const parsed = JSON.parse(configJson.value);
    await kafkaConnectApiClient.setConnectorConfig({
      clusterName: clusterName.value,
      connectName: connectName.value,
      connectorName: connectorName.value,
      requestBody: parsed,
    });
    ElMessage.success(t('connect.configUpdated'));
    router.push(
      `/clusters/${clusterName.value}/connects/${encodeURIComponent(
        connectName.value
      )}/connectors/${encodeURIComponent(connectorName.value)}/config`
    );
  } catch (e) {
    ElMessage.error(
      `Failed to update config: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    saving.value = false;
  }
}

function loadCurrent() {
  if (configJson.value === '' && config.value) {
    configJson.value = JSON.stringify(config.value, null, 2);
  }
}

void loadCurrent;
</script>

<template>
  <div class="page-container">
    <el-form label-position="top">
      <el-form-item :label="$t('connect.configJson')">
        <el-input
          v-model="configJson"
          type="textarea"
          :rows="18"
          :placeholder="JSON.stringify(config, null, 2).slice(0, 200)"
          @focus="loadCurrent"
        />
      </el-form-item>
      <div class="edit-actions">
        <el-button @click="loadCurrent">{{ $t('connect.loadCurrent') }}</el-button>
        <el-button type="primary" :loading="saving" @click="save">{{ $t('common.save') }}</el-button>
      </div>
    </el-form>
  </div>
</template>

<style scoped>
.edit-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
</style>