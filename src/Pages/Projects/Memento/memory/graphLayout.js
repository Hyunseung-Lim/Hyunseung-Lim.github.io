/**
 * Similarity-graph layout and hull geometry, ported from memory-cluster-graph.tsx in the Memento repo.
 * Start positions come from the precomputed embedding projection (memory.position); memories without one get a
 * deterministic text-hash position, as in the original fallback. A force layout over the similarity edges then
 * settles the nodes, with a weak pull toward each cluster's centroid.
 */

const LAYOUT_ITERATIONS = 260;

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const hashNumber = (value, salt) => {
  let hash = 2166136261 + salt;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) / 4294967295) * 2 - 1;
};

const basePosition = (item) =>
  Array.isArray(item.position) && item.position.length === 2
    ? { x: item.position[0], y: item.position[1] }
    : {
        x: hashNumber(`${item.id}:${item.semantic}`, 11),
        y: hashNumber(`${item.id}:${item.episodic}:${item.input}`, 29)
      };

const quantile = (sorted, q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : 0);

/** Maps edge weights to 0..1 between their 5th and 95th percentiles. */
export const edgeWeightNormalizer = (weights) => {
  const sorted = weights.filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return () => 0.5;
  const lower = quantile(sorted, 0.05);
  const range = quantile(sorted, 0.95) - lower;
  if (Math.abs(range) < 0.000001) return () => 0.65;
  return (weight) => clamp((weight - lower) / range, 0, 1);
};

const normalize = (points) => {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs, -1);
  const maxX = Math.max(...xs, 1);
  const minY = Math.min(...ys, -1);
  const maxY = Math.max(...ys, 1);
  const rangeX = maxX === minX ? 1 : maxX - minX;
  const rangeY = maxY === minY ? 1 : maxY - minY;
  return points.map((point) => ({ x: ((point.x - minX) / rangeX) * 2 - 1, y: ((point.y - minY) / rangeY) * 2 - 1 }));
};

/** Returns Map<itemId, { x, y }> in layout space (y up). */
export const layoutSimilarityGraph = (items, clusters, edges) => {
  const base = items.map(basePosition);
  const indexById = new Map(items.map((item, index) => [item.id, index]));
  const layoutEdges = edges
    .filter((edge) => edge.sourceId !== edge.targetId && Number.isFinite(edge.weight))
    .map((edge) => ({ source: indexById.get(edge.sourceId), target: indexById.get(edge.targetId), weight: edge.weight }))
    .filter((edge) => edge.source != null && edge.target != null);

  if (items.length < 2 || layoutEdges.length === 0) {
    return new Map(items.map((item, index) => [item.id, base[index]]));
  }

  const clusterByItemId = new Map();
  clusters.forEach((cluster) => cluster.itemIds.forEach((id) => clusterByItemId.set(id, cluster.id)));
  const nodes = normalize(base).map((point, index) => ({
    ...point,
    vx: 0,
    vy: 0,
    clusterId: clusterByItemId.get(items[index].id) ?? 'unclustered'
  }));
  const normalizeWeight = edgeWeightNormalizer(layoutEdges.map((edge) => edge.weight));

  for (let iteration = 0; iteration < LAYOUT_ITERATIONS; iteration += 1) {
    const cooling = 1 - (iteration / LAYOUT_ITERATIONS) * 0.72;

    for (let a = 0; a < nodes.length; a += 1) {
      for (let b = a + 1; b < nodes.length; b += 1) {
        const dx = nodes[b].x - nodes[a].x;
        const dy = nodes[b].y - nodes[a].y;
        const distanceSquared = Math.max(dx * dx + dy * dy, 0.008);
        const distance = Math.sqrt(distanceSquared);
        const force = Math.min(0.018, 0.0048 / distanceSquared) * cooling;
        const fx = (dx / distance) * force;
        const fy = (dy / distance) * force;
        nodes[a].vx -= fx;
        nodes[a].vy -= fy;
        nodes[b].vx += fx;
        nodes[b].vy += fy;
      }
    }

    layoutEdges.forEach((edge) => {
      const source = nodes[edge.source];
      const target = nodes[edge.target];
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      const distance = Math.max(Math.sqrt(dx * dx + dy * dy), 0.001);
      const weight = normalizeWeight(edge.weight);
      const targetDistance = 0.2 + (1 - weight) * 0.48;
      const force = (distance - targetDistance) * (0.03 + weight * 0.032) * cooling;
      const fx = (dx / distance) * force;
      const fy = (dy / distance) * force;
      source.vx += fx;
      source.vy += fy;
      target.vx -= fx;
      target.vy -= fy;
    });

    const sums = new Map();
    nodes.forEach((node) => {
      const sum = sums.get(node.clusterId) ?? { x: 0, y: 0, count: 0 };
      sum.x += node.x;
      sum.y += node.y;
      sum.count += 1;
      sums.set(node.clusterId, sum);
    });
    nodes.forEach((node) => {
      const sum = sums.get(node.clusterId);
      if (sum && sum.count > 1) {
        node.vx += (sum.x / sum.count - node.x) * 0.0025 * cooling;
        node.vy += (sum.y / sum.count - node.y) * 0.0025 * cooling;
      }
      node.vx += -node.x * 0.0012 * cooling;
      node.vy += -node.y * 0.0012 * cooling;
      const softBound = 2.15;
      const overflowX = Math.max(0, Math.abs(node.x) - softBound);
      const overflowY = Math.max(0, Math.abs(node.y) - softBound);
      if (overflowX > 0) node.vx -= Math.sign(node.x) * overflowX * 0.04 * cooling;
      if (overflowY > 0) node.vy -= Math.sign(node.y) * overflowY * 0.04 * cooling;
      node.x += clamp(node.vx, -0.075, 0.075);
      node.y += clamp(node.vy, -0.075, 0.075);
      node.vx *= 0.82;
      node.vy *= 0.82;
    });
  }

  return new Map(items.map((item, index) => [item.id, { x: nodes[index].x, y: nodes[index].y }]));
};

/** Node radius from retention, relative to the range of retentions on screen. */
export const radiusForWeight = (items) => {
  const weights = items.map((item) => item.weight).filter((weight) => weight != null && Number.isFinite(weight));
  const min = weights.length ? Math.min(...weights) : null;
  const range = weights.length ? Math.max(...weights) - min : 0;
  return (weight) => {
    if (weight == null || !Number.isFinite(weight) || range < 0.02 || min == null) return 5;
    return 3.8 + Math.sqrt(clamp((weight - min) / range, 0, 1)) * 6.1;
  };
};

const cross = (origin, a, b) => (a.x - origin.x) * (b.y - origin.y) - (a.y - origin.y) * (b.x - origin.x);

export const convexHull = (points) => {
  if (points.length <= 2) return points;
  const sorted = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const lower = [];
  sorted.forEach((point) => {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) lower.pop();
    lower.push(point);
  });
  const upper = [];
  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const point = sorted[index];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) upper.pop();
    upper.push(point);
  }
  upper.pop();
  lower.pop();
  return [...lower, ...upper];
};

/** Hull of a cluster's screen points, pushed 14% outward from the centroid (original drawClusterArea). */
export const expandedHull = (points) => {
  const centroid = points.reduce(
    (acc, point) => ({ x: acc.x + point.x / points.length, y: acc.y + point.y / points.length }),
    { x: 0, y: 0 }
  );
  return convexHull(points).map((point) => ({
    x: centroid.x + (point.x - centroid.x) * 1.14,
    y: centroid.y + (point.y - centroid.y) * 1.14
  }));
};
