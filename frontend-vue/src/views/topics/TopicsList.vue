<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { ArrowDown } from '@element-plus/icons-vue';
import { TopicColumnsToSort, SortOrder } from '@/generated-sources';
import { useTopics } from '@/composables/topics';
import { formatBytes } from '@/lib/format';
import { clustersApiClient, topicsApiClient } from '@/api/client';
import TopicResizeDialog from '@/views/topics/TopicResizeDialog.vue';

const route = useRoute();
const router = useRouter();

const clusterName = computed(() => String(route.params.clusterName));

const searchInput = ref(String(route.query.q || ''));
const perPage = ref(Number(route.query.perPage) || 25);
const page = ref(Number(route.query.page) || 1);
const showInternal = ref(!route.query.hideInternal);
const sortBy = ref(String(route.query.sortBy || ''));
const sortDirection = ref<'asc' | 'desc'>(
  (String(route.query.sortDirection || 'desc').toUpperCase() as 'asc' | 'desc') || 'desc'
);

const params = computed(() => ({
  clusterName: clusterName.value,
  page: page.value,
  perPage: perPage.value,
  showInternal: showInternal.value,
  search: searchInput.value || undefined,
  orderBy: (sortBy.value || undefined) as TopicColumnsToSort | undefined,
  sortOrder: sortDirection.value.toUpperCase() as SortOrder,
}));

const topicsQuery = useTopics(params);
const topics = computed(() => topicsQuery.data.value?.topics || []);
const pageCount = computed(() => topicsQuery.data.value?.pageCount || 0);

const clustersQuery = useQuery({
  queryKey: ['clusters'],
  queryFn: () => clustersApiClient.getClusters(),
});
const isReadOnly = computed(() =>
  Boolean(clustersQuery.data.value?.find((c) => c.name === clusterName.value)?.readOnly)
);

const resizeVisible = ref(false);
const resizeTopic = ref('');
const resizeSection = ref<'partitions' | 'rf'>('partitions');

function openResize(row: { name: string }, cmd: string) {
  resizeTopic.value = row.name;
  resizeSection.value = cmd === 'rf' ? 'rf' : 'partitions';
  resizeVisible.value = true;
}

function onResizeApplied() {
  topicsQuery.refetch();
}

let searchTimer: ReturnType<typeof setTimeout>;
watch(searchInput, (value) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    page.value = 1;
    router.replace({
      query: { ...route.query, q: value || undefined, page: undefined },
    });
  }, 400);
});

function toggleInternal() {
  console.log('[dbg] internal toggle ->', showInternal.value, 'page', page.value);
  page.value = 1;
}

function sortChange({
  prop,
  order,
}: {
  prop: string | null;
  order: string | null;
}) {
  if (!order) {
    sortBy.value = '';
    return;
  }
  sortBy.value = prop || '';
  sortDirection.value = order === 'ascending' ? 'asc' : 'desc';
}

function outOfSyncReplicas(topic: {
  partitions?: { replicas?: { inSync?: boolean }[] }[];
}): number {
  const partitions = topic.partitions || [];
  if (partitions.length === 0) return 0;
  return partitions.reduce((memo, partition) => {
    const outOfSync = partition.replicas?.filter(({ inSync }) => !inSync);
    return memo + (outOfSync?.length || 0);
  }, 0);
}

async function downloadCsv() {
  const csv = await topicsApiClientCsv();
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `topics-${clusterName.value}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function topicsApiClientCsv() {
  return topicsApiClient.getTopicsCsv({
    clusterName: clusterName.value,
    showInternal: showInternal.value,
    search: searchInput.value || undefined,
  });
}
</script>

<template>
  <div class="page-container">
    <div class="topics-header">
      <h2 class="page-title">{{ $t('nav.topics') }}</h2>
      <div class="topics-header__actions">
        <el-button
          type="primary"
          @click="
            router.push(`/clusters/${clusterName}/all-topics/create-new-topic`)
          "
        >
          {{ $t('topics.addTopic') }}
        </el-button>
        <el-button @click="downloadCsv">{{ $t('topics.downloadCsv') }}</el-button>
      </div>
    </div>

    <div class="topics-toolbar">
      <el-input
        v-model="searchInput"
        :placeholder="$t('topics.searchByTopicName')"
        clearable
        class="topics-search"
      />
      <el-checkbox v-model="showInternal" @change="toggleInternal">
        {{ $t('topics.showInternal') }}
      </el-checkbox>
    </div>

    <el-table
      :data="topics"
      v-loading="topicsQuery.isFetching.value"
      @sort-change="sortChange"
    >
      <el-table-column :label="$t('topics.topicName')" prop="NAME" sortable="custom" min-width="220">
        <template #default="{ row }">
          <router-link
            class="topic-link"
            :to="`/clusters/${clusterName}/all-topics/${encodeURIComponent(row.name)}`"
          >
            {{ row.name }}
          </router-link>
        </template>
      </el-table-column>
      <el-table-column
        :label="$t('topics.partitions')"
        prop="TOTAL_PARTITIONS"
        sortable="custom"
        width="120"
      >
        <template #default="{ row }">{{ row.partitionCount }}</template>
      </el-table-column>
      <el-table-column :label="$t('topics.outOfSyncReplicas')" prop="OUT_OF_SYNC_REPLICAS" sortable="custom" width="170">
        <template #default="{ row }">{{ outOfSyncReplicas(row) }}</template>
      </el-table-column>
      <el-table-column
        :label="$t('topics.replicationFactor')"
        prop="REPLICATION_FACTOR"
        sortable="custom"
        width="150"
      >
        <template #default="{ row }">{{ row.replicationFactor }}</template>
      </el-table-column>
      <el-table-column
        :label="$t('topics.numberOfMessages')"
        prop="MESSAGES_COUNT"
        sortable="custom"
        width="170"
      >
        <template #default="{ row }">{{ row.messagesCount ?? 'N/A' }}</template>
      </el-table-column>
      <el-table-column :label="$t('common.size')" prop="SIZE" sortable="custom" width="120">
        <template #default="{ row }">{{ formatBytes(row.segmentSize) }}</template>
      </el-table-column>
      <el-table-column :label="$t('topics.actions')" width="180" align="right" class-name="actions-column">
        <template #default="{ row }">
          <el-button
            text
            type="primary"
            size="small"
            class="topic-copy-link"
            :title="$t('topics.copy.title')"
            @click="
              router.push(`/clusters/${clusterName}/all-topics/copy?name=${encodeURIComponent(row.name)}&partitionCount=${row.partitions?.count ?? 1}&replicationFactor=${row.replicationFactor ?? 1}`)
            "
          >
            {{ $t('common.copy') }}
          </el-button>
          <el-dropdown
            v-if="!isReadOnly && !row.internal"
            trigger="click"
            class="topic-resize-dropdown"
            @command="(cmd: string) => openResize(row as { name: string }, cmd)"
          >
            <el-button text type="primary" size="small">
              {{ $t('topics.resize.entry') }}
              <el-icon class="resize-caret" :size="12"><ArrowDown /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="partitions">{{ $t('topics.resize.partitions') }}</el-dropdown-item>
                <el-dropdown-item command="rf">{{ $t('topics.resize.replicationFactor') }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog
      v-model="resizeVisible"
      :title="`${$t('topics.resize.title')} — ${resizeTopic}`"
      width="680px"
    >
      <TopicResizeDialog
        v-if="resizeVisible"
        :cluster-name="clusterName"
        :topic-name="resizeTopic"
        :section="resizeSection"
        @applied="onResizeApplied"
      />
    </el-dialog>
    <div class="topics-pagination">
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
.topics-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.topics-header__actions {
  display: flex;
  gap: 8px;
}
.topics-toolbar {
  display: flex;
  align-items: center;
  gap: 16px;
}
.topics-search {
  max-width: 320px;
}
.topic-copy-link {
  padding: 0 4px;
}
.topic-link {
  color: var(--el-color-primary);
  text-decoration: none;
}
.topics-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 8px;
}
</style>