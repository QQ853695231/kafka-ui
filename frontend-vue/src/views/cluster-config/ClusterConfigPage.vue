<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { appConfigApiClient } from '@/api/client';
import ClusterConfigForm from '@/widgets/ClusterConfigForm/index.vue';
import type { ClusterConfigFormModel } from '@/widgets/ClusterConfigForm/types';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));

const configQuery = useQuery({
  queryKey: ['app', 'config'],
  queryFn: () => appConfigApiClient.getCurrentConfig(),
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const clusterConfig = ref<Record<string, any> | null>(null);
const loaded = ref(false);

async function loadCluster() {
  await configQuery.suspense?.().catch(() => undefined);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cfg = configQuery.data.value as any;
  const clusters = cfg?.properties?.kafka?.clusters || [];
  const found = clusters.find((c: Record<string, unknown>) => c.name === clusterName.value);
  clusterConfig.value = found || null;
  loaded.value = true;
}

const initialValues = computed(() => {
  const c = clusterConfig.value;
  if (!c) return undefined;
  const bootstrapServers = String(c.bootstrapServers || '')
    .split(',')
    .filter(Boolean)
    .map((entry: string) => {
      const separator = entry.lastIndexOf(':');
      return {
        host: separator > 0 ? entry.slice(0, separator) : entry,
        port: separator > 0 ? entry.slice(separator + 1) : '',
      };
    });

  const values: Partial<ClusterConfigFormModel> = {
    name: c.name,
    readOnly: Boolean(c.readOnly),
    bootstrapServers: bootstrapServers.length ? bootstrapServers : [{ host: '', port: '' }],
  };

  if (c.schemaRegistry) {
    values.schemaRegistry = {
      isActive: 'true',
      url: String(c.schemaRegistry),
      isAuth: Boolean(c.schemaRegistryAuth),
      username: c.schemaRegistryAuth?.username,
      password: c.schemaRegistryAuth?.password,
    };
  }
  if (c.ksqldbServer) {
    values.ksql = {
      isActive: 'true',
      url: String(c.ksqldbServer),
      isAuth: Boolean(c.ksqldbServerAuth),
      username: c.ksqldbServerAuth?.username,
      password: c.ksqldbServerAuth?.password,
    };
  }
  if (c.kafkaConnect?.length) {
    values.kafkaConnect = c.kafkaConnect.map(
      (kc: { name: string; address: string; username?: string; password?: string }) => ({
        name: kc.name,
        address: kc.address,
        isAuth: Boolean(kc.username),
        username: kc.username,
        password: kc.password,
      })
    );
  }
  return values;
});

watch(clusterName, () => void loadCluster(), { immediate: true });
</script>

<template>
  <div class="page-container">
    <h2 class="page-title">Cluster config: {{ clusterName }}</h2>
    <div v-if="!loaded" v-loading="true" class="config-loading" />
    <ClusterConfigForm
      v-else-if="clusterConfig"
      :key="clusterName"
      has-custom-config
      :initial-values="initialValues"
    />
    <el-empty v-else description="Cluster not found in the current configuration" />
  </div>
</template>

<style scoped>
.page-title {
  margin: 0 0 12px;
}
.config-loading {
  min-height: 200px;
}
</style>