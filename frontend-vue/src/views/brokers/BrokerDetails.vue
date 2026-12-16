<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));
const brokerId = computed(() => String(route.params.brokerId));

const activeTab = computed(() => {
  if (route.path.endsWith('metrics')) return 'metrics';
  if (route.path.endsWith('configs')) return 'configs';
  return 'configs';
});

function onTabClick(pane: { paneName?: number | string }) {
  const name = pane.paneName;
  if (name === 'metrics') {
    router.push(`/clusters/${clusterName.value}/brokers/${brokerId.value}/metrics`);
  } else {
    router.push(`/clusters/${clusterName.value}/brokers/${brokerId.value}/configs`);
  }
}
</script>

<template>
  <div class="page-container">
    <div class="broker-header">
      <h2 class="page-title">Broker {{ brokerId }}</h2>
      <el-button text @click="router.push(`/clusters/${clusterName}/brokers`)">
        ← Brokers
      </el-button>
    </div>

    <el-tabs :model-value="activeTab" @tab-click="onTabClick">
      <el-tab-pane name="configs" :label="$t('brokers.configs')" />
      <el-tab-pane name="metrics" :label="$t('brokers.metrics')" />
    </el-tabs>

    <router-view />
  </div>
</template>

<style scoped>
.broker-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>