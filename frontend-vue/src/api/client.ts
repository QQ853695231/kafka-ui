import {
  AclsApi,
  ApplicationConfigApi,
  AuthorizationApi,
  BrokersApi,
  ClientQuotasApi,
  ClustersApi,
  Configuration,
  ConsumerGroupsApi,
  GraphsApi,
  KafkaConnectApi,
  KsqlApi,
  MessagesApi,
  PrometheusExposeApi,
  SchemasApi,
  TopicsApi,
  UnmappedApi,
} from '@/generated-sources';

export const apiClientConf = new Configuration({
  basePath: '',
  credentials: 'include',
});

export const ksqlDbApiClient = new KsqlApi(apiClientConf);
export const topicsApiClient = new TopicsApi(apiClientConf);
export const brokersApiClient = new BrokersApi(apiClientConf);
export const schemasApiClient = new SchemasApi(apiClientConf);
export const messagesApiClient = new MessagesApi(apiClientConf);
export const clustersApiClient = new ClustersApi(apiClientConf);
export const kafkaConnectApiClient = new KafkaConnectApi(apiClientConf);
export const consumerGroupsApiClient = new ConsumerGroupsApi(apiClientConf);
export const quotasApiClient = new ClientQuotasApi(apiClientConf);
export const graphsApiClient = new GraphsApi(apiClientConf);
export const aclApiClient = new AclsApi(apiClientConf);
export const authApiClient = new AuthorizationApi(apiClientConf);
export const appConfigApiClient = new ApplicationConfigApi(apiClientConf);
export const prometheusApiClient = new PrometheusExposeApi(apiClientConf);
export const internalApiClient = new UnmappedApi(apiClientConf);
