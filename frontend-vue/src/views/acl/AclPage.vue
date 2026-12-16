<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useI18n } from 'vue-i18n';
import { aclApiClient } from '@/api/client';
import { useQuery } from '@tanstack/vue-query';
import type { KafkaAcl } from '@/generated-sources';

const route = useRoute();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));

const searchInput = ref(String(route.query.q || ''));

const aclsQuery = useQuery({
  queryKey: ['acls', clusterName.value, searchInput.value],
  queryFn: () =>
    aclApiClient.listAcls({
      clusterName: clusterName.value,
      search: searchInput.value || undefined,
    }),
  refetchInterval: 10000,
});

const acls = computed(() => (aclsQuery.data.value as unknown as KafkaAcl[]) || []);

watch(searchInput, () => {
  aclsQuery.refetch();
});

const { t } = useI18n();

async function deleteAcl(acl: KafkaAcl) {
  await ElMessageBox.confirm(
    t('acl.deleteConfirm', { principal: acl.principal }),
    t('acl.deleteAcl'),
    { type: 'warning', confirmButtonText: t('common.ok'), cancelButtonText: t('common.cancel') }
  );
  try {
    await aclApiClient.deleteAcl({
      clusterName: clusterName.value,
      kafkaAcl: acl as never,
    });
    ElMessage.success('ACL entry deleted');
    aclsQuery.refetch();
  } catch (e) {
    ElMessage.error(
      `Failed to delete ACL: ${e instanceof Error ? e.message : String(e)}`
    );
  }
}

async function downloadCsv() {
  const csv = await aclApiClient.getAclAsCsv({
    clusterName: clusterName.value,
    search: searchInput.value || undefined,
  });
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `acls-${clusterName.value}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
</script>

<template>
  <div class="page-container">
    <div class="acl-header">
      <h2 class="page-title">ACL</h2>
      <div class="acl-header__actions">
        <el-button
          type="primary"
          @click="router.push(`/clusters/${clusterName}/acl/create-new-acl`)"
        >
          Create an ACL
        </el-button>
        <el-button @click="downloadCsv">{{ $t('topics.downloadCsv') }}</el-button>
      </div>
    </div>

    <el-input
      v-model="searchInput"
      :placeholder="$t('acl.searchByPrincipal')"
      clearable
      class="acl-search"
    />

    <el-table :data="acls" v-loading="aclsQuery.isLoading.value">
      <el-table-column prop="principal" :label="$t('acl.principal')" min-width="180" />
      <el-table-column prop="host" :label="$t('common.host')" min-width="140" />
      <el-table-column prop="operation" :label="$t('acl.operation')" width="150" />
      <el-table-column prop="permission" :label="$t('acl.permission')" width="130" />
      <el-table-column prop="resourceType" :label="$t('acl.resourceType')" width="150" />
      <el-table-column prop="resourceName" :label="$t('acl.resourceName')" min-width="170" />
      <el-table-column prop="namePatternType" :label="$t('acl.pattern')" width="150" />
      <el-table-column :label="$t('common.actions')" width="120">
        <template #default="{ row }">
          <el-button size="small" text type="danger" @click="deleteAcl(row as unknown as KafkaAcl)">
            Delete
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<style scoped>
.acl-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.acl-header__actions {
  display: flex;
  gap: 8px;
}
.acl-search {
  max-width: 320px;
  margin-bottom: 8px;
}
</style>