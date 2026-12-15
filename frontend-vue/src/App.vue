<script setup lang="ts">
import { useSettingsStore } from '@/stores/settings';

// instantiate once so theme side effects apply from app boot
useSettingsStore();
</script>

<template>
  <el-config-provider size="small" :z-index="3000">
    <router-view />
  </el-config-provider>
</template>

<style>
html,
body,
#app {
  height: 100%;
  margin: 0;
  padding: 0;
}
body {
  font-family: 'Helvetica Neue', Helvetica, Arial, 'PingFang SC',
    'Microsoft YaHei', sans-serif;
  -webkit-font-smoothing: antialiased;
}
</style>