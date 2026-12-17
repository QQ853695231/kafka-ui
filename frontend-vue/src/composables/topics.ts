import { computed, ref } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import type { Ref } from 'vue';
import { topicsApiClient as api, messagesApiClient } from '@/api/client';
import type {
  GetTopicsRequest,
  TopicCreation,
  TopicUpdate,
} from '@/generated-sources';

export const topicKeys = {
  all: (clusterName: string) => ['clusters', clusterName, 'topics'] as const,
  details: (clusterName: string, topicName: string) =>
    [...topicKeys.all(clusterName), 'details', topicName] as const,
};

export function useTopics(params: Ref<GetTopicsRequest>) {
  return useQuery({
    // computed key so vue-query re-fetches when any filter flips (a plain
    // snapshot taken at setup would never react)
    queryKey: computed(() => ['clusters', params.value.clusterName, 'topics', params.value]),
    queryFn: () => api.getTopics(params.value),
    placeholderData: (prev) => prev,
  });
}

export function useTopicDetails(
  clusterName: Ref<string>,
  topicName: Ref<string>
) {
  return useQuery({
    queryKey: topicKeys.details(clusterName.value, topicName.value),
    queryFn: () =>
      api.getTopicDetails({
        clusterName: clusterName.value,
        topicName: topicName.value,
      }),
    refetchInterval: 5000,
  });
}

export function useTopicConfigs(
  clusterName: Ref<string>,
  topicName: Ref<string>
) {
  return useQuery({
    queryKey: [
      ...topicKeys.details(clusterName.value, topicName.value),
      'configs',
    ],
    queryFn: () =>
      api.getTopicConfigs({
        clusterName: clusterName.value,
        topicName: topicName.value,
      }),
  });
}

export function useCreateTopic(clusterName: Ref<string>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: TopicCreation) =>
      api.createTopic({
        clusterName: clusterName.value,
        topicCreation: data,
      }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: topicKeys.all(clusterName.value) });
    },
  });
}

export function useUpdateTopic(
  clusterName: Ref<string>,
  topicName: Ref<string>
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: TopicUpdate) =>
      api.updateTopic({
        clusterName: clusterName.value,
        topicName: topicName.value,
        topicUpdate: data,
      }),
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: topicKeys.details(clusterName.value, topicName.value),
      });
    },
  });
}

export function useDeleteTopic(clusterName: Ref<string>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (topicName: string) =>
      api.deleteTopic({
        clusterName: clusterName.value,
        topicName,
      }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: topicKeys.all(clusterName.value) });
    },
  });
}

export function useIncreaseTopicPartitions(
  clusterName: Ref<string>,
  topicName: Ref<string>
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (partitions: number) =>
      api.increaseTopicPartitions({
        clusterName: clusterName.value,
        topicName: topicName.value,
        partitionsIncrease: { totalPartitionsCount: partitions },
      }),
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: topicKeys.details(clusterName.value, topicName.value),
      });
    },
  });
}

export function useChangeReplicationFactor(
  clusterName: Ref<string>,
  topicName: Ref<string>
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (totalReplicationFactor: number) =>
      api.changeReplicationFactor({
        clusterName: clusterName.value,
        topicName: topicName.value,
        replicationFactorChange: { totalReplicationFactor },
      }),
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: topicKeys.details(clusterName.value, topicName.value),
      });
    },
  });
}

export function useRecreateTopic(
  clusterName: Ref<string>,
  topicName: Ref<string>
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.recreateTopic({
        clusterName: clusterName.value,
        topicName: topicName.value,
      }),
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: topicKeys.details(clusterName.value, topicName.value),
      });
    },
  });
}

export function useTopicConnectors(
  clusterName: Ref<string>,
  topicName: Ref<string>
) {
  return useQuery({
    queryKey: [
      ...topicKeys.details(clusterName.value, topicName.value),
      'connectors',
    ],
    queryFn: () =>
      api.getTopicConnectors({
        clusterName: clusterName.value,
        topicName: topicName.value,
      }),
  });
}

export function useTopicAcls(
  clusterName: Ref<string>,
  topicName: Ref<string>
) {
  return useQuery({
    queryKey: [...topicKeys.details(clusterName.value, topicName.value), 'acls'],
    queryFn: () =>
      api.listTopicAcls({
        clusterName: clusterName.value,
        topicName: topicName.value,
      }),
  });
}

export function useClearTopicMessages(
  clusterName: Ref<string>,
  topicName: Ref<string>
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      messagesApiClient.deleteTopicMessages({
        clusterName: clusterName.value,
        topicName: topicName.value,
      }),
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: topicKeys.details(clusterName.value, topicName.value),
      });
    },
  });
}
