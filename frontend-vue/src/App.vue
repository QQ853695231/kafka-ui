<script setup lang="ts">
import { computed } from 'vue';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import enUs from 'element-plus/es/locale/lang/en';
import { useSettingsStore } from '@/stores/settings';

// instantiate once so theme side effects apply from app boot
const settings = useSettingsStore();
const elLocale = computed(() => (settings.locale === 'zh-CN' ? zhCn : enUs));
</script>

<template>
  <el-config-provider :size="settings.componentSize" :z-index="3000" :locale="elLocale">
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