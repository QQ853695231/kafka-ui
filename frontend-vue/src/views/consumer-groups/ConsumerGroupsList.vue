<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useConsumerGroupsPage } from '@/composables/consumerGroups';
import { formatNumber } from '@/lib/format';

const route = useRoute();
const router = useRouter();

const clusterName = computed(() => String(route.params.clusterName));

const searchInput = ref(String(route.query.q || ''));
const page = ref(Number(route.query.page) || 1);
const perPage = ref(Number(route.query.perPage) || 25);
const stateFilter = ref(String(route.query.state || ''));

const params = computed(() => ({
  clusterName: clusterName.value,
  page: page.value,
  perPage: perPage.value,
  search: searchInput.value || undefined,
  state: stateFilter.value || undefined,
}));

const groupsQuery = useConsumerGroupsPage(params);
const groups = computed(() => groupsQuery.data.value?.consumerGroups || []);
const pageCount = computed(() => groupsQuery.data.value?.pageCount || 0);

watch(searchInput, () => {
  page.value = 1;
});

function openGroup(groupId: string) {
  router.push(
    `/clusters/${clusterName.value}/consumer-groups/${encodeURIComponent(groupId)}`
  );
}
</script>

<template>
  <div class="page-container">
    <div class="cg-toolbar">
      <el-input
        v-model="searchInput"
        :placeholder="$t('consumers.searchByGroupId')"
        clearable
        class="cg-search"
      />
      <el-select
        v-model="stateFilter"
        :placeholder="$t('consumers.stateFilter')"
        clearable
        style="width: 180px"
      >
        <el-option :label="$t('consumers.states.stable')" value="STABLE" />
        <el-option :label="$t('consumers.states.empty')" value="EMPTY" />
        <el-option :label="$t('consumers.states.preparingRebalance')" value="PREPARING_REBALANCE" />
        <el-option :label="$t('consumers.states.completingRebalance')" value="COMPLETING_REBALANCE" />
        <el-option :label="$t('consumers.states.dead')" value="DEAD" />
        <el-option :label="$t('consumers.states.unknown')" value="UNKNOWN" />
      </el-select>
    </div>

    <el-table
      :data="groups"
      v-loading="groupsQuery.isFetching.value"
      @row-click="(row: { groupId: string }) => openGroup(row.groupId)"
    >
      <el-table-column :label="$t('consumers.groupId')" min-width="220">
        <template #default="{ row }">
          <span class="cg-link">{{ row.groupId }}</span>
        </template>
      </el-table-column>
      <el-table-column :label="$t('consumers.state')" width="160">
        <template #default="{ row }">
          <el-tag size="small" :type="row.state === 'STABLE' ? 'success' : 'info'">
            {{ row.state }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column :label="$t('consumers.members')" width="120">
        <template #default="{ row }">{{ row.members?.length ?? 0 }}</template>
      </el-table-column>
      <el-table-column :label="$t('consumers.totalLag')" min-width="140">
        <template #default="{ row }">{{ formatNumber(row.consumerLag) }}</template>
      </el-table-column>
      <el-table-column :label="$t('consumers.coordinator')" width="140">
        <template #default="{ row }">Broker {{ row.coordinator?.id ?? 'n/a' }}</template>
      </el-table-column>
    </el-table>

    <div class="cg-pagination">
      <el-pagination
        :current-page="page"
        :page-size="perPage"
        :page-sizes="[10, 25, 50, 100]"
        :total="pageCount * perPage"
        layout="prev, pager, next, sizes"
        @current-change="(p: number) => (page = p)"
        @size-change="(size: number) => { perPage = size; page = 1 }"
      />
    </div>
  </div>
</template>

<style scoped>
.cg-toolbar {
  display: flex;
  gap: 12px;
  align-items: center;
}
.cg-search {
  max-width: 320px;
}
.cg-link {
  color: var(--el-color-primary);
  cursor: pointer;
}
.cg-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 8px;
}
</style>