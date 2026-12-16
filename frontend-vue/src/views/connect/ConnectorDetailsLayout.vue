<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));
const connectName = computed(() => String(route.params.connectName));
const connectorName = computed(() => String(route.params.connectorName));

const activeTab = computed(() => {
  if (route.path.endsWith('edit')) return 'edit';
  if (route.path.endsWith('tasks')) return 'tasks';
  if (route.path.endsWith('topics')) return 'topics';
  return 'config';
});

function onTabClick(pane: { paneName?: number | string }) {
  const name = String(pane.paneName || 'config');
  router.push(
    `/clusters/${clusterName.value}/connects/${encodeURIComponent(
      connectName.value
    )}/connectors/${encodeURIComponent(connectorName.value)}/${name}`
  );
}
</script>

<template>
  <div class="page-container">
    <div class="connector-header">
      <h2 class="page-title">Connector: {{ connectorName }}</h2>
      <el-button text @click="router.back()">← Back</el-button>
    </div>

    <el-tabs :model-value="activeTab" @tab-click="onTabClick">
      <el-tab-pane name="config" :label="$t('connect.config')" />
      <el-tab-pane name="edit" :label="$t('topics.tabs.edit')" />
      <el-tab-pane name="tasks" :label="$t('connect.tasks')" />
      <el-tab-pane name="topics" :label="$t('nav.topics')" />
    </el-tabs>

    <router-view />
  </div>
</template>

<style scoped>
.connector-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>