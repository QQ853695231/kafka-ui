import { computed, ref } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import type { Ref } from 'vue';
import { schemasApiClient as api } from '@/api/client';
import type {
  NewSchemaSubject,
} from '@/generated-sources';

export const schemaKeys = {
  all: (clusterName: string) => ['clusters', clusterName, 'schemas'] as const,
  details: (clusterName: string, subject: string) =>
    [...schemaKeys.all(clusterName), 'details', subject] as const,
  versions: (clusterName: string, subject: string) =>
    [...schemaKeys.details(clusterName, subject), 'versions'] as const,
};

export function useSchemas(params: Ref<{
  clusterName: string;
  page: number;
  perPage: number;
  search?: string;
  orderBy?: string;
  sortOrder?: string;
}>) {
  return useQuery({
    // computed key so vue-query re-fetches when filters change (see useTopics)
    queryKey: computed(() => [...schemaKeys.all(params.value.clusterName), params.value]),
    queryFn: () =>
      api.getSchemas({
        clusterName: params.value.clusterName,
        page: params.value.page,
        perPage: params.value.perPage,
        search: params.value.search || undefined,
        orderBy: params.value.orderBy as never,
        sortOrder: params.value.sortOrder as never,
      }),
    placeholderData: (prev) => prev,
  });
}

export function useLatestSchema(
  clusterName: Ref<string>,
  subject: Ref<string>
) {
  return useQuery({
    queryKey: schemaKeys.details(clusterName.value, subject.value),
    queryFn: () =>
      api.getLatestSchema({
        clusterName: clusterName.value,
        subject: subject.value,
      }),
  });
}

export function useSchemaVersions(
  clusterName: Ref<string>,
  subject: Ref<string>
) {
  return useQuery({
    queryKey: schemaKeys.versions(clusterName.value, subject.value),
    queryFn: () =>
      api.getAllVersionsBySubject({
        clusterName: clusterName.value,
        subject: subject.value,
      }),
  });
}

export function useCreateSchema(clusterName: Ref<string>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: NewSchemaSubject) =>
      api.createNewSchema({
        clusterName: clusterName.value,
        newSchemaSubject: data,
      }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: schemaKeys.all(clusterName.value) });
    },
  });
}

export function useGlobalCompatibilityLevel(clusterName: Ref<string>) {
  return useQuery({
    queryKey: [...schemaKeys.all(clusterName.value), 'global-compat'],
    queryFn: () =>
      api.getGlobalSchemaCompatibilityLevel({
        clusterName: clusterName.value,
      }),
  });
}

export function useUpdateGlobalCompatibilityLevel(clusterName: Ref<string>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (level: string) =>
      api.updateGlobalSchemaCompatibilityLevel({
        clusterName: clusterName.value,
        compatibilityLevel: level as never,
      }),
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: [...schemaKeys.all(clusterName.value), 'global-compat'],
      });
    },
  });
}