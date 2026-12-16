<script setup lang="ts">
import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { appConfigApiClient } from '@/api/client';

const infoQuery = useQuery({
  queryKey: ['app-info'],
  queryFn: () => appConfigApiClient.getApplicationInfo() as unknown as {
    build?: { commitId?: string; buildTime?: string; isLatestRelease?: boolean; version?: string };
    latestRelease?: { versionTag?: string };
  },
  staleTime: 60_000,
});

const commitId = computed(() => infoQuery.data.value?.build?.commitId ?? '');
const currentVersion = computed(() => {
  const build = infoQuery.data.value?.build;
  if (!build) return '';
  const tag = infoQuery.data.value?.latestRelease?.versionTag;
  if (build.isLatestRelease && tag && build.version?.includes(tag)) return tag;
  return (build.buildTime || '').slice(0, 10);
});
</script>

<template>
  <span v-if="commitId" class="app-version">
    <a
      :href="`https://github.com/kafbat/kafka-ui/commit/${commitId}`"
      target="_blank"
      rel="noopener"
      :title="$t('version.currentCommit')"
    >{{ commitId }}</a>
    <span v-if="currentVersion" class="app-version__tag">{{ currentVersion }}</span>
  </span>
</template>

<style scoped>
.app-version {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--ui-mono);
  font-size: 11px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}
.app-version a {
  color: inherit;
}
.app-version a:hover {
  color: var(--el-color-primary);
}
.app-version__tag {
  color: var(--el-text-color-secondary);
  border: 1px solid var(--ui-hairline);
  border-radius: 4px;
  padding: 0 5px;
  line-height: 16px;
}
</style>
