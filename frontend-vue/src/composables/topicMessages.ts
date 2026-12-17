import { ref, watch, onBeforeUnmount, type Ref } from 'vue';
import { fetchEventSource } from '@microsoft/fetch-event-source';
import {
  TopicMessage,
  TopicMessageConsuming,
  TopicMessageEvent,
  TopicMessageEventTypeEnum,
  PollingMode,
} from '@/generated-sources';

export interface MessagesQueryParams {
  mode?: PollingMode;
  limit?: number;
  timestamp?: number;
  offset?: number;
  partitions?: string;
  stringFilter?: string;
  keySerde?: string;
  valueSerde?: string;
  smartFilterId?: string;
  cursor?: string;
}

export interface UseTopicMessagesProps {
  clusterName: Ref<string>;
  topicName: Ref<string>;
  params: Ref<MessagesQueryParams>;
  autoStart?: boolean;
}

export function useTopicMessages({
  clusterName,
  topicName,
  params,
  autoStart = false,
}: UseTopicMessagesProps) {
  const messages = ref<TopicMessage[]>([]);
  const phase = ref<string>();
  const consumptionStats = ref<TopicMessageConsuming>();
  const isFetching = ref(false);
  const nextCursor = ref<string>();
  const connectionError = ref<string>();

  let abortController = new AbortController();

  function abortFetchData() {
    if (abortController.signal.aborted) return;
    isFetching.value = false;
    abortController.abort();
    abortController = new AbortController();
  }

  async function fetchData() {
    abortFetchData();
    isFetching.value = true;
    connectionError.value = undefined;
    messages.value = [];

    const requestParams = new URLSearchParams();
    const p = params.value;
    requestParams.set('limit', String(p.limit ?? 100));
    if (p.mode) requestParams.set('mode', p.mode);
    if (p.stringFilter) requestParams.set('stringFilter', p.stringFilter);
    if (p.keySerde) requestParams.set('keySerde', p.keySerde);
    if (p.valueSerde) requestParams.set('valueSerde', p.valueSerde);
    if (p.smartFilterId) requestParams.set('smartFilterId', p.smartFilterId);
    if (
      p.mode === PollingMode.TO_TIMESTAMP ||
      p.mode === PollingMode.FROM_TIMESTAMP
    ) {
      requestParams.set('timestamp', String(p.timestamp ?? 0));
    }
    if (p.mode === PollingMode.TO_OFFSET || p.mode === PollingMode.FROM_OFFSET) {
      requestParams.set('offset', String(p.offset ?? 0));
    }
    if (p.partitions) {
      requestParams.append('partitions', p.partitions);
    }
    if (p.cursor) {
      requestParams.set('cursor', p.cursor);
    }

    const query = requestParams.toString();
    const url = `/api/clusters/${encodeURIComponent(
      clusterName.value
    )}/topics/${encodeURIComponent(topicName.value)}/messages/v2${query ? `?${query}` : ''}`;

    try {
      await fetchEventSource(url, {
        method: 'GET',
        signal: abortController.signal,
        openWhenHidden: true,
        async onopen(response) {
          if (response.ok && response.status === 200) {
            messages.value = [];
          } else if (response.status >= 400 && response.status < 500) {
            connectionError.value = `Request failed with status ${response.status}`;
          }
        },
        onmessage(event) {
          if (!event.data) return;
          const parsedData: TopicMessageEvent = JSON.parse(event.data);
          const { message, consuming, cursor } = parsedData;

          if (nextCursor.value !== cursor?.id) {
            nextCursor.value = cursor?.id || undefined;
          }

          switch (parsedData.type) {
            case TopicMessageEventTypeEnum.MESSAGE:
              if (message) {
                if (p.mode === PollingMode.TAILING) {
                  messages.value = [message, ...messages.value];
                } else {
                  messages.value = [...messages.value, message];
                }
              }
              break;
            case TopicMessageEventTypeEnum.PHASE:
              if (parsedData.phase?.name) phase.value = parsedData.phase.name;
              break;
            case TopicMessageEventTypeEnum.CONSUMING:
              if (consuming) consumptionStats.value = consuming;
              break;
            case TopicMessageEventTypeEnum.DONE:
              isFetching.value = false;
              break;
            default:
              break;
          }
        },
        onclose() {
          isFetching.value = false;
          abortController = new AbortController();
        },
        onerror(err) {
          nextCursor.value = undefined;
          isFetching.value = false;
          connectionError.value = err?.message || 'Connection error';
          throw err; // stop default retry loop
        },
      });
    } catch (e) {
      // aborted — ignore
      const name = (e as Error)?.name;
      if (name !== 'AbortError') {
        isFetching.value = false;
      }
    }
  }

  if (autoStart) {
    watch(params, () => fetchData(), { deep: true, immediate: true });
  }

  onBeforeUnmount(abortFetchData);

  return {
    messages,
    phase,
    consumptionStats,
    isFetching,
    nextCursor,
    connectionError,
    fetchData,
    abortFetchData,
  };
}
