<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useQuery } from '@tanstack/vue-query';
import { kafkaConnectApiClient } from '@/api/client';

const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));
const connectName = computed(
  () => String(route.params.connectName || route.query.connect || '')
);

const pluginsQuery = useQuery({
  queryKey: ['connector-plugins', clusterName, connectName],
  queryFn: () =>
    kafkaConnectApiClient.getConnectorPlugins({
      clusterName: clusterName.value,
      connectName: connectName.value,
    }),
});

const plugins = computed(
  () => (pluginsQuery.data.value as unknown as unknown[]) || []
);

const form = reactive({
  pluginClass: '',
  name: '',
  configJson: '{\n  "connector.class": "",\n  "tasks.max": "1"\n}',
});

const searchText = ref('');
interface ConnectorPluginRow {
  label: string;
}
const filteredPlugins = computed<ConnectorPluginRow[]>(() =>
  (plugins.value as { _class?: string }[])
    .filter((p) => p._class)
    .map((p) => ({ label: p._class as string }))
    .filter(
      (p) =>
        !searchText.value ||
        p.label.toLowerCase().includes(searchText.value.toLowerCase())
    )
);

const validating = ref(false);
const validation = ref<string>('');

async function validate() {
  validating.value = true;
  try {
    let config: Record<string, unknown> = {};
    try {
      config = JSON.parse(form.configJson);
    } catch {
      ElMessage.error('Connector config is not valid JSON');
      return;
    }
    const result = await kafkaConnectApiClient.validateConnectorPluginConfig({
      clusterName: clusterName.value,
      connectName: connectName.value,
      pluginName: form.pluginClass,
      requestBody: config,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const errors = (result as any)?.value?.errors?.filter(Boolean) || [];
    validation.value = errors.length
      ? `${errors.length} validation error(s)`
      : 'Configuration is valid';
    ElMessage.info(validation.value);
  } catch (e) {
    ElMessage.error(
      `Validation failed: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    validating.value = false;
  }
}

const creating = ref(false);

async function submit() {
  creating.value = true;
  try {
    const config = JSON.parse(form.configJson);
    await kafkaConnectApiClient.createConnector({
      clusterName: clusterName.value,
      connectName: connectName.value,
      newConnector: {
        name: form.name,
        config,
      },
    });
    ElMessage.success(`Connector ${form.name} created`);
    router.push(
      `/clusters/${clusterName.value}/connects/${encodeURIComponent(connectName.value)}/connectors/${encodeURIComponent(form.name)}`
    );
  } catch (e) {
    ElMessage.error(
      `Failed to create connector: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    creating.value = false;
  }
}
</script>

<template>
  <div class="page-container">
    <h2 class="page-title">Create new connector</h2>

    <el-form label-position="top" class="connector-form">
      <el-form-item label="Plugin">
        <el-select
          v-model="form.pluginClass"
          filterable
          placeholder="Select connector plugin"
          style="width: 100%"
        >
          <el-option
            v-for="plugin in filteredPlugins"
            :key="plugin.label"
            :label="plugin.label"
            :value="plugin.label"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="Connector name" required>
        <el-input v-model="form.name" placeholder="Connector name" />
      </el-form-item>

      <el-form-item label="Connector config (JSON)" required>
        <el-input
          v-model="form.configJson"
          type="textarea"
          :rows="14"
          placeholder='{ "connector.class": "..." }'
        />
      </el-form-item>

      <div class="connector-form__actions">
        <el-button :loading="validating" @click="validate">Validate config</el-button>
        <el-tag v-if="validation" :type="validation.includes('valid') ? 'success' : 'danger'" type-fix="">
          {{ validation }}
        </el-tag>
        <el-button type="primary" :loading="creating" @click="submit">
          Create connector
        </el-button>
      </div>
    </el-form>
  </div>
</template>

<style scoped>
.connector-form {
  max-width: 860px;
}
.connector-form__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>