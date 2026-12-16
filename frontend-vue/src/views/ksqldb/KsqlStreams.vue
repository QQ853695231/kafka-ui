<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useKsqlStreams } from '@/composables/ksqlDb';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));

const streamsQuery = useKsqlStreams(clusterName);
const streams = computed(() => (streamsQuery.data.value as unknown as Record<string, unknown>[]) || []);
</script>

<template>
  <div class="page-container">
    <el-table :data="streams" v-loading="streamsQuery.isLoading.value">
      <el-table-column prop="name" :label="$t('ksql.streamName')" min-width="180" />
      <el-table-column prop="topic" :label="$t('ksql.kafkaTopic')" min-width="160" />
      <el-table-column prop="keyFormat" :label="$t('ksql.keyFormat')" width="120" />
      <el-table-column prop="valueFormat" :label="$t('topics.messages.valueFormat')" width="120" />
    </el-table>
  </div>
</template>