<script setup lang="ts">
import { ref } from 'vue';
import { useSettingsStore } from '@/stores/settings';

const settings = useSettingsStore();

const TIMEZONES = [
  'UTC',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
];

const currentValue = ref(settings.timezone || 'UTC');

function onChange(value: string) {
  currentValue.value = value;
  settings.timezone = value;
}
</script>

<template>
  <el-select
    :model-value="currentValue"
    size="small"
    style="width: 160px"
    @update:model-value="onChange"
  >
    <el-option v-for="tz in TIMEZONES" :key="tz" :label="tz" :value="tz" />
  </el-select>
</template>