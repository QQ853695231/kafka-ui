<template>
  <div class="error-page">
    <el-result
      :icon="status === 403 ? 'warning' : 'info'"
      :title="String(status)"
      :sub-title="text"
    >
      <template #extra>
        <el-button type="primary" @click="goHome">Back to Dashboard</el-button>
      </template>
    </el-result>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();

const status = computed(() => Number(route.meta.status ?? 404));
const text = computed(() =>
  status.value === 403 ? 'Access is Denied' : 'Page Not Found'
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