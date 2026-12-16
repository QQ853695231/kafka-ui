<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useSchemas, useGlobalCompatibilityLevel, useUpdateGlobalCompatibilityLevel } from '@/composables/schemas';
import type { SchemaSubject } from '@/generated-sources';

const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));

const searchInput = ref(String(route.query.q || ''));
const page = ref(Number(route.query.page) || 1);
const perPage = ref(Number(route.query.perPage) || 25);

const params = computed(() => ({
  clusterName: clusterName.value,
  page: page.value,
  perPage: perPage.value,
  search: searchInput.value || undefined,
}));

const schemasQuery = useSchemas(params);
const schemas = computed(() => schemasQuery.data.value || []);
interface SchemasPageResponse {
  pageCount?: number;
  schemas?: SchemaSubject[];
}
const schemasPaged = computed<SchemasPageResponse>(
  () =>
    (schemasQuery.data.value as unknown as SchemasPageResponse) ?? {
      pageCount: 0,
      schemas: [],
    }
);
const pageCount = computed(() => schemasPaged.value.pageCount || 0);

watch(searchInput, () => {
  page.value = 1;
});

const globalCompat = useGlobalCompatibilityLevel(clusterName);
const selectedLevel = computed(
  () => (globalCompat.data.value as unknown as { compatibility?: string })?.compatibility
);
const updateGlobalLevel = useUpdateGlobalCompatibilityLevel(clusterName);

function changeGlobalLevel(level: string) {
  updateGlobalLevel.mutateAsync(level as never).then(() => {
    ElMessage.success(`Global compatibility level changed to ${level}`);
  });
}
</script>

<template>
  <div class="page-container">
    <div class="schemas-header">
      <h2 class="page-title">{{ $t('nav.schemaRegistry') }}</h2>
      <div class="schemas-header__actions">
        <el-select
          v-if="selectedLevel"
          :model-value="selectedLevel"
          :placeholder="$t('schemas.globalCompatibility')"
          style="width: 220px"
          @update:model-value="changeGlobalLevel"
        >
          <el-option label="BACKWARD" value="BACKWARD" />
          <el-option label="BACKWARD_TRANSITIVE" value="BACKWARD_TRANSITIVE" />
          <el-option label="FORWARD" value="FORWARD" />
          <el-option label="FORWARD_TRANSITIVE" value="FORWARD_TRANSITIVE" />
          <el-option label="FULL" value="FULL" />
          <el-option label="FULL_TRANSITIVE" value="FULL_TRANSITIVE" />
          <el-option label="NONE" value="NONE" />
        </el-select>
        <el-button
          type="primary"
          @click="router.push(`/clusters/${clusterName}/schemas/create-new`)"
        >
          {{ $t('schemas.createSchema') }}
        </el-button>
      </div>
    </div>

    <el-input
      v-model="searchInput"
      :placeholder="$t('schemas.searchBySubject')"
      clearable
      class="schemas-search"
    />

    <el-table
      :data="schemasPaged.schemas"
      v-loading="schemasQuery.isFetching.value"
    >
      <el-table-column prop="id" :label="$t('schemas.id')" width="90" />
      <el-table-column :label="$t('schemas.subject')" min-width="240">
        <template #default="{ row }">
          <span
            class="schema-link"
            @click="
              router.push(
                `/clusters/${clusterName}/schemas/${encodeURIComponent(row.subject)}`
              )
            "
          >
            {{ row.subject }}
          </span>
        </template>
      </el-table-column>
      <el-table-column prop="version" :label="$t('schemas.version')" width="110" />
      <el-table-column prop="schemaType" :label="$t('schemas.schemaType')" width="140" />
      <el-table-column prop="compatibilityLevel" :label="$t('schemas.compatibility')" width="180" />
      <el-table-column prop="topic" :label="$t('schemas.topic')" min-width="140" />
    </el-table>

    <div class="schemas-pagination">
      <el-pagination
        :current-page="page"
        :page-size="perPage"
        :page-sizes="[10, 25, 50]"
        :total="pageCount * perPage"
        layout="prev, pager, next, sizes"
        @current-change="(p: number) => (page = p)"
        @size-change="(size: number) => { perPage = size; page = 1 }"
      />
    </div>
  </div>
</template>

<style scoped>
.schemas-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.schemas-header__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
.schemas-search {
  max-width: 320px;
  margin-bottom: 8px;
}
.schema-link {
  color: var(--el-color-primary);
  cursor: pointer;
}
.schemas-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 8px;
}
</style>