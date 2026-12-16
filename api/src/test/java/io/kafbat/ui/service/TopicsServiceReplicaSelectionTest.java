package io.kafbat.ui.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.apache.kafka.common.Node;
import org.junit.jupiter.api.Test;

class TopicsServiceReplicaSelectionTest {

  private Node node(int id, String rack) {
    // host/port are irrelevant for selection; rack carries the placement info
    return new Node(id, "broker-" + id, 9092, rack);
  }

  @Test
  void ordersByUsageWhenNoRackMetadata() {
    List<Integer> ordered = TopicsService.orderAddCandidates(
        List.of(node(1, null), node(2, null), node(3, null)),
        Map.of(1, 5, 2, 2, 3, 2),
        List.of(1));
    // usage asc, broker id as tie-break
    assertThat(ordered).containsExactly(2, 3, 1);
  }

  @Test
  void prefersBrokersInRacksWithoutExistingReplica() {
    List<Integer> ordered = TopicsService.orderAddCandidates(
        List.of(node(1, "a"), node(2, "a"), node(3, "b"), node(4, "b")),
        // broker 3 has the highest usage but sits in an unused rack "b"
        Map.of(1, 1, 2, 1, 3, 9, 4, 9),
        List.of(1));
    // rack "b" brokers first (rack diversity), then rack "a" brokers;
    // usage ordering preserved within each group
    assertThat(ordered).startsWith(3, 4);
    assertThat(ordered.subList(2, 4)).containsExactly(1, 2);
  }

  @Test
  void keepsUsageOrderInsideRackGroups() {
    List<Integer> ordered = TopicsService.orderAddCandidates(
        List.of(node(1, "a"), node(2, "b"), node(3, "b"), node(4, "b")),
        Map.of(1, 0, 2, 3, 3, 1, 4, 2),
        List.of(1));
    // rack "b" brokers ordered by usage: 3 (1) < 4 (2) < 2 (3)
    assertThat(ordered).containsExactly(3, 4, 2, 1);
  }

  @Test
  void nullRackBrokersCountAsOneGroup() {
    List<Integer> ordered = TopicsService.orderAddCandidates(
        List.of(node(1, "a"), node(2, null), node(3, null)),
        Map.of(1, 1, 2, 2, 3, 3),
        List.of(1));
    // brokers without rack have no occupied-rack conflict -> rack-diverse group first
    assertThat(ordered).containsExactly(2, 3, 1);
  }
}
