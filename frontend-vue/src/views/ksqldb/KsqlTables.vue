<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useKsqlTables } from '@/composables/ksqlDb';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));

const tablesQuery = useKsqlTables(clusterName);
const tables = computed(() => (tablesQuery.data.value as unknown as Record<string, unknown>[]) || []);
</script>

<template>
  <div class="page-container">
    <el-table :data="tables" v-loading="tablesQuery.isLoading.value">
      <el-table-column prop="name" :label="$t('ksql.tableName')" min-width="180" />
      <el-table-column prop="topic" :label="$t('ksql.kafkaTopic')" min-width="160" />
      <el-table-column prop="keyFormat" :label="$t('ksql.keyFormat')" width="120" />
      <el-table-column prop="valueFormat" :label="$t('topics.messages.valueFormat')" width="120" />
      <el-table-column prop="isWindowed" :label="$t('ksql.windowed')" width="120" />
    </el-table>
  </div>
</template>