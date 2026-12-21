import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { ProjectDemo } from '../../../Components/ProjectPage';
import {
  DATA_VERSION,
  INACTIVE_GROUP_ID,
  buildReviewView,
  missionLabel,
  reviewPeriod,
  reviewTitle
} from './memory/memoryReview';
import { clamp } from './memory/graphLayout';
import { MemoryClusterList } from './memory/MemoryClusterList';
import { MemoryDetailPanel } from './memory/MemoryDetailPanel';
import { MemoryClusterGraph } from './memory/MemoryClusterGraph';

const FALLBACK_IMAGE = '/projects/memento/ui.webp';
const DATA_URL = `${process.env.PUBLIC_URL}/projects/memento/memory-review.json`;
const DESKTOP_QUERY = '(min-width: 1200px)';

export const MEMENTO_UI_ASSET_PATHS = [FALLBACK_IMAGE];

const noteFor = (data) => {
  if (!data) return null;
  if (data.sample) return 'Illustrative sample data, not from the study.';
  const studySessions = data.sessions.filter((session) => session.index > 0).length;
  return (
    `Example from study participant ${data.participant}, showing the agent's memory from onboarding through all ` +
    `${studySessions} sessions.`
  );
};

const sessionButtonClass = (index, active) =>
  ['memento-ui__session', index === 0 && 'memento-ui__session--onboarding', active && 'is-active']
    .filter(Boolean)
    .join(' ');

const useMediaQuery = (query) => {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
};

// The demo is desktop-only (the fallback image shows below 1200px), so the data is fetched only once it is visible.
const useMemoryReviewData = (enabled) => {
  const [state, setState] = useState({ data: null, failed: false });
  useEffect(() => {
    if (!enabled || state.data || state.failed) return undefined;
    let cancelled = false;
    fetch(DATA_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((data) => {
        // Only the current format is supported; anything else (e.g. a stale cached file) shows the failure message.
        if (data?.version !== DATA_VERSION || !Array.isArray(data.sessions) || data.sessions.length === 0) {
          throw new Error('Unsupported memory data');
        }
        if (!cancelled) setState({ data, failed: false });
      })
      .catch(() => !cancelled && setState({ data: null, failed: true }));
    return () => {
      cancelled = true;
    };
  }, [enabled, state.data, state.failed]);
  return state;
};

/**
 * Initial state mirrors Fig2: first cluster selected, its first memory from this session opened. When the first cluster
 * gained nothing in this review (Session 9's did not), the cluster that gained the most opens instead, so a review never
 * opens on older memories only.
 */
const initialSelection = (data, sessionIndex) => {
  const view = buildReviewView(data, sessionIndex, true);
  const added = (candidate) => view.addedByCluster[candidate.id] ?? 0;
  const first = view.baseClusters[0] ?? null;
  const cluster =
    first && added(first) === 0
      ? view.baseClusters.reduce((best, candidate) => (added(candidate) > added(best) ? candidate : best), first)
      : first;
  const items = cluster ? view.items.filter((item) => cluster.itemIds.includes(item.id)) : [];
  const memory = items.find((item) => item.isNew) ?? items[0] ?? null;
  return { clusterId: cluster?.id ?? null, memoryId: memory?.id ?? null };
};

const MemoryReview = ({ data }) => {
  const sessionIndexes = useMemo(() => data.sessions.map((session) => session.index), [data]);
  // Opens on the latest review (Session 9), where memory from the whole study has built up.
  const [sessionIndex, setSessionIndex] = useState(() => sessionIndexes[sessionIndexes.length - 1]);
  const [showInactive, setShowInactive] = useState(true);
  const [selection, setSelection] = useState(() => initialSelection(data, sessionIndex));
  // Deactivate / Activate in this demo only changes local state: { [memoryId]: true (inactive) | false (active) }.
  const [userInactive, setUserInactive] = useState({});

  const view = useMemo(() => buildReviewView(data, sessionIndex, showInactive), [data, sessionIndex, showInactive]);
  const period = reviewPeriod(sessionIndex);

  // Another review opens like Fig2, and local Deactivate / Activate changes are dropped.
  const selectSession = (index) => {
    if (index === sessionIndex) return;
    setSessionIndex(index);
    setSelection(initialSelection(data, index));
    setUserInactive({});
  };

  const handleSessionKeyDown = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const position = sessionIndexes.indexOf(sessionIndex) + (event.key === 'ArrowRight' ? 1 : -1);
    const next = sessionIndexes[clamp(position, 0, sessionIndexes.length - 1)];
    selectSession(next);
    event.currentTarget.querySelector(`[data-session="${next}"]`)?.focus();
  };

  const selectedCluster =
    view.clusters.find((cluster) => cluster.id === selection.clusterId) ?? view.baseClusters[0] ?? view.clusters[0] ?? null;
  const selectedMemoryId = view.items.some((item) => item.id === selection.memoryId) ? selection.memoryId : null;

  const resolveItem = useCallback(
    (item) => {
      if (!(item.id in userInactive)) return item;
      const inactive = userInactive[item.id];
      return { ...item, inactive, userDeactivated: inactive && !item.inactive };
    },
    [userInactive]
  );

  const clusterItems = useMemo(() => {
    if (!selectedCluster) return [];
    const ids = new Set(selectedCluster.itemIds);
    return view.items.filter((item) => ids.has(item.id)).map(resolveItem);
  }, [resolveItem, selectedCluster, view.items]);

  const getMissionName = useCallback((session) => missionLabel(data, session), [data]);

  const toggleActive = (item) => {
    setUserInactive((previous) => {
      const next = { ...previous };
      const base = view.items.find((candidate) => candidate.id === item.id);
      const nextInactive = !item.inactive;
      if (base && base.inactive === nextInactive) delete next[item.id];
      else next[item.id] = nextInactive;
      return next;
    });
  };

  return (
    <>
      <header className="memento-ui__header">
        <div className="memento-ui__heading">
          <p className="memento-ui__title">Memory Review</p>
          <p className="memento-ui__subtitle" title={reviewTitle(data, sessionIndex)}>
            {reviewTitle(data, sessionIndex)}
          </p>
        </div>
        <div className="memento-ui__sessions" role="group" aria-label="Memory review" onKeyDown={handleSessionKeyDown}>
          <span className="memento-ui__sessions-label" aria-hidden="true">
            Session
          </span>
          {sessionIndexes.map((index) => (
            <button
              key={index}
              type="button"
              data-session={index}
              className={sessionButtonClass(index, index === sessionIndex)}
              aria-pressed={index === sessionIndex}
              aria-label={reviewTitle(data, index)}
              title={reviewTitle(data, index)}
              onClick={() => selectSession(index)}
            >
              {index === 0 ? 'Onboarding' : index}
            </button>
          ))}
        </div>
      </header>

      <div className="memento-ui__body">
        <MemoryClusterList
          clusters={view.baseClusters}
          nodeCount={view.items.length}
          edgeCount={view.edges.length}
          addedByCluster={view.addedByCluster}
          removedByCluster={view.removedByCluster}
          inactiveCount={view.inactiveCount}
          inactiveAddedCount={view.inactiveAddedCount}
          period={period}
          showInactive={showInactive}
          selectedClusterId={selectedCluster?.id ?? null}
          onSelectCluster={(clusterId) => setSelection({ clusterId, memoryId: null })}
          onSelectInactive={() => {
            setShowInactive(true);
            setSelection({ clusterId: INACTIVE_GROUP_ID, memoryId: null });
          }}
          onToggleInactive={() => {
            if (showInactive && selectedCluster?.id === INACTIVE_GROUP_ID) {
              setSelection({ clusterId: view.baseClusters[0]?.id ?? null, memoryId: null });
            }
            setShowInactive((previous) => !previous);
          }}
        />

        <div className="memento-ui__workspace">
          <MemoryDetailPanel
            key={sessionIndex}
            cluster={selectedCluster}
            items={clusterItems}
            selectedMemoryId={selectedMemoryId}
            onSelectMemory={(memoryId) => setSelection((previous) => ({ ...previous, memoryId }))}
            onToggleActive={toggleActive}
            getMissionName={getMissionName}
          />
          <MemoryClusterGraph
            viewKey={sessionIndex}
            items={view.items}
            edges={view.edges}
            clusters={view.clusters}
            resolveItem={resolveItem}
            selectedClusterId={selectedCluster?.id ?? null}
            selectedMemoryId={selectedMemoryId}
            hasNewNodes={view.hasNewNodes}
            period={period}
            emptyMessage="No memories in this review."
            getMissionName={getMissionName}
            onSelectNode={(memoryId, clusterId) => setSelection({ clusterId, memoryId })}
          />
        </div>
      </div>
    </>
  );
};

/** Memory Review screen of Memento (session review overlay in the Memento repo), replayed from a static snapshot. */
export const MementoUI = ({ fadeRef }) => {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const { data, failed } = useMemoryReviewData(isDesktop);

  return (
    <ProjectDemo
      className="memento-ui"
      frameClassName="memento-ui__frame"
      fadeRef={fadeRef}
      note={noteFor(data)}
      fallbackSrc={FALLBACK_IMAGE}
      fallbackAlt="Memento Memory Review interface preview"
    >
      {data ? (
        <MemoryReview data={data} />
      ) : (
        <p className="memento-ui__status">{failed ? 'The memory data could not be loaded.' : 'Loading memory…'}</p>
      )}
    </ProjectDemo>
  );
};

MementoUI.propTypes = {
  fadeRef: PropTypes.oneOfType([PropTypes.func, PropTypes.shape({ current: PropTypes.instanceOf(Element) })])
};
