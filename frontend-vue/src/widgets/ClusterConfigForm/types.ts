export type SecurityProtocol = 'SASL_SSL' | 'SASL_PLAINTEXT';

export type BootstrapServer = {
  host: string;
  port: string;
};

type WithKeystore = {
  keystore?: {
    location: string;
    password: string;
  };
};

type WithAuth = {
  isAuth: boolean;
  username?: string;
  password?: string;
};

type URLWithAuth = WithAuth &
  WithKeystore & {
    url?: string;
    isActive?: string;
  };

export type Serde = {
  name?: string;
  className?: string;
  filePath?: string;
  topicKeysPattern?: string;
  topicValuesPattern?: string;
  properties: {
    key: string;
    value: string;
  }[];
};

export type KafkaConnectEntry = WithAuth &
  WithKeystore & {
    name: string;
    address: string;
  };

export type Metrics = WithAuth &
  WithKeystore & {
    isActive?: string;
    type: string;
    port: string;
  };

export type MaskingEntry = {
  type?: string;
  fields?: { value: string }[];
  fieldsNamePattern?: string;
  maskingCharsReplacement?: { value: string }[];
  replacement?: string;
  topicKeysPattern?: string;
  topicValuesPattern?: string;
};

export type AuthMethod =
  | 'SASL/JAAS'
  | 'SASL/GSSAPI'
  | 'SASL/OAUTHBEARER'
  | 'SASL/PLAIN'
  | 'SASL/SCRAM-256'
  | 'SASL/SCRAM-512'
  | 'Delegation tokens'
  | 'SASL/LDAP'
  | 'SASL/AWS IAM'
  | 'SASL/Azure Entra'
  | 'SASL/GCP IAM'
  | 'mTLS';

export type ClusterConfigFormValues = {
  name: string;
  readOnly: boolean;
  bootstrapServers: BootstrapServer[];
  truststore?: {
    location: string;
    password: string;
  };
  auth?: WithKeystore & {
    isActive?: string;
    method: AuthMethod;
    securityProtocol: SecurityProtocol;
    props: Record<string, string>;
  };
  schemaRegistry?: URLWithAuth;
  ksql?: URLWithAuth;
  properties?: Record<string, string>;
  serde?: Serde[];
  kafkaConnect?: KafkaConnectEntry[];
  metrics?: Metrics;
  customAuth: Record<string, string>;
  masking?: MaskingEntry[];
};

export const CLUSTER_CONFIG_FORM_DEFAULTS: Partial<ClusterConfigFormValues> = {
  bootstrapServers: [{ host: '', port: '' }],
};

export type ClusterConfigFormModel = {
  name: string;
  readOnly: boolean;
  bootstrapServers: BootstrapServer[];
  truststore: { location: string; password: string };
  auth: {
    isActive: boolean;
    method: AuthMethod;
    securityProtocol: SecurityProtocol;
    props: Record<string, any>; // mixed: booleans (isAuth/storeKey) + strings
    keystore: { location: string; password: string };
  };
  schemaRegistry: {
    isActive: string;
    isAuth: boolean;
    url: string;
    username: string;
    password: string;
    keystore?: { location: string; password: string };
  };
  ksql: {
    isActive: string;
    isAuth: boolean;
    url: string;
    username: string;
    password: string;
    keystore?: { location: string; password: string };
  };
  metrics: {
    isActive: string;
    type: string;
    port: string;
    isAuth: boolean;
    username: string;
    password: string;
    keystore?: { location: string; password: string };
  };
  serde: Serde[];
  kafkaConnect: KafkaConnectEntry[];
  customAuth: Record<string, string>;
  masking: MaskingEntry[];
};
