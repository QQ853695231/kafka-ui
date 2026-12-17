import { computed, ref } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import type { Ref } from 'vue';
import { consumerGroupsApiClient as api } from '@/api/client';
import type { ConsumerGroupOffsetsReset } from '@/generated-sources';

export const consumerGroupKeys = {
  all: (clusterName: string) => ['clusters', clusterName, 'consumer-groups'] as const,
  details: (clusterName: string, groupId: string) =>
    [...consumerGroupKeys.all(clusterName), 'details', groupId] as const,
};

export function useConsumerGroupsPage(params: Ref<{
  clusterName: string;
  page: number;
  perPage: number;
  search?: string;
  orderBy?: string;
  sortOrder?: string;
  state?: string;
}>) {
  return useQuery({
    // computed key so vue-query re-fetches when filters change (see useTopics)
    queryKey: computed(() => [...consumerGroupKeys.all(params.value.clusterName), params.value]),
    queryFn: () =>
      api.getConsumerGroupsPage({
        clusterName: params.value.clusterName,
        page: params.value.page,
        perPage: params.value.perPage,
        search: params.value.search || undefined,
        orderBy: params.value.orderBy as never,
        sortOrder: params.value.sortOrder as never,
        state: params.value.state as never,
      }),
    placeholderData: (prev) => prev,
  });
}

export function useConsumerGroupDetails(
  clusterName: Ref<string>,
  groupId: Ref<string>
) {
  return useQuery({
    queryKey: consumerGroupKeys.details(clusterName.value, groupId.value),
    queryFn: () =>
      api.getConsumerGroup({
        clusterName: clusterName.value,
        id: groupId.value,
      }),
    refetchInterval: 5000,
  });
}

export function useTopicConsumerGroups(
  clusterName: Ref<string>,
  topicName: Ref<string>
) {
  return useQuery({
    queryKey: [
      ...consumerGroupKeys.all(clusterName.value),
      'topic',
      topicName.value,
    ],
    queryFn: () =>
      api.getTopicConsumerGroups({
        clusterName: clusterName.value,
        topicName: topicName.value,
      }),
  });
}

export function useDeleteConsumerGroup(clusterName: Ref<string>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (groupId: string) =>
      api.deleteConsumerGroup({ clusterName: clusterName.value, id: groupId }),
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: consumerGroupKeys.all(clusterName.value),
      });
    },
  });
}

export function useDeleteConsumerGroupOffsets(
  clusterName: Ref<string>,
  groupId: Ref<string>
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (topicName: string) =>
      api.deleteConsumerGroupOffsets({
        clusterName: clusterName.value,
        id: groupId.value,
        topicName,
      }),
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: consumerGroupKeys.details(clusterName.value, groupId.value),
      });
    },
  });
}

export function useResetConsumerGroupOffsets(
  clusterName: Ref<string>,
  groupId: Ref<string>
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (reset: ConsumerGroupOffsetsReset) =>
      api.resetConsumerGroupOffsets({
        clusterName: clusterName.value,
        id: groupId.value,
        consumerGroupOffsetsReset: reset,
      }),
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: consumerGroupKeys.details(clusterName.value, groupId.value),
      });
    },
  });
}
