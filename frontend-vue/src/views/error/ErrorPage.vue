<template>
  <div class="error-page">
    <el-result
      :icon="status === 403 ? 'warning' : 'info'"
      :title="String(status)"
      :sub-title="text"
    >
      <template #extra>
        <el-button type="primary" @click="goHome">{{ $t('errors.backToDashboard') }}</el-button>
      </template>
    </el-result>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const status = computed(() => Number(route.meta.status ?? 404));
const text = computed(() =>
  status.value === 403 ? t('errors.accessDenied') : t('errors.notFound')
);

function goHome() {
  router.push('/');
}
</script>

<style scoped>
.error-page {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>