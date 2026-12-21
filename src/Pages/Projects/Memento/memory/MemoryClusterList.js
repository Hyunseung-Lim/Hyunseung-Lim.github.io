import { INACTIVE_GROUP_ID, colorAlpha } from './memoryReview';
import { EyeIcon } from './icons';

/** Cluster list of the Memory Review (memory-cluster-list.tsx, "review" presentation). */
export const MemoryClusterList = ({
  clusters,
  nodeCount,
  edgeCount,
  addedByCluster,
  removedByCluster,
  inactiveCount,
  inactiveAddedCount,
  period,
  showInactive,
  selectedClusterId,
  onSelectCluster,
  onSelectInactive,
  onToggleInactive
}) => {
  const inactiveSelected = selectedClusterId === INACTIVE_GROUP_ID;

  return (
    <aside className="memento-clusters" aria-label="Memory clusters">
      <div className="memento-clusters__head">
        <p className="memento-clusters__count">
          {clusters.length} {clusters.length === 1 ? 'cluster' : 'clusters'}
        </p>
        <p className="memento-clusters__stats">
          {nodeCount} nodes · {edgeCount} edges
        </p>
      </div>

      <div className="memento-clusters__list">
        {clusters.map((cluster) => {
          const selected = cluster.id === selectedClusterId;
          const added = addedByCluster[cluster.id] ?? 0;
          const removed = removedByCluster[cluster.id] ?? 0;
          return (
            <button
              key={cluster.id}
              type="button"
              className={`memento-cluster${selected ? ' is-selected' : ''}`}
              style={
                selected
                  ? { borderColor: colorAlpha(cluster.color, 0.48), backgroundColor: colorAlpha(cluster.color, 0.1) }
                  : undefined
              }
              aria-pressed={selected}
              onClick={() => onSelectCluster(cluster.id)}
            >
              <span className="memento-cluster__count" style={{ backgroundColor: cluster.color }}>
                {cluster.count}
              </span>
              <span className="memento-cluster__body">
                <span className="memento-cluster__label">{cluster.label}</span>
                {added > 0 && (
                  <span className="memento-pill memento-pill--new" title={`${added} added ${period}`}>
                    +{added}
                  </span>
                )}
                {removed > 0 && (
                  <span className="memento-pill memento-pill--muted" title={`${removed} deactivated ${period}`}>
                    -{removed}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div className={`memento-inactive-row${inactiveSelected ? ' is-selected' : ''}`}>
        <button type="button" className="memento-inactive-row__select" aria-pressed={inactiveSelected} onClick={onSelectInactive}>
          <span className="memento-inactive-row__dot" aria-hidden="true" />
          <span className="memento-inactive-row__label" title="Inactive memories">
            Inactive memories
          </span>
          <span className="memento-count-pill">{inactiveCount}</span>
          {inactiveAddedCount > 0 && (
            <span className="memento-pill memento-pill--new" title={`${inactiveAddedCount} became inactive ${period}`}>
              +{inactiveAddedCount}
            </span>
          )}
        </button>
        <button
          type="button"
          className="memento-icon-button"
          onClick={onToggleInactive}
          disabled={inactiveCount === 0}
          aria-pressed={showInactive}
          aria-label={showInactive ? 'Hide inactive memories in the graph' : 'Show inactive memories in the graph'}
          title={showInactive ? 'Hide inactive memories' : 'Show inactive memories'}
        >
          <EyeIcon off={!showInactive} size={14} />
        </button>
      </div>
    </aside>
  );
};
