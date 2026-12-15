<script setup lang="ts">
import { useRoute } from 'vue-router';
import { computed } from 'vue';
import { useTopicAcls } from '@/composables/topics';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));
const topicName = computed(() => String(route.params.topicName));

const aclsQuery = useTopicAcls(clusterName, topicName);
const acls = computed(() => aclsQuery.data.value || []);
</script>

<template>
  <div class="page-container">
    <el-table :data="acls" v-loading="aclsQuery.isLoading.value">
      <el-table-column prop="principal" label="Principal" min-width="180" />
      <el-table-column prop="host" label="Host" min-width="140" />
      <el-table-column prop="operation" label="Operation" width="160" />
      <el-table-column prop="permission" label="Permission" width="140" />
      <el-table-column prop="resourceType" label="Resource type" width="160" />
      <el-table-column prop="resourceName" label="Resource name" min-width="160" />
      <el-table-column prop="namePatternType" label="Pattern type" width="160" />
    </el-table>
  </div>
</template>