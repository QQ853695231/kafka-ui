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
      <el-table-column prop="principal" :label="$t('acl.principal')" min-width="180" />
      <el-table-column prop="host" :label="$t('common.host')" min-width="140" />
      <el-table-column prop="operation" :label="$t('acl.operation')" width="160" />
      <el-table-column prop="permission" :label="$t('acl.permission')" width="140" />
      <el-table-column prop="resourceType" :label="$t('acl.resourceType')" width="160" />
      <el-table-column prop="resourceName" :label="$t('acl.resourceName')" min-width="160" />
      <el-table-column prop="namePatternType" :label="$t('acl.pattern')" width="160" />
    </el-table>
  </div>
</template>