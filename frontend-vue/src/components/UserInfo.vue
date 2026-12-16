<script setup lang="ts">
import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { authApiClient } from '@/api/client';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const authQuery = useQuery({
  queryKey: ['userInfo'],
  queryFn: () => authApiClient.getUserAuthInfo(),
  staleTime: 60_000,
});

const username = computed(
  () =>
    (authQuery.data.value as unknown as { username?: string } | undefined)?.username
);

function logout() {
  window.location.href = '/logout';
}
</script>

<template>
  <el-dropdown v-if="username">
    <span class="userinfo">
      <el-icon><i /></el-icon>
      <span class="userinfo__name">{{ username }}</span>
      <span class="userinfo__arrow">▾</span>
    </span>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item @click="logout">{{ $t('auth.logout') }}</el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<style scoped>
.userinfo {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  color: var(--el-text-color-primary);
  font-size: 13px;
  outline: none;
}
.userinfo__arrow {
  color: var(--el-text-color-secondary);
}
</style>