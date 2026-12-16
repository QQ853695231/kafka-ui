<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useI18n } from 'vue-i18n';
import { aclApiClient } from '@/api/client';
import { Close } from '@element-plus/icons-vue';

const route = useRoute();
const { t } = useI18n();
const router = useRouter();
const clusterName = computed(() => String(route.params.clusterName));

const aclType = ref('consumer');
const form = reactive({
  principal: 'User:',
  host: '*',
  consumerGroup: '',
  topicPattern: '',
  topicPrefix: '',
  topics: [] as { name: string; pattern: string }[],
  resourceType: 'TOPIC',
  resourceName: '',
  namePatternType: 'LITERAL',
  operation: 'READ',
  permission: 'ALLOW',
});

const creating = ref(false);

async function submitConsumer() {
  await aclApiClient.createConsumerAcl({
    clusterName: clusterName.value,
    createConsumerAcl: {
      principal: form.principal,
      host: form.host,
      consumerGroups: form.consumerGroup ? [form.consumerGroup] : undefined,
      topics: form.topics.map((t) => t.name),
    },
  });
}

async function submitProducer() {
  await aclApiClient.createProducerAcl({
    clusterName: clusterName.value,
    createProducerAcl: {
      principal: form.principal,
      host: form.host,
      topics: form.topics.map((t) => t.name),
    },
  });
}

async function submitStreamApp() {
  await aclApiClient.createStreamAppAcl({
    clusterName: clusterName.value,
    createStreamAppAcl: {
      principal: form.principal,
      host: form.host,
      inputTopics: form.topics.map((t) => t.name),
      outputTopics: [],
      applicationId: form.principal,
    },
  });
}

async function submitRaw() {
  await aclApiClient.createAcl({
    clusterName: clusterName.value,
    kafkaAcl: {
      principal: form.principal,
      host: form.host,
      operation: form.operation as never,
      permission: form.permission as never,
      resourceType: form.resourceType as never,
      resourceName: form.resourceName,
      namePatternType: form.namePatternType as never,
    },
  });
}

async function submit() {
  creating.value = true;
  try {
    if (aclType.value === 'consumer') await submitConsumer();
    else if (aclType.value === 'producer') await submitProducer();
    else if (aclType.value === 'streamapp') await submitStreamApp();
    else await submitRaw();
    ElMessage.success(t('acl.aclCreated'));
    router.push(`/clusters/${clusterName.value}/acl`);
  } catch (e) {
    ElMessage.error(
      `Failed to create ACL: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    creating.value = false;
  }
}

function addTopic() {
  form.topics.push({ name: '', pattern: 'LITERAL' });
}
function removeTopic(index: number) {
  form.topics.splice(index, 1);
}
</script>

<template>
  <div class="page-container">
    <div class="acl-new-header">
      <h2 class="page-title">{{ $t('acl.createNewAcl') }}</h2>
      <el-button text @click="router.push(`/clusters/${clusterName}/acl`)">
        ← {{ $t('acl.backToAcl') }}
      </el-button>
    </div>

    <el-tabs v-model="aclType">
      <el-tab-pane :label="$t('acl.consumer')" name="consumer" />
      <el-tab-pane :label="$t('acl.producer')" name="producer" />
      <el-tab-pane :label="$t('acl.streamApp')" name="streamapp" />
      <el-tab-pane :label="$t('acl.raw')" name="raw" />
    </el-tabs>

    <el-form label-position="top" class="acl-form">
      <el-form-item :label="$t('acl.principal')" required>
        <el-input v-model="form.principal" placeholder="User:username" />
      </el-form-item>
      <el-form-item :label="$t('common.host')" required>
        <el-input v-model="form.host" placeholder="*" />
      </el-form-item>

      <template v-if="['consumer', 'streamapp'].includes(aclType)">
        <el-form-item :label="$t('acl.consumerGroup')">
          <el-input v-model="form.consumerGroup" placeholder="Group name" />
        </el-form-item>
      </template>

      <template v-if="['consumer', 'producer', 'streamapp'].includes(aclType)">
        <el-divider content-position="left">{{ $t('nav.topics') }}</el-divider>
        <div v-for="(topic, index) in form.topics" :key="index" class="topic-row">
          <el-input v-model="topic.name" placeholder="Topic name" />
          <el-select v-model="topic.pattern" style="width: 160px">
            <el-option label="LITERAL" value="LITERAL" />
            <el-option label="PREFIXED" value="PREFIXED" />
          </el-select>
          <el-button text type="danger" @click="removeTopic(index)"><el-icon :size="12"><Close /></el-icon></el-button>
        </div>
        <el-button text type="primary" @click="addTopic">{{ $t('acl.addTopic') }}</el-button>
      </template>

      <template v-if="aclType === 'raw'">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item :label="$t('acl.resourceType')">
              <el-select v-model="form.resourceType">
                <el-option label="TOPIC" value="TOPIC" />
                <el-option label="GROUP" value="GROUP" />
                <el-option label="CLUSTER" value="CLUSTER" />
                <el-option label="TRANSACTIONAL_ID" value="TRANSACTIONAL_ID" />
                <el-option label="DELEGATION_TOKEN" value="DELEGATION_TOKEN" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="Resource name">
              <el-input v-model="form.resourceName" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="Pattern type">
              <el-select v-model="form.namePatternType">
                <el-option label="LITERAL" value="LITERAL" />
                <el-option label="PREFIXED" value="PREFIXED" />
                <el-option label="ANY" value="ANY" />
                <el-option label="MATCH" value="MATCH" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="Operation">
              <el-select v-model="form.operation">
                <el-option label="READ" value="READ" />
                <el-option label="WRITE" value="WRITE" />
                <el-option label="CREATE" value="CREATE" />
                <el-option label="DELETE" value="DELETE" />
                <el-option label="ALTER" value="ALTER" />
                <el-option label="DESCRIBE" value="DESCRIBE" />
                <el-option label="ALL" value="ALL" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Permission">
              <el-select v-model="form.permission">
                <el-option label="ALLOW" value="ALLOW" />
                <el-option label="DENY" value="DENY" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
      </template>

      <div class="acl-form__actions">
        <el-button @click="router.back()">{{ $t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="creating" @click="submit">
          {{ $t('acl.createAcl') }}
        </el-button>
      </div>
    </el-form>
  </div>
</template>

<style scoped>
.acl-new-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.acl-form {
  max-width: 720px;
}
.topic-row {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}
.acl-form__actions {
  margin-top: 16px;
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
</style>