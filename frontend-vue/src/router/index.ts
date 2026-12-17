import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import AppLayout from '@/layout/AppLayout.vue';
import { clustersApiClient } from '@/api/client';
import { ClusterFeaturesEnum } from '@/generated-sources';

// Route segments intentionally mirror the legacy React UI paths
// (frontend/src/lib/paths.ts) with the `/ui` prefix swapped for this app's
// mount prefix (see VueStaticController / NEWUI-BASE-PATH).
export const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/auth/AuthPage.vue'),
    meta: { standalone: true },
  },
  {
    path: '/',
    component: AppLayout,
    children: [
      { path: '', redirect: '/clusters' },
      { path: 'clusters', name: 'clusters', component: () => import('@/views/dashboard/Dashboard.vue') },
      {
        path: 'clusters/create-new-cluster',
        name: 'create-new-cluster',
        component: () => import('@/views/cluster-config/ClusterConfigForm.vue'),
      },
      {
        path: 'clusters/:clusterName',
        component: () => import('@/views/cluster/ClusterPage.vue'),
        children: [
          { path: '', redirect: { name: 'brokers' } },
          {
            path: 'brokers',
            component: () => import('@/views/common/Outlet.vue'),
            children: [
              { path: '', name: 'brokers', component: () => import('@/views/brokers/BrokersList.vue') },
              {
                path: ':brokerId',
                component: () => import('@/views/brokers/BrokerDetails.vue'),
                children: [
                  { path: '', redirect: { name: 'broker-configs' } },
                  { path: 'configs', name: 'broker-configs', component: () => import('@/views/brokers/BrokerConfigs.vue') },
                  { path: 'metrics', name: 'broker-metrics', component: () => import('@/views/brokers/BrokerMetrics.vue') },
                ],
              },
            ],
          },
          {
            path: 'all-topics',
            component: () => import('@/views/common/Outlet.vue'),
            children: [
              { path: '', name: 'topics', component: () => import('@/views/topics/TopicsList.vue') },
              { path: 'create-new-topic', name: 'topic-new', component: () => import('@/views/topics/TopicNew.vue') },
              { path: 'copy', name: 'topic-copy', component: () => import('@/views/topics/TopicNew.vue') },
              {
                path: ':topicName',
                component: () => import('@/views/topics/TopicLayout.vue'),
                children: [
                  { path: '', name: 'topic-overview', component: () => import('@/views/topics/TopicOverview.vue') },
                  { path: 'settings', name: 'topic-settings', component: () => import('@/views/topics/TopicSettings.vue') },
                  { path: 'messages', name: 'topic-messages', component: () => import('@/views/topics/messages/Messages.vue') },
                  { path: 'consumer-groups', name: 'topic-consumer-groups', component: () => import('@/views/topics/TopicConsumerGroups.vue') },
                  { path: 'statistics', name: 'topic-statistics', component: () => import('@/views/topics/TopicStatistics.vue') },
                  { path: 'connectors', name: 'topic-connectors', component: () => import('@/views/topics/TopicConnectors.vue') },
                  { path: 'acls', name: 'topic-acls', component: () => import('@/views/topics/TopicAcls.vue') },
                  { path: 'edit', name: 'topic-edit', component: () => import('@/views/topics/TopicEdit.vue') },
                ],
              },
            ],
          },
          {
            path: 'consumer-groups',
            component: () => import('@/views/common/Outlet.vue'),
            children: [
              { path: '', name: 'consumer-groups', component: () => import('@/views/consumer-groups/ConsumerGroupsList.vue') },
              {
                path: ':consumerGroupId',
                component: () => import('@/views/common/Outlet.vue'),
                children: [
                  { path: '', name: 'consumer-group-details', component: () => import('@/views/consumer-groups/ConsumerGroupDetails.vue') },
                  { path: 'reset-offsets', name: 'consumer-group-reset-offsets', component: () => import('@/views/consumer-groups/ConsumerGroupResetOffsets.vue') },
                ],
              },
            ],
          },
          {
            path: 'schemas',
            component: () => import('@/views/common/Outlet.vue'),
            children: [
              { path: '', name: 'schemas', component: () => import('@/views/schemas/SchemasList.vue') },
              { path: 'create-new', name: 'schema-new', component: () => import('@/views/schemas/SchemaNew.vue') },
              {
                path: ':subject',
                component: () => import('@/views/common/Outlet.vue'),
                children: [
                  { path: '', name: 'schema-details', component: () => import('@/views/schemas/SchemaDetails.vue') },
                  { path: 'edit', name: 'schema-edit', component: () => import('@/views/schemas/SchemaEdit.vue') },
                  { path: 'compare', name: 'schema-compare', component: () => import('@/views/schemas/SchemaCompare.vue') },
                ],
              },
            ],
          },
          {
            path: 'kafka-connect',
            component: () => import('@/views/common/Outlet.vue'),
            children: [
              { path: '', name: 'connect', component: () => import('@/views/connect/Connect.vue') },
              { path: 'connectors', name: 'connectors', component: () => import('@/views/connect/ConnectorsList.vue') },
              { path: 'connectors/create-new', name: 'connector-new', component: () => import('@/views/connect/ConnectorNew.vue') },
            ],
          },
          {
            path: 'connects/:connectName/connectors/:connectorName',
            component: () => import('@/views/connect/ConnectorDetailsLayout.vue'),
            children: [
              { path: '', redirect: { name: 'connector-config' } },
              { path: 'config', name: 'connector-config', component: () => import('@/views/connect/ConnectorConfig.vue') },
              { path: 'edit', name: 'connector-edit', component: () => import('@/views/connect/ConnectorEdit.vue') },
              { path: 'tasks', name: 'connector-tasks', component: () => import('@/views/connect/ConnectorTasks.vue') },
              { path: 'topics', name: 'connector-topics', component: () => import('@/views/connect/ConnectorTopics.vue') },
            ],
          },
          {
            path: 'ksqldb',
            component: () => import('@/views/common/Outlet.vue'),
            children: [
              { path: '', redirect: { name: 'ksql-query' } },
              { path: 'query', name: 'ksql-query', component: () => import('@/views/ksqldb/KsqlQuery.vue') },
              { path: 'tables', name: 'ksql-tables', component: () => import('@/views/ksqldb/KsqlTables.vue') },
              { path: 'streams', name: 'ksql-streams', component: () => import('@/views/ksqldb/KsqlStreams.vue') },
            ],
          },
          {
            path: 'acl',
            component: () => import('@/views/common/Outlet.vue'),
            children: [
              { path: '', name: 'acls', component: () => import('@/views/acl/AclPage.vue') },
              { path: 'create-new-acl', name: 'acl-new', component: () => import('@/views/acl/AclNew.vue') },
            ],
          },
          { path: 'config', name: 'cluster-config', component: () => import('@/views/cluster-config/ClusterConfigPage.vue') },
        ],
      },
      { path: '/:pathMatch(.*)*', redirect: '/404' },
    ],
  },
  { path: '/404', name: 'error-404', component: () => import('@/views/error/ErrorPage.vue'), meta: { standalone: true, status: 404 } },
  { path: '/403', name: 'error-403', component: () => import('@/views/error/ErrorPage.vue'), meta: { standalone: true, status: 403 } },
];

declare module 'vue-router' {
  interface RouteMeta {
    standalone?: boolean;
  }
}

function resolveBase(): string {
  const configured = (window as unknown as { __newUiBase?: string }).__newUiBase;
  if (configured && configured !== 'NEWUI-BASE-PATH') return configured;
  return import.meta.env.BASE_URL || '/';
}

export const router = createRouter({
  history: createWebHistory(resolveBase()),
  routes,
});

// The legacy React UI only registers cluster ACL routes when the backend
// reports the KAFKA_ACL_VIEW/KAFKA_ACL_EDIT feature (ClusterPage.tsx
// hasAclViewConfigured). Mirror that behavior so navigating to the ACL pages
// on a cluster without an authorizer lands on the not-found page.
let aclFeaturesCache: { at: number; byName: Map<string, string[]> } | null = null;
async function aclConfigured(clusterName: string): Promise<boolean> {
  if (!aclFeaturesCache || Date.now() - aclFeaturesCache.at > 10_000) {
    const clusters = (await clustersApiClient.getClusters()) as unknown as Array<{ name: string; features?: string[] }>;
    aclFeaturesCache = { at: Date.now(), byName: new Map(clusters.map((c) => [c.name, c.features ?? []])) };
  }
  const features = aclFeaturesCache.byName.get(clusterName) ?? [];
  return features.includes(ClusterFeaturesEnum.KAFKA_ACL_VIEW) || features.includes(ClusterFeaturesEnum.KAFKA_ACL_EDIT);
}

router.beforeEach(async (to) => {
  const clusterName = to.params.clusterName as string | undefined;
  const topicAclNames = ['topic-acls'];
  if (
    clusterName &&
    (to.name === 'acls' || to.name === 'acl-new' || topicAclNames.includes(String(to.name)))
  ) {
    if (!(await aclConfigured(clusterName).catch(() => false))) {
      return { path: '/404' };
    }
  }
  return true;
});
