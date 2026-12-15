<script setup lang="ts">
import AppVersion from '@/components/Version.vue';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { ClusterFeaturesEnum } from '@/generated-sources';
import { clustersApiClient, appConfigApiClient } from '@/api/client';
import { useSettingsStore } from '@/stores/settings';
import UserInfo from '@/components/UserInfo.vue';
import UserTimezone from '@/components/UserTimezone.vue';

const route = useRoute();
const router = useRouter();
const settings = useSettingsStore();

const clustersQuery = useQuery({
  queryKey: ['clusters'],
  queryFn: () => clustersApiClient.getClusters(),
  refetchInterval: 5000,
});

const clusters = computed(() => clustersQuery.data.value || []);

const currentClusterName = computed(() => {
  const match = route.fullPath.match(/^\/clusters\/([^/]+)/);
  if (!match) return undefined;
  return decodeURIComponent(match[1]);
});

const openMenus = ref<Record<string, boolean>>({});

function isMenuOpen(name: string, index: number) {
  const stored = localStorage.getItem(`clusterMenu-${name}-isOpen`);
  if (openMenus.value[name] !== undefined) return openMenus.value[name];
  if (stored !== null) return stored === 'true';
  return clusters.value.length === 1 || name === currentClusterName.value
    ? index >= 0
    : false;
}

function toggleMenu(name: string) {
  openMenus.value = {
    ...openMenus.value,
    [name]: !isMenuOpen(name, 0),
  };
  localStorage.setItem(
    `clusterMenu-${name}-isOpen`,
    String(openMenus.value[name])
  );
}

function isActive(prefix: string) {
  return route.fullPath.includes(prefix);
}

function hasFeature(clusterName: string, feature: ClusterFeaturesEnum) {
  const cluster = clusters.value.find((c) => c.name === clusterName);
  return Boolean(cluster?.features?.includes(feature));
}

const appInfoQuery = useQuery({
  queryKey: ['app', 'info'],
  queryFn: async () => {
    try {
      return await appConfigApiClient.getApplicationInfo();
    } catch {
      return undefined;
    }
  },
  staleTime: 60_000,
});

const hasDynamicConfig = computed(() => {
  const info = appInfoQuery.data.value as unknown as
    | { response?: { enabledFeatures?: string[] }; enabledFeatures?: string[] }
    | undefined;
  const features = info?.response?.enabledFeatures ?? info?.enabledFeatures;
  return Boolean(features?.includes('DYNAMIC_CONFIG'));
});

const clusterPaths = (name: string) => ({
  brokers: `/clusters/${encodeURIComponent(name)}/brokers`,
  topics: `/clusters/${encodeURIComponent(name)}/all-topics`,
  consumers: `/clusters/${encodeURIComponent(name)}/consumer-groups`,
  schemas: `/clusters/${encodeURIComponent(name)}/schemas`,
  connect: `/clusters/${encodeURIComponent(name)}/kafka-connect`,
  ksqldb: `/clusters/${encodeURIComponent(name)}/ksqldb`,
  acl: `/clusters/${encodeURIComponent(name)}/acl`,
  config: `/clusters/${encodeURIComponent(name)}/config`,
});
</script>

<template>
  <el-container class="app-layout">
    <el-header class="app-header" height="48px">
      <div class="app-header__logo" @click="router.push('/')">
        <span class="app-header__logo-text">Kafbat UI</span>
        <el-tag size="small" type="warning" effect="plain">Vue</el-tag>
      </div>
      <div class="app-header__actions">
        <AppVersion />
        <UserTimezone />
        <el-tooltip
          :content="settings.themeMode === 'dark' ? 'Light mode' : 'Dark mode'"
        >
          <el-button text @click="settings.toggleTheme()">
            {{ settings.themeMode === 'dark' ? '☀' : '☾' }}
          </el-button>
        </el-tooltip>
        <UserInfo />
      </div>
    </el-header>
    <el-container class="app-body">
      <el-aside width="220px" class="app-sidebar">
        <ul class="nav-list">
          <li>
            <router-link to="/" class="nav-item" :class="{ 'is-active': route.fullPath === '/' }">
              Dashboard
            </router-link>
          </li>
          <li v-for="cluster in clusters" :key="cluster.name" class="nav-cluster">
            <div class="nav-cluster__header" @click="toggleMenu(cluster.name)">
              <span
                class="nav-cluster__name"
                :class="{ 'is-active': currentClusterName === cluster.name }"
                @click.stop="router.push(clusterPaths(cluster.name).brokers)"
              >
                {{ cluster.name }}
              </span>
              <el-tag
                size="small"
                :type="cluster.status === 'ONLINE' ? 'success' : 'info'"
              >
                {{ cluster.status === 'ONLINE' ? 'online' : 'offline' }}
              </el-tag>
              <span class="nav-cluster__toggle">{{ isMenuOpen(cluster.name, 0) ? '▾' : '▸' }}</span>
            </div>
            <ul v-if="isMenuOpen(cluster.name, 0)" class="nav-list nav-list--nested">
              <li>
                <router-link :to="clusterPaths(cluster.name).brokers" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).brokers) }">Brokers</router-link>
              </li>
              <li>
                <router-link :to="clusterPaths(cluster.name).topics" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).topics) }">Topics</router-link>
              </li>
              <li>
                <router-link :to="clusterPaths(cluster.name).consumers" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).consumers) }">Consumers</router-link>
              </li>
              <li v-if="hasFeature(cluster.name, ClusterFeaturesEnum.SCHEMA_REGISTRY)">
                <router-link :to="clusterPaths(cluster.name).schemas" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).schemas) }">Schema Registry</router-link>
              </li>
              <li v-if="hasFeature(cluster.name, ClusterFeaturesEnum.KAFKA_CONNECT)">
                <router-link :to="clusterPaths(cluster.name).connect" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).connect) }">Kafka Connect</router-link>
              </li>
              <li v-if="hasFeature(cluster.name, ClusterFeaturesEnum.KSQL_DB)">
                <router-link :to="clusterPaths(cluster.name).ksqldb" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).ksqldb) }">KSQL DB</router-link>
              </li>
              <li v-if="hasFeature(cluster.name, ClusterFeaturesEnum.KAFKA_ACL_VIEW) || hasFeature(cluster.name, ClusterFeaturesEnum.KAFKA_ACL_EDIT)">
                <router-link :to="clusterPaths(cluster.name).acl" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).acl) }">ACL</router-link>
              </li>
              <li v-if="hasDynamicConfig">
                <router-link :to="clusterPaths(cluster.name).config" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).config) }">Config</router-link>
              </li>
            </ul>
          </li>
        </ul>
      </el-aside>
      <el-main class="app-main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped>
.app-layout {
  height: 100%;
}
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--el-border-color-light);
  background: var(--el-bg-color);
}
.app-header__logo {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}
.app-header__logo-text {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-color-primary);
}
.app-body {
  height: calc(100% - 48px);
}
.app-sidebar {
  border-right: 1px solid var(--el-border-color-light);
  background: var(--el-bg-color);
  overflow-y: auto;
  padding: 8px;
}
.nav-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.nav-list--nested {
  padding-left: 8px;
}
.nav-item {
  display: block;
  padding: 6px 10px;
  color: var(--el-text-color-primary);
  text-decoration: none;
  border-radius: 4px;
  font-size: 13px;
}
.nav-item:hover {
  background: var(--el-fill-color-light);
}
.nav-item.is-active {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.nav-cluster__header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 4px;
  cursor: pointer;
}
.nav-cluster__name {
  font-weight: 600;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nav-cluster__toggle {
  color: var(--el-text-color-secondary);
}
.app-main {
  padding: 16px;
  background: var(--el-bg-color-page);
  overflow-y: auto;
}
</style>