<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useQuery } from '@tanstack/vue-query';
import { brokersApiClient } from '@/api/client';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));
const brokerId = computed(() => Number(route.params.brokerId));

const configsQuery = useQuery({
  queryKey: ['broker-configs', clusterName, brokerId],
  queryFn: () =>
    brokersApiClient.getBrokerConfig({
      clusterName: clusterName.value,
      id: brokerId.value,
    }),
});

interface BrokerConfigEntry {
  name?: string;
  value?: string;
  source?: string;
  isSensitive?: boolean;
  isReadOnly?: boolean;
  defaultValue?: string;
}

const configs = computed<BrokerConfigEntry[]>(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = configsQuery.data.value as any;
  if (Array.isArray(data)) return data;
  return data?.configs || [];
});

const editValues = ref<Record<string, string>>({});
const savingName = ref('');

async function save(name: string) {
  savingName.value = name;
  try {
    await brokersApiClient.updateBrokerConfigByName({
      clusterName: clusterName.value,
      id: brokerId.value,
      name,
      brokerConfigItem: { value: editValues.value[name] },
    });
    delete editValues.value[name];
    ElMessage.success(`Config ${name} updated`);
    configsQuery.refetch();
  } catch (e) {
    ElMessage.error(
      `Failed to update config: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    savingName.value = '';
  }
}
</script>

<template>
  <div class="page-container">
    <el-table :data="configs" v-loading="configsQuery.isLoading.value">
      <el-table-column prop="name" :label="$t('brokers.configName')" min-width="220" />
      <el-table-column :label="$t('common.value')" min-width="220">
        <template #default="{ row }">
          <el-input
            v-if="editValues[row.name] !== undefined"
            v-model="editValues[row.name]"
            size="small"
          />
          <span v-else>{{ row.isSensitive ? '••••••' : (row.value ?? '—') }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="source" :label="$t('brokers.source')" width="180" />
      <el-table-column :label="$t('common.actions')" width="160">
        <template #default="{ row }">
          <el-button
            v-if="editValues[row.name] === undefined"
            size="small"
            :disabled="row.isReadOnly || row.isSensitive"
            @click="editValues[row.name] = row.value ?? ''"
          >
            Edit
          </el-button>
          <el-button
            v-else
            size="small"
            type="primary"
            :loading="savingName === row.name"
            @click="save(row.name)"
          >
            Save
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>