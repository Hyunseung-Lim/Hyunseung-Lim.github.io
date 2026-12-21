/**
 * Data logic of the Memory Review screen, ported from the Memento repo
 * (renderSessionImpactGraph in src/app/main/[missionId]/page.tsx and the helpers in src/components/memory/).
 *
 * Website data (public/projects/memento/memory-review.json, version 3) is built by scripts/build_memento_review.py
 * from one study participant's logs:
 *   missions   { s0..s9: title }   s0 = onboarding, s1..s9 = the nine study sessions
 *   memories   [{ id, session, sourceType, action, semantic, episodic, input, original?, keywords?, preference?, position? }]
 *              session = mission the memory came from; input = English headline, original = the Korean text it
 *              translates; preference = 'like' | 'dislike'; position = 2D projection of the embedding
 *   sessions   one review per entry, in order: index 0 = after onboarding, 1..9 = after each study session
 *              [{ index, promotedIds, sessionArchivedIds, itemIds, clusters, edges, weights, inactive }]
 *              promotedIds = memories created since the previous review (diamonds, NEW, +n)
 *              sessionArchivedIds = memories archived since the previous review (-n)
 *              itemIds = memories active at the review (snapshot membership)
 *              clusters = [{ id, label, summary, relatedActions, itemIds, colorIndex }]; colorIndex is fixed per
 *              cluster lineage and unique within a review
 *              edges = [[sourceId, targetId, weight]], weights = { [id]: retention },
 *              inactive = { [id]: 'zero' | 'similar' | 'user' | ['user', reason] }
 */
export const DATA_VERSION = 3;

export const INACTIVE_GROUP_ID = 'session-inactive';

export const INACTIVE_GROUP_SUMMARY =
  'Memories deactivated by similar-memory cleanup, by decaying to zero retention, or by the user. They are not clustered.';

// Fig2 palette (first nine), extended to the 17 colors the study data needs: up to 16 clusters show at once, and
// keeping every cluster lineage's color across the reviews takes one more.
export const CLUSTER_COLORS = [
  '#3a97d4',
  '#8e6fc8',
  '#4a9e8f',
  '#6dae3c',
  '#e07a44',
  '#5b7cc9',
  '#d9746b',
  '#d06bbd',
  '#b08a4a',
  '#d4507e',
  '#34a57a',
  '#6f8a4f',
  '#a9a23a',
  '#b07a95',
  '#c99234',
  '#3aa6bf',
  '#a996c8'
];

export const clusterColor = (cluster, fallbackIndex) => {
  const index = Number.isFinite(cluster?.colorIndex) ? Math.max(0, Math.floor(cluster.colorIndex)) : fallbackIndex;
  return CLUSTER_COLORS[index % CLUSTER_COLORS.length];
};

export const colorAlpha = (hex, alpha) => {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  if (!Number.isFinite(value)) return hex;
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
};

/* ------------------------------------------------------------------ labels */

const HIDDEN_ACTION_TOKENS = new Set(['promoted', 'referenced', 'archived', 'presentation_create']);
const PREFERENCE_TOKENS = new Set(['preference_signal', 'assistant_feedback']);

const ACTION_LABELS = {
  agent_response: 'Chat',
  references_fetch: 'Reference search',
  reference_cite: 'Reference pick',
  reference_delete: 'Reference removal',
  note_create: 'Draft',
  note_update: 'Draft edit',
  note_delete: 'Draft removal',
  design_spec_create: 'Design style',
  design_spec_edit: 'Design style edit',
  mockup_generate: 'Mockup',
  mockup_edit: 'Mockup edit',
  mockup_delete: 'Mockup removal',
  final_design_select: 'Final design',
  style_image_preference: 'Style image'
};

const actionTokens = (action) =>
  (action ?? '')
    .split(' / ')
    .map((token) => token.trim())
    .filter(Boolean);

export const visibleActionLabels = (action) =>
  Array.from(
    new Set(
      actionTokens(action)
        .filter((token) => !HIDDEN_ACTION_TOKENS.has(token) && !PREFERENCE_TOKENS.has(token))
        .map((token) => ACTION_LABELS[token] ?? token.replaceAll('_', ' '))
    )
  );

export const hasPreferenceSignal = (action, preference) =>
  Boolean(preference) || actionTokens(action).some((token) => PREFERENCE_TOKENS.has(token));

export const sourceLabel = (sourceType) => {
  if (sourceType === 'before_session') return 'Before session';
  if (sourceType === 'during_session') return 'During session';
  return 'No source';
};

export const sourceTone = (sourceType) => {
  if (sourceType === 'before_session') return 'sky';
  if (sourceType === 'during_session') return 'slate';
  return 'muted';
};

export const formatRetention = (weight) =>
  weight == null || !Number.isFinite(weight) ? null : `${Math.round(weight * 100)}%`;

export const inactiveReasonLabel = (item) => {
  if (item.userDeactivated) return 'Deactivated by you';
  if (item.inactiveReason === 'user') {
    return item.inactiveReasonDetail ? `Deactivated by the user · ${item.inactiveReasonDetail}` : 'Deactivated by the user';
  }
  if (item.inactiveReason === 'similar') return 'A similar memory exists';
  if (item.inactiveReason === 'zero') return 'Retention reached 0';
  return 'Not active in this snapshot';
};

/** Headline of a memory card: what the user typed (translated), else the episodic/semantic text. */
export const memoryHeadline = (item) => item.input || item.episodic || item.semantic || item.id;

export const originalInput = (item) => item.original || '';

export const originalInputLabel = (text) => (/[\uac00-\ud7a3]/.test(text) ? 'Original input (Korean)' : 'Original input');

export const missionLabel = (data, session) => {
  if (session == null) return 'No mission';
  return data?.missions?.[`s${session}`] ?? `Session ${session}`;
};

/** Name of a review in the header: "Onboarding" or "Session n · mission title". */
export const reviewTitle = (data, index) =>
  index === 0 ? missionLabel(data, 0) : `Session ${index} · ${missionLabel(data, index)}`;

/** When a review's new memories were made, as in "added in this session". */
export const reviewPeriod = (index) => (index === 0 ? 'during onboarding' : 'in this session');

const inactiveDetails = (code) =>
  Array.isArray(code)
    ? { inactiveReason: code[0] ?? null, inactiveReasonDetail: code[1] ?? null }
    : { inactiveReason: code ?? null, inactiveReasonDetail: null };

/* --------------------------------------------------------------- review view */

/**
 * Everything one review shows: graph items, clusters (+ the inactive pseudo-group), edges, and counts.
 * Mirrors the session review overlay: the graph holds every memory made up to that review, snapshot membership decides
 * activity, and inactive memories are grouped (not clustered) and optionally hidden. Changes (NEW, +n) count from the
 * previous review, so session 1 compares with onboarding.
 */
export const buildReviewView = (data, sessionIndex, showInactive) => {
  const position = Math.max(0, data.sessions.findIndex((session) => session.index === sessionIndex));
  const session = data.sessions[position];
  const previousActiveIds = new Set(position > 0 ? data.sessions[position - 1].itemIds : []);
  const activeIds = new Set(session.itemIds);
  const promotedIds = new Set(session.promotedIds);
  const sessionArchivedIds = new Set(session.sessionArchivedIds);
  const weights = session.weights ?? {};
  const inactiveCodes = session.inactive ?? {};

  const isInactive = (memory) => !activeIds.has(memory.id);
  // Inactive now, but active at the previous review or created since then.
  const becameInactive = (memory) =>
    sessionArchivedIds.has(memory.id) ||
    (isInactive(memory) && (previousActiveIds.has(memory.id) || promotedIds.has(memory.id)));

  const reviewMemories = data.memories.filter((memory) => memory.session <= session.index);
  const visibleMemories = reviewMemories.filter((memory) => showInactive || !isInactive(memory));
  const visibleIds = new Set(visibleMemories.map((memory) => memory.id));
  const inactiveIds = new Set(visibleMemories.filter(isInactive).map((memory) => memory.id));

  const items = visibleMemories.map((memory) => ({
    ...memory,
    ...(inactiveIds.has(memory.id) ? inactiveDetails(inactiveCodes[memory.id]) : {}),
    weight: weights[memory.id] ?? null,
    isNew: promotedIds.has(memory.id),
    inactive: inactiveIds.has(memory.id)
  }));

  const edges = session.edges
    .map(([sourceId, targetId, weight]) => ({ sourceId, targetId, weight }))
    .filter(
      (edge) =>
        visibleIds.has(edge.sourceId) &&
        visibleIds.has(edge.targetId) &&
        !inactiveIds.has(edge.sourceId) &&
        !inactiveIds.has(edge.targetId)
    );

  const baseClusters = session.clusters
    .map((cluster, index) => {
      const itemIds = cluster.itemIds.filter((id) => visibleIds.has(id) && !inactiveIds.has(id));
      return { ...cluster, itemIds, count: itemIds.length, color: clusterColor(cluster, index) };
    })
    .filter((cluster) => cluster.itemIds.length > 0);

  const inactiveGroup = {
    id: INACTIVE_GROUP_ID,
    label: 'Inactive memories',
    summary: INACTIVE_GROUP_SUMMARY,
    relatedActions: [],
    itemIds: items.filter((item) => item.inactive).map((item) => item.id),
    count: inactiveIds.size,
    hideArea: true,
    color: '#cbd5e1'
  };

  const addedByCluster = {};
  const removedByCluster = {};
  baseClusters.forEach((cluster) => {
    const added = cluster.itemIds.filter((id) => promotedIds.has(id)).length;
    if (added > 0) addedByCluster[cluster.id] = added;
    const removed = cluster.itemIds.filter((id) => sessionArchivedIds.has(id)).length;
    if (removed > 0) removedByCluster[cluster.id] = removed;
  });

  return {
    items,
    edges,
    clusters: [...baseClusters, inactiveGroup],
    baseClusters,
    addedByCluster,
    removedByCluster,
    inactiveCount: reviewMemories.filter(isInactive).length,
    inactiveAddedCount: reviewMemories.filter(becameInactive).length,
    hasNewNodes: items.some((item) => item.isNew)
  };
};
