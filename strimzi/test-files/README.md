# Strimzi sample manifests for Headlamp testing

Kafka clusters, topics and users to try the plugin against a **real cluster**.
Strimzi 1.0 and later serve only the `kafka.strimzi.io/v1` API, and 0.x only
`v1beta2`, so each sample has a folder per Strimzi generation.

The samples follow the [examples in the upstream Strimzi Headlamp plugin repository](https://github.com/cesaroangelo/strimzi-headlamp/tree/main/examples).

## Prerequisites

- A Kubernetes cluster you can `kubectl apply` to
- [Strimzi Cluster Operator](https://strimzi.io/docs/operators/latest/deploying.html) installed, watching the `strimzi-headlamp-test` namespace
- About 2 GB of free memory for one Kafka cluster

## Layout

| Folder | Strimzi version | What you get |
|--------|-----------------|--------------|
| `strimzi-1/kraft/` | 1.0 and later | `strimzi-demo-kraft`: one node, two topics, SCRAM, TLS and ACL users |
| `strimzi-0/kraft/` | 0.40 to 0.51 | The same cluster, with the `v1beta2` API |
| `strimzi-0/zookeeper/` | 0.45 and earlier | `strimzi-demo-zk`: one broker, one ZooKeeper node, topics and users |
| `strimzi-1/invalid-version/` | 1.0 and later | `strimzi-demo-broken`: unsupported Kafka version, so it stays **Not Ready** |

Each folder has `kafka.yaml`, `topics.yaml` and `users.yaml`. The clusters use
ephemeral storage, SCRAM-SHA-512 and TLS authentication, and simple
authorization, so the sample users and their ACL rules take effect. No Kafka
version is set, so the operator uses its default.

To find your Strimzi version, check which API it serves:

```bash
kubectl get crd kafkas.kafka.strimzi.io -o jsonpath='{.spec.versions[?(@.served==true)].name}'
```

`v1` means Strimzi 1.0 or later; `v1beta2` means 0.x.

## Apply

1. Create the namespace:

   ```bash
   kubectl apply -f namespace.yaml
   ```

2. Apply **one** folder that matches your Strimzi version:

   ```bash
   kubectl apply -n strimzi-headlamp-test -f strimzi-1/kraft/
   ```

   The topics and users are applied together with the cluster. The operator
   creates them once the cluster is ready.

3. Wait until the cluster and its topics and users are Ready:

   ```bash
   kubectl get kafka,kafkatopic,kafkauser -n strimzi-headlamp-test -w
   ```

### Failed cluster

To see how the plugin shows a cluster that is not ready, also apply:

```bash
kubectl apply -n strimzi-headlamp-test -f strimzi-1/invalid-version/
```

## What to verify in Headlamp

- **Kafka**: list shows **KRaft** vs **ZooKeeper** mode; detail page listeners, storage, status
- **KafkaTopic**: list filters; create/edit/delete (against a **Ready** cluster)
- **KafkaUser**: SCRAM / TLS types; **View secret** for password; ACLs on detail
- **Cluster topology** (if enabled): graph for a ready cluster

## Cleanup

Delete the topics and users first, while the cluster still runs, so the
operator can remove them. Then delete the folders you applied:

```bash
kubectl delete -n strimzi-headlamp-test kafkatopic,kafkauser -l strimzi.io/cluster=strimzi-demo-kraft
kubectl delete -n strimzi-headlamp-test -f strimzi-1/kraft/ --ignore-not-found
kubectl delete -n strimzi-headlamp-test -f strimzi-1/invalid-version/ --ignore-not-found
```

For the ZooKeeper sample, use `strimzi.io/cluster=strimzi-demo-zk`.

Delete the namespace only if the Strimzi operator is not installed in it:

```bash
kubectl delete -f namespace.yaml
```

## Customization

- **Storage**: replace `ephemeral` with `persistent-claim` and set `size` / `class` per [Strimzi docs](https://strimzi.io/docs/operators/latest/full/configuring.html).
- **Versions**: set `spec.kafka.version` (and `metadataVersion` for KRaft) to a version your operator supports.
