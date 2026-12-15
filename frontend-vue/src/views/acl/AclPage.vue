<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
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

async function deleteAcl(acl: KafkaAcl) {
  await ElMessageBox.confirm(
    `Delete ACL for principal ${acl.principal}?`,
    'Delete ACL',
    { type: 'warning' }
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
        <el-button @click="downloadCsv">Download CSV</el-button>
      </div>
    </div>

    <el-input
      v-model="searchInput"
      placeholder="Search by principal"
      clearable
      class="acl-search"
    />

    <el-table :data="acls" v-loading="aclsQuery.isLoading.value">
      <el-table-column prop="principal" label="Principal" min-width="180" />
      <el-table-column prop="host" label="Host" min-width="140" />
      <el-table-column prop="operation" label="Operation" width="150" />
      <el-table-column prop="permission" label="Permission" width="130" />
      <el-table-column prop="resourceType" label="Resource type" width="150" />
      <el-table-column prop="resourceName" label="Resource name" min-width="170" />
      <el-table-column prop="namePatternType" label="Pattern" width="150" />
      <el-table-column label="Actions" width="120">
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