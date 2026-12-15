<script setup lang="ts">
import { useRoute } from 'vue-router';
import { computed } from 'vue';
import { useTopicConnectors } from '@/composables/topics';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));
const topicName = computed(() => String(route.params.topicName));

const connectorsQuery = useTopicConnectors(clusterName, topicName);
const connectors = computed(() => connectorsQuery.data.value || []);
</script>

<template>
  <div class="page-container">
    <el-table :data="connectors" v-loading="connectorsQuery.isLoading.value">
      <el-table-column prop="connect" label="Connect" min-width="160" />
      <el-table-column prop="name" label="Connector" min-width="200" />
      <el-table-column prop="connectorClass" label="Class" min-width="220" />
      <el-table-column label="Topics" min-width="180">
        <template #default="{ row }">{{ row.topics?.join(', ') }}</template>
      </el-table-column>
      <el-table-column label="Status" width="140">
        <template #default="{ row }">
          <el-tag size="small" :type="row.status === 'RUNNING' ? 'success' : 'danger'">
            {{ row.status ?? 'n/a' }}
          </el-tag>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>