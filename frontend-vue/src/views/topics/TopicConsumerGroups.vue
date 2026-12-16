<script setup lang="ts">
import { useRoute } from 'vue-router';
import { computed } from 'vue';
import { useTopicConsumerGroups } from '@/composables/consumerGroups';
import { formatNumber } from '@/lib/format';

const route = useRoute();
const clusterName = computed(() => String(route.params.clusterName));
const topicName = computed(() => String(route.params.topicName));

const groupsQuery = useTopicConsumerGroups(clusterName, topicName);
const groups = computed(() => groupsQuery.data.value || []);
</script>

<template>
  <div class="page-container">
    <el-table :data="groups" v-loading="groupsQuery.isLoading.value">
      <el-table-column prop="groupId" :label="$t('consumers.groupId')" min-width="220" />
      <el-table-column :label="$t('consumers.state')" width="160">
        <template #default="{ row }">
          <el-tag size="small" :type="row.state === 'STABLE' ? 'success' : 'info'">
            {{ row.state }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column :label="$t('consumers.members')" width="120">
        <template #default="{ row }">{{ row.members ?? 0 }}</template>
      </el-table-column>
      <el-table-column :label="$t('consumers.totalLag')" min-width="140">
        <template #default="{ row }">{{ formatNumber(row.consumerLag) }}</template>
      </el-table-column>
    </el-table>
  </div>
</template>