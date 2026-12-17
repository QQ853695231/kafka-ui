<script setup lang="ts">
import { computed, provide, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { ElMessageBox } from 'element-plus';
import { CleanUpPolicy, ClusterFeaturesEnum } from '@/generated-sources';
import { clustersApiClient, topicsApiClient, messagesApiClient } from '@/api/client';
import {
  useClearTopicMessages,
  useDeleteTopic,
  useRecreateTopic,
  useTopicDetails,
} from '@/composables/topics';
import SendMessageDialog from './messages/SendMessageDialog.vue';
import { ArrowLeft, ArrowDown } from '@element-plus/icons-vue';

const route = useRoute();
const router = useRouter();

const clusterName = computed(() => String(route.params.clusterName));
const topicName = computed(() => String(route.params.topicName));

const clustersQuery = useQuery({
  queryKey: ['clusters'],
  queryFn: () => clustersApiClient.getClusters(),
});

const cluster = computed(() =>
  clustersQuery.data.value?.find((c) => c.name === clusterName.value)
);
const { t } = useI18n();
const isReadOnly = computed(() => Boolean(cluster.value?.readOnly));
const isTopicDeletionAllowed = computed(() =>
  Boolean(cluster.value?.features?.includes(ClusterFeaturesEnum.TOPIC_DELETION))
);

const topicQuery = useTopicDetails(clusterName, topicName);
const topic = computed(() => topicQuery.data.value);

// topic ACL tab follows the cluster-level ACL feature gate: without the
// KAFKA_ACL_VIEW/EDIT feature the backend listAcls call fails, so the tab is
// hidden entirely (mirrors legacy UI's feature-gated ACL routing)
const aclConfigured = computed(() =>
  Boolean(
    cluster.value?.features?.includes(ClusterFeaturesEnum.KAFKA_ACL_VIEW) ||
      cluster.value?.features?.includes(ClusterFeaturesEnum.KAFKA_ACL_EDIT)
  )
);

const tabs = computed(() => [
  { name: 'overview', label: t('topics.tabs.overview'), path: '' },
  { name: 'messages', label: t('topics.tabs.messages'), path: 'messages' },
  { name: 'consumers', label: t('topics.tabs.consumers'), path: 'consumer-groups' },
  { name: 'settings', label: t('topics.tabs.settings'), path: 'settings' },
  { name: 'statistics', label: t('topics.tabs.statistics'), path: 'statistics' },
  ...(aclConfigured.value
    ? [{ name: 'acls', label: t('topics.tabs.acls'), path: 'acls' }]
    : []),
  ...(topicConnectorsCount.value > 0
    ? [{ name: 'connectors', label: t('topics.tabs.connectors'), path: 'connectors' }]
    : []),
  ...(isReadOnly.value
    ? []
    : [{ name: 'edit', label: t('topics.tabs.edit'), path: 'edit' }]),
]);

const topicConnectorsQuery = useQuery({
  queryKey: ['topic-connectors', clusterName, topicName],
  queryFn: () =>
    topicsApiClient.getTopicConnectors({
      clusterName: clusterName.value,
      topicName: topicName.value,
    }),
  enabled: Boolean(clusterName) && Boolean(topicName),
});
const topicConnectorsCount = computed(
  () => topicConnectorsQuery.data.value?.length || 0
);

const activeTab = computed(() => {
  const segments = route.path.split('/');
  const tail = segments[segments.length - 1];
  if (tail === topicName.value) return 'overview';
  return (
    tabs.value.find((t) => route.path.endsWith(t.path))?.name ?? 'overview'
  );
});

const deleteTopicMutation = useDeleteTopic(clusterName);
const recreateMutation = useRecreateTopic(clusterName, topicName);
const clearMessagesMutation = useClearTopicMessages(clusterName, topicName);

const produceDialogVisible = ref(false);

async function removeTopic() {
  await ElMessageBox.confirm(
    t('topics.messages.deleteTopicConfirm', { name: topicName.value }),
    t('topics.messages.removeTopic'),
    { type: 'warning', confirmButtonText: t('common.ok'), cancelButtonText: t('common.cancel') }
  );
  await deleteTopicMutation.mutateAsync(topicName.value);
  router.push(`/clusters/${clusterName.value}/all-topics`);
}

async function recreateTopic() {
  await ElMessageBox.confirm(
    t('topics.messages.recreateConfirm', { name: topicName.value }),
    t('topics.messages.recreateTopic'),
    { type: 'warning', confirmButtonText: t('common.ok'), cancelButtonText: t('common.cancel') }
  );
  await recreateMutation.mutateAsync();
  router.push(`/clusters/${clusterName.value}/all-topics`);
}

async function clearMessages() {
  await ElMessageBox.confirm(
    t('topics.messages.clearConfirm'),
    t('topics.messages.clearMessages'),
    { type: 'warning', confirmButtonText: t('common.ok'), cancelButtonText: t('common.cancel') }
  );
  await clearMessagesMutation.mutateAsync();
}

function goToEdit() {
  router.push(
    `/clusters/${clusterName.value}/all-topics/${encodeURIComponent(
      topicName.value
    )}/edit`
  );
}

function onTabClick(pane: { paneName?: number | string }) {
  const tab = tabs.value.find((t) => t.name === pane.paneName);
  if (!tab) return;
  const target = tab.path
    ? `/clusters/${clusterName.value}/all-topics/${encodeURIComponent(
        topicName.value
      )}/${tab.path}`
    : `/clusters/${clusterName.value}/all-topics/${encodeURIComponent(
        topicName.value
      )}`;
  if (route.path !== target) router.push(target);
}

provide('topicName', topicName);
provide('clusterName', clusterName);
</script>

<template>
  <div class="page-container">
    <div class="topic-header">
      <div class="topic-header__title">
        <el-button text @click="router.push(`/clusters/${clusterName}/all-topics`)">
          <el-icon :size="14"><ArrowLeft /></el-icon>
          <span>{{ $t('nav.topics') }}</span>
        </el-button>
        <h2 class="page-title">{{ topicName }}</h2>
        <el-tag v-if="topic?.internal" size="small" type="info">{{ $t('topics.internal') }}</el-tag>
      </div>
      <div class="topic-header__actions">
        <el-button
          v-if="!isReadOnly"
          type="primary"
          @click="produceDialogVisible = true"
        >
          {{ $t('topics.produceMessage') }}
        </el-button>
        <el-dropdown v-if="!isReadOnly && !Boolean(topic?.internal)">
          <el-button :disabled="isReadOnly || Boolean(topic?.internal)">
            {{ $t('common.actions') }}
            <el-icon class="topic-header__caret" :size="12"><ArrowDown /></el-icon>
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item @click="goToEdit">{{ $t('topics.messages.editSettings') }}</el-dropdown-item>
              <el-dropdown-item
                :disabled="topic?.cleanUpPolicy !== CleanUpPolicy.DELETE"
                @click="clearMessages"
              >
                {{ $t('topics.messages.clearMessages') }}
              </el-dropdown-item>
              <el-dropdown-item divided @click="recreateTopic">{{ $t('topics.messages.recreateTopic') }}</el-dropdown-item>
              <el-dropdown-item :disabled="!isTopicDeletionAllowed" @click="removeTopic">
                {{ $t('topics.messages.removeTopic') }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>

    <el-tabs :model-value="activeTab" class="topic-tabs" @tab-click="onTabClick">
      <el-tab-pane
        v-for="tab in tabs"
        :key="tab.name"
        :name="tab.name"
        :label="tab.label"
      />
    </el-tabs>

    <router-view />

    <SendMessageDialog
      v-model="produceDialogVisible"
      :cluster-name="clusterName"
      :topic-name="topicName"
      :partition-options="(topic?.partitions || []).map((p) => p.partition)"
    />
  </div>
</template>

<style scoped>
.topic-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.topic-header__title {
  display: flex;
  align-items: center;
  gap: 8px;
}
.topic-header__title :deep(.el-button) {
  color: var(--el-text-color-secondary);
  padding: 0 6px;
}
.topic-header__title :deep(.el-button):hover {
  color: var(--el-color-primary);
}
.topic-header__caret {
  margin-left: 6px;
}
.topic-header__actions {
  display: flex;
  gap: 8px;
}
.topic-tabs :deep(.el-tabs__header) {
  margin-bottom: 8px;
}
</style>