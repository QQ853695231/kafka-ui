import { useMutation, useQuery } from '@tanstack/vue-query';
import type { Ref } from 'vue';
import { ksqlDbApiClient as api } from '@/api/client';
import type { KsqlCommandV2 } from '@/generated-sources';

export function useKsqlTables(clusterName: Ref<string>) {
  return useQuery({
    queryKey: ['ksql', 'tables', clusterName.value],
    queryFn: () => api.listTables({ clusterName: clusterName.value }),
    refetchInterval: 5000,
  });
}

export function useKsqlStreams(clusterName: Ref<string>) {
  return useQuery({
    queryKey: ['ksql', 'streams', clusterName.value],
    queryFn: () => api.listStreams({ clusterName: clusterName.value }),
    refetchInterval: 5000,
  });
}

export function useExecuteKsql(clusterName: Ref<string>) {
  return useMutation({
    mutationFn: (ksql: string) =>
      api.executeKsql({
        clusterName: clusterName.value,
        ksqlCommandV2: { ksql } as KsqlCommandV2,
      }),
  });
}

export function useOpenKsqlResponsePipe(clusterName: Ref<string>) {
  return useMutation({
    mutationFn: (pipeId: string) =>
      api.openKsqlResponsePipe({
        clusterName: clusterName.value,
        pipeId,
      }),
  });
}
