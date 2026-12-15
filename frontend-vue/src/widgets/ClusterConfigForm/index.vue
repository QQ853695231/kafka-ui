<script setup lang="ts">
import { reactive, ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { appConfigApiClient } from '@/api/client';
import type { ClusterConfigFormModel } from './types';
import { CLUSTER_CONFIG_FORM_DEFAULTS } from './types';
import { Close } from '@element-plus/icons-vue';
import { transformFormDataToPayload } from './utils/transformFormDataToPayload';

const props = defineProps<{
  hasCustomConfig?: boolean;
  initialValues?: Partial<ClusterConfigFormModel>;
}>();

const router = useRouter();
const submitting = ref(false);

const AUTH_METHODS = [
  'SASL/JAAS',
  'SASL/GSSAPI',
  'SASL/OAUTHBEARER',
  'SASL/PLAIN',
  'SASL/SCRAM-256',
  'SASL/SCRAM-512',
  'Delegation tokens',
  'SASL/LDAP',
  'SASL/AWS IAM',
  'SASL/Azure Entra',
  'SASL/GCP IAM',
  'mTLS',
];

const form = reactive<ClusterConfigFormModel>({
  name: '',
  readOnly: false,
  ...CLUSTER_CONFIG_FORM_DEFAULTS,
  truststore: { location: '', password: '' },
  auth: {
    isActive: '',
    method: 'SASL/JAAS',
    securityProtocol: 'SASL_PLAINTEXT',
    props: {},
    keystore: { location: '', password: '' },
  },
  schemaRegistry: { isActive: '', isAuth: false, url: '', username: '', password: '' },
  ksql: { isActive: '', isAuth: false, url: '', username: '', password: '' },
  metrics: { isActive: '', type: '', port: '', isAuth: false, username: '', password: '' },
  customAuth: {},
  ...props.initialValues,
} as ClusterConfigFormModel);

const formRef = ref();
const rules = {
  name: [
    { required: true, message: 'Name is required', trigger: 'blur' },
    { pattern: /^[a-zA-Z0-9._-]+$/, message: 'Alphanumeric, ., _, - only', trigger: 'blur' },
  ],
};

const bootstrapServersValid = computed(() =>
  form.bootstrapServers.every((b) => b.host && b.port)
);

async function loadInitialFromServer() {
  if (props.initialValues?.name) return;
  try {
    const config = await appConfigApiClient.getCurrentConfig();
    const hasClusters = Boolean(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (config as any)?.properties?.kafka?.clusters?.length
    );
    if (hasClusters) {
      // editing an existing cluster is handled by ClusterConfigPage;
      // the creation form always starts empty
    }
  } catch {
    // config endpoint unavailable — dynamic config disabled
  }
}

onMounted(loadInitialFromServer);

async function fetchCurrentConfig() {
  return appConfigApiClient.getCurrentConfig();
}

async function submit() {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid || !bootstrapServersValid.value) {
    ElMessage.error('Please fill all required fields');
    return;
  }

  submitting.value = true;
  try {
    const normalized: ClusterConfigFormModel = {
      ...form,
      bootstrapServers: form.bootstrapServers ?? [{ host: '', port: '' }],
    };
    const cluster = transformFormDataToPayload(normalized);
    const existingConfig = await fetchCurrentConfig();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cfg = existingConfig as unknown as Record<string, any>;
    const existingClusters = cfg?.properties?.kafka?.clusters || [];
    const clusters = [...existingClusters, cluster];
    const newConfig = {
      ...cfg,
      properties: {
        ...cfg?.properties,
        kafka: { clusters },
      },
    };
    await appConfigApiClient.restartWithConfig({
      restartRequest: { config: newConfig },
    });
    ElMessage.success('Cluster configuration saved. Restarting context...');
    router.push('/');
  } catch (e) {
    ElMessage.error(
      `Failed to save cluster configuration: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    submitting.value = false;
  }
}

function cancel() {
  router.push('/');
}

async function deleteCluster() {
  if (!props.initialValues?.name) return;
  await ElMessageBox.confirm(
    `Are you sure you want to delete cluster ${props.initialValues.name}?`,
    'Confirmation',
    { type: 'warning' }
  );
  try {
    const cfg = (await fetchCurrentConfig()) as unknown as Record<string, any>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const clusters = ((cfg?.properties as any)?.kafka?.clusters || []).filter(
      (c: Record<string, unknown>) => c.name !== props.initialValues?.name
    );
    const newConfig = {
      ...cfg,
      properties: {
        ...cfg.properties,
        kafka: { clusters },
      },
    };
    await appConfigApiClient.restartWithConfig({
      restartRequest: { config: newConfig },
    });
    ElMessage.success('Cluster deleted. Restarting context...');
    router.push('/');
  } catch (e) {
    ElMessage.error(
      `Failed to delete cluster: ${e instanceof Error ? e.message : String(e)}`
    );
  }
}

function addBootstrapServer() {
  form.bootstrapServers.push({ host: '', port: '' });
}
function removeBootstrapServer(index: number) {
  form.bootstrapServers.splice(index, 1);
}

function addKafkaConnect() {
  if (!form.kafkaConnect) form.kafkaConnect = [];
  form.kafkaConnect.push({
    name: '',
    address: '',
    isAuth: false,
  });
}
function removeKafkaConnect(index: number) {
  form.kafkaConnect?.splice(index, 1);
}

function addSerde() {
  if (!form.serde) form.serde = [];
  form.serde.push({ properties: [] });
}
function removeSerde(index: number) {
  form.serde?.splice(index, 1);
}

function addMasking() {
  if (!form.masking) form.masking = [];
  form.masking.push({});
}
function removeMasking(index: number) {
  form.masking?.splice(index, 1);
}
</script>

<template>
  <div class="page-container">
    <h3 class="config-form-title">
      {{ props.initialValues?.name ? 'Edit cluster' : 'Add a new cluster' }}
    </h3>

    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" class="cluster-form">
      <el-divider content-position="left">Kafka cluster</el-divider>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="Cluster name" prop="name" required>
            <el-input v-model="form.name" placeholder="Name of your cluster" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="Read-only mode">
            <el-switch v-model="form.readOnly" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item label="Bootstrap servers" required>
        <div
          v-for="(server, index) in form.bootstrapServers"
          :key="index"
          class="bootstrap-server-row"
        >
          <el-input v-model="server.host" placeholder="Host" class="bootstrap-server-row__host" />
          <el-input v-model="server.port" placeholder="Port" class="bootstrap-server-row__port" />
          <el-button
            text
            type="danger"
            :disabled="form.bootstrapServers.length === 1"
            @click="removeBootstrapServer(index)"
          >
            <el-icon :size="12"><Close /></el-icon>
          </el-button>
        </div>
        <el-button text type="primary" @click="addBootstrapServer">+ Add bootstrap server</el-button>
      </el-form-item>

      <el-divider content-position="left">SSL / Authentication (optional)</el-divider>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="Truststore location">
            <el-input v-model="form.truststore.location" placeholder="/path/to/truststore.jks" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="Truststore password">
            <el-input v-model="form.truststore.password" type="password" show-password />
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item label="Authentication method">
        <el-select v-model="form.auth.method" clearable placeholder="None">
          <el-option v-for="method in AUTH_METHODS" :key="method" :label="method" :value="method" />
        </el-select>
      </el-form-item>

      <el-form-item v-if="form.auth.isActive" label="Security protocol">
        <el-select v-model="form.auth.securityProtocol">
          <el-option label="SASL_SSL" value="SASL_SSL" />
          <el-option label="SASL_PLAINTEXT" value="SASL_PLAINTEXT" />
        </el-select>
      </el-form-item>

      <template v-if="form.auth.isActive">
        <el-row v-if="['SASL/PLAIN', 'SASL/SCRAM-256', 'SASL/SCRAM-512', 'SASL/LDAP'].includes(form.auth.method)" :gutter="16">
          <el-col :span="12">
            <el-form-item label="Username">
              <el-input v-model="form.auth.props.username" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Password">
              <el-input v-model="form.auth.props.password" type="password" show-password />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item v-if="form.auth.method === 'SASL/JAAS'" label="sasl.jaas.config">
          <el-input v-model="form.auth.props.saslJaasConfig" type="textarea" />
        </el-form-item>
        <el-form-item v-if="form.auth.method === 'SASL/JAAS'" label="sasl.mechanism">
          <el-input v-model="form.auth.props.saslMechanism" />
        </el-form-item>
        <el-form-item v-if="form.auth.method === 'mTLS'" label="Keystore location">
          <el-input v-model="form.auth.keystore.location" />
        </el-form-item>
        <el-form-item v-if="form.auth.method === 'mTLS'" label="Keystore password">
          <el-input v-model="form.auth.keystore.password" type="password" show-password />
        </el-form-item>
      </template>

      <el-divider content-position="left">Custom properties (optional)</el-divider>
      <el-alert type="info" :closable="false" show-icon>
        Use "." between property parts, e.g. security___protocol → security.protocol
      </el-alert>

      <el-divider content-position="left">Schema registry (optional)</el-divider>
      <el-form-item label="Schema registry URL">
        <el-input v-model="form.schemaRegistry.url" placeholder="http://schema-registry:8081" />
      </el-form-item>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="Username">
            <el-input v-model="form.schemaRegistry.username" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="Password">
            <el-input v-model="form.schemaRegistry.password" type="password" show-password />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">ksqlDB (optional)</el-divider>
      <el-form-item label="ksqlDB server URL">
        <el-input v-model="form.ksql.url" placeholder="http://ksqldb:8088" />
      </el-form-item>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="Username">
            <el-input v-model="form.ksql.username" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="Password">
            <el-input v-model="form.ksql.password" type="password" show-password />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">Kafka Connect (optional)</el-divider>
      <div v-for="(connect, index) in form.kafkaConnect" :key="index" class="list-row">
        <el-input v-model="connect.name" placeholder="Connect name" />
        <el-input v-model="connect.address" placeholder="http://connect:8083" />
        <el-button text type="danger" @click="removeKafkaConnect(index)"><el-icon :size="12"><Close /></el-icon></el-button>
      </div>
      <el-button text type="primary" @click="addKafkaConnect">+ Add Kafka Connect</el-button>

      <el-divider content-position="left">Metrics (optional)</el-divider>
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="Metrics type">
            <el-select v-model="form.metrics.type" clearable placeholder="Select type">
              <el-option label="JMX" value="JMX" />
              <el-option label="PROMETHEUS" value="PROMETHEUS" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="Port">
            <el-input v-model="form.metrics.port" placeholder="9997" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">Serdes (optional)</el-divider>
      <div v-for="(serde, index) in form.serde" :key="index" class="list-row list-row--wide">
        <el-input v-model="serde.name" placeholder="Name" />
        <el-input v-model="serde.className" placeholder="Fully-qualified class name" />
        <el-input v-model="serde.filePath" placeholder="File path (optional)" />
        <el-button text type="danger" @click="removeSerde(index)"><el-icon :size="12"><Close /></el-icon></el-button>
      </div>
      <el-button text type="primary" @click="addSerde">+ Add serde</el-button>

      <el-divider content-position="left">Masking (optional)</el-divider>
      <div v-for="(mask, index) in form.masking" :key="index" class="masking-row">
        <el-select v-model="mask.type" placeholder="Type">
          <el-option label="MASK" value="MASK" />
          <el-option label="REMOVE" value="REMOVE" />
        </el-select>
        <el-input v-model="mask.fieldsNamePattern" placeholder="Fields name pattern" />
        <el-input v-model="mask.replacement" placeholder="Replacement" />
        <el-button text type="danger" @click="removeMasking(index)"><el-icon :size="12"><Close /></el-icon></el-button>
      </div>
      <el-button text type="primary" @click="addMasking">+ Add masking rule</el-button>

      <div class="cluster-form__actions">
        <el-button @click="cancel">Cancel</el-button>
        <el-button
          v-if="props.initialValues?.name && props.hasCustomConfig"
          type="danger"
          @click="deleteCluster"
        >
          Delete cluster
        </el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ props.initialValues?.name ? 'Apply changes' : 'Add cluster' }}
        </el-button>
      </div>
    </el-form>
  </div>
</template>

<style scoped>
.page-title {
  margin: 0 0 12px;
}
.config-form-title {
  margin: 4px 0 16px;
  font-size: 15px;
  line-height: 20px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}
.cluster-form {
  max-width: 960px;
}
.bootstrap-server-row {
  display: flex;
  gap: 8px;
  width: 100%;
  margin-bottom: 8px;
}
.bootstrap-server-row__host {
  flex: 3;
}
.bootstrap-server-row__port {
  flex: 1;
}
.list-row {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}
.list-row .el-input {
  min-width: 180px;
}
.list-row--wide .el-input {
  flex: 1;
}
.masking-row {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}
.cluster-form__actions {
  margin-top: 24px;
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
</style>