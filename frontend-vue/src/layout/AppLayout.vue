<script setup lang="ts">
import AppVersion from '@/components/Version.vue';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { ClusterFeaturesEnum } from '@/generated-sources';
import { clustersApiClient, appConfigApiClient } from '@/api/client';
import { useSettingsStore } from '@/stores/settings';
import type { AppLocale, ComponentSize } from '@/stores/settings';
import UserInfo from '@/components/UserInfo.vue';
import UserTimezone from '@/components/UserTimezone.vue';
import { useI18n } from 'vue-i18n';
import {
  Odometer,
  Cpu,
  Files,
  User,
  SetUp,
  Connection,
  DataAnalysis,
  Lock,
  Setting,
  Sunny,
  Moon,
  ArrowDown,
  ArrowRight,
} from '@element-plus/icons-vue';

const navIcons = {
  dashboard: Odometer,
  brokers: Cpu,
  topics: Files,
  consumers: User,
  schemas: SetUp,
  connect: Connection,
  ksqldb: DataAnalysis,
  acl: Lock,
  config: Setting,
};

const route = useRoute();
const router = useRouter();
const settings = useSettingsStore();
const { t, locale } = useI18n();
const sizeLabel = computed(() =>
  settings.componentSize === 'large'
    ? t('nav.sizeLarge')
    : settings.componentSize === 'default'
      ? t('nav.sizeDefault')
      : t('nav.sizeCompact')
);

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
    <el-header class="app-header" height="52px">
      <div class="app-header__logo" @click="router.push('/')">
        <span class="app-header__logo-text">Kafbat UI</span>
        <span class="app-header__logo-badge">Vue</span>
      </div>
      <div class="app-header__actions">
        <AppVersion />
        <UserTimezone />
        <el-dropdown trigger="click" @command="(cmd: string) => settings.setComponentSize(cmd as ComponentSize)">
          <span class="app-header__lang app-header__lang--size" :title="t('nav.componentSize')">
            {{ sizeLabel }}
            <el-icon :size="12"><ArrowDown /></el-icon>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="large" :disabled="settings.componentSize === 'large'">{{ t('nav.sizeLarge') }}</el-dropdown-item>
              <el-dropdown-item command="default" :disabled="settings.componentSize === 'default'">{{ t('nav.sizeDefault') }}</el-dropdown-item>
              <el-dropdown-item command="small" :disabled="settings.componentSize === 'small'">{{ t('nav.sizeCompact') }}</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-dropdown trigger="click" @command="(cmd: string) => settings.setLocale(cmd as AppLocale)">
          <span class="app-header__lang app-header__lang--locale">
            {{ locale === 'zh-CN' ? '中文' : 'EN' }}
            <el-icon :size="12"><ArrowDown /></el-icon>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="zh-CN" :disabled="locale === 'zh-CN'">中文</el-dropdown-item>
              <el-dropdown-item command="en" :disabled="locale === 'en'">English</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-tooltip
          :content="settings.themeMode === 'dark' ? t('nav.lightMode') : t('nav.darkMode')"
        >
          <el-button text class="app-header__icon-button" @click="settings.toggleTheme()">
            <el-icon :size="16"><component :is="settings.themeMode === 'dark' ? Sunny : Moon" /></el-icon>
          </el-button>
        </el-tooltip>
        <UserInfo />
      </div>
    </el-header>
    <el-container class="app-body">
      <el-aside width="240px" class="app-sidebar">
        <ul class="nav-list">
          <li>
            <router-link to="/" class="nav-item" :class="{ 'is-active': route.fullPath === '/' }">
              <el-icon class="nav-item__icon" :size="16"><Odometer /></el-icon>
              <span>{{ t('nav.dashboard') }}</span>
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
              <span
                class="nav-cluster__status"
                :class="{ 'is-online': cluster.status === 'ONLINE' }"
                :title="cluster.status === 'ONLINE' ? t('common.online') : t('common.offline')"
              >
                <span class="ui-dot" :class="{ 'ui-dot--online': cluster.status === 'ONLINE' }"></span>
              </span>
              <el-icon class="nav-cluster__toggle" :size="14">
                <component :is="isMenuOpen(cluster.name, 0) ? ArrowDown : ArrowRight" />
              </el-icon>
            </div>
            <ul v-if="isMenuOpen(cluster.name, 0)" class="nav-list nav-list--nested">
              <li>
                <router-link :to="clusterPaths(cluster.name).brokers" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).brokers) }"><el-icon class="nav-item__icon" :size="16"><Cpu /></el-icon><span>{{ t('nav.brokers') }}</span></router-link>
              </li>
              <li>
                <router-link :to="clusterPaths(cluster.name).topics" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).topics) }"><el-icon class="nav-item__icon" :size="16"><Files /></el-icon><span>{{ t('nav.topics') }}</span></router-link>
              </li>
              <li>
                <router-link :to="clusterPaths(cluster.name).consumers" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).consumers) }"><el-icon class="nav-item__icon" :size="16"><User /></el-icon><span>{{ t('nav.consumers') }}</span></router-link>
              </li>
              <li v-if="hasFeature(cluster.name, ClusterFeaturesEnum.SCHEMA_REGISTRY)">
                <router-link :to="clusterPaths(cluster.name).schemas" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).schemas) }"><el-icon class="nav-item__icon" :size="16"><SetUp /></el-icon><span>{{ t('nav.schemas') }}</span></router-link>
              </li>
              <li v-if="hasFeature(cluster.name, ClusterFeaturesEnum.KAFKA_CONNECT)">
                <router-link :to="clusterPaths(cluster.name).connect" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).connect) }"><el-icon class="nav-item__icon" :size="16"><Connection /></el-icon><span>{{ t('nav.connect') }}</span></router-link>
              </li>
              <li v-if="hasFeature(cluster.name, ClusterFeaturesEnum.KSQL_DB)">
                <router-link :to="clusterPaths(cluster.name).ksqldb" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).ksqldb) }"><el-icon class="nav-item__icon" :size="16"><DataAnalysis /></el-icon><span>{{ t('nav.ksqldb') }}</span></router-link>
              </li>
              <li v-if="hasFeature(cluster.name, ClusterFeaturesEnum.KAFKA_ACL_VIEW) || hasFeature(cluster.name, ClusterFeaturesEnum.KAFKA_ACL_EDIT)">
                <router-link :to="clusterPaths(cluster.name).acl" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).acl) }"><el-icon class="nav-item__icon" :size="16"><Lock /></el-icon><span>{{ t('nav.acl') }}</span></router-link>
              </li>
              <li v-if="hasDynamicConfig">
                <router-link :to="clusterPaths(cluster.name).config" class="nav-item" :class="{ 'is-active': isActive(clusterPaths(cluster.name).config) }"><el-icon class="nav-item__icon" :size="16"><Setting /></el-icon><span>{{ t('nav.config') }}</span></router-link>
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
  border-bottom: 1px solid var(--ui-hairline);
  background: var(--ui-header-bg);
  padding: 0 20px;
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
  letter-spacing: -0.01em;
  color: var(--el-text-color-primary);
}
.app-header__logo-badge {
  font-family: var(--ui-mono);
  font-size: 11px;
  line-height: 16px;
  color: var(--el-text-color-secondary);
  padding: 0 6px;
  border: 1px solid var(--ui-hairline);
  border-radius: 4px;
}
.app-header__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.app-header__lang {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  padding: 4px 6px;
  border-radius: 6px;
}
.app-header__lang:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}
.app-header__icon-button {
  padding: 6px;
}
.app-body {
  height: calc(100% - 52px);
}
.app-sidebar {
  border-right: 1px solid var(--ui-hairline);
  background: var(--ui-sidebar-bg);
  overflow-y: auto;
  padding: 12px 12px 24px;
}
.nav-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.nav-list--nested {
  margin-top: 2px;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 10px;
  color: var(--el-text-color-secondary);
  text-decoration: none;
  border-radius: 6px;
  font-size: 13px;
  transition: background-color 0.16s var(--ui-ease), color 0.16s var(--ui-ease);
}
.nav-item__icon {
  flex: none;
  color: var(--el-text-color-secondary);
  transition: color 0.16s var(--ui-ease);
}
.nav-item:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}
.nav-item.is-active {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.nav-item.is-active .nav-item__icon {
  color: var(--el-color-primary);
}
.nav-cluster {
  margin-top: 16px;
}
.nav-list > li:first-child.nav-cluster {
  margin-top: 8px;
}
.nav-cluster__header {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 10px;
  cursor: pointer;
  border-radius: 6px;
}
.nav-cluster__header:hover {
  background: var(--el-fill-color-light);
}
.nav-cluster__name {
  font-weight: 500;
  font-size: 13px;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nav-cluster__name.is-active {
  color: var(--el-color-primary);
}
.nav-cluster__status {
  display: flex;
  align-items: center;
  flex: none;
}
.nav-cluster__toggle {
  margin-left: auto;
  flex: none;
  color: var(--el-text-color-secondary);
}
.app-main {
  padding: 24px;
  background: var(--el-bg-color-page);
  overflow-y: auto;
}
</style>