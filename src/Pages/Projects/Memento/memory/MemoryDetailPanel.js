import { useEffect, useRef, useState } from 'react';
import {
  INACTIVE_GROUP_ID,
  formatRetention,
  hasPreferenceSignal,
  inactiveReasonLabel,
  memoryHeadline,
  originalInput,
  originalInputLabel,
  sourceLabel,
  sourceTone,
  visibleActionLabels
} from './memoryReview';
import { ChevronIcon, PowerIcon, RotateIcon, ThumbsDownIcon, ThumbsUpIcon } from './icons';

const VOTE_TITLES = { like: 'Liked a reply', dislike: 'Disliked a reply' };

/** Preference feedback on an agent reply; the icon follows the vote when the memory has one. */
export const PreferencePill = ({ vote }) => (
  <span className="memento-pill memento-pill--rose" title={VOTE_TITLES[vote]}>
    Preference {vote === 'dislike' ? <ThumbsDownIcon size={11} /> : <ThumbsUpIcon size={11} />}
  </span>
);

const MemoryField = ({ label, tone = '', children }) => (
  <div className={`memento-field${tone ? ` memento-field--${tone}` : ''}`}>
    <p className="memento-field__label">{label}</p>
    {children}
  </div>
);

const MemoryCard = ({ item, selected, missionName, expanded, onSelect, onToggleExpanded, onToggleActive, cardRef }) => {
  const actionLabels = visibleActionLabels(item.action);
  const retention = formatRetention(item.weight);
  const headline = memoryHeadline(item);
  const input = originalInput(item);
  const showInputField = Boolean(input) && input !== headline;
  const hasMore = showInputField || item.keywords?.length > 0;
  const moreLabel = showInputField ? 'original input & keywords' : 'keywords';
  const tone = item.inactive ? 'inactive' : item.isNew ? 'new' : 'default';

  const handleKeyDown = (event) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect();
    }
  };

  return (
    <div
      ref={cardRef}
      role="button"
      tabIndex={0}
      aria-expanded={selected}
      className={`memento-card memento-card--${tone}${selected ? ' is-selected' : ''}`}
      onClick={onSelect}
      onKeyDown={handleKeyDown}
    >
      <div className="memento-card__top">
        <span className="memento-card__origin">
          {item.isNew && <span className="memento-pill memento-pill--new">NEW</span>}
          <span className="memento-card__mission" title={missionName}>
            {missionName}
          </span>
        </span>
        {selected && (
          <button
            type="button"
            className={`memento-card__toggle${item.inactive ? '' : ' is-deactivate'}`}
            onClick={(event) => {
              event.stopPropagation();
              onToggleActive();
            }}
          >
            {item.inactive ? <RotateIcon size={13} /> : <PowerIcon size={13} />}
            {item.inactive ? 'Activate' : 'Deactivate'}
          </button>
        )}
      </div>

      <div className="memento-card__meta">
        <span className={`memento-pill memento-pill--${sourceTone(item.sourceType)}`}>{sourceLabel(item.sourceType)}</span>
        {actionLabels.map((label) => (
          <span key={label} className="memento-pill memento-pill--amber">
            {label}
          </span>
        ))}
        {hasPreferenceSignal(item.action, item.preference) && <PreferencePill vote={item.preference} />}
        {item.inactive && <span className="memento-pill memento-pill--muted">Inactive</span>}
        {retention && <span className="memento-card__retention">Retention {retention}</span>}
      </div>

      {item.inactive && <p className="memento-card__reason">Inactive reason: {inactiveReasonLabel(item)}</p>}

      <p className="memento-card__headline">{headline}</p>

      {selected && (
        <div className="memento-card__details">
          {item.semantic && (
            <MemoryField label="Semantic" tone="semantic">
              <p>{item.semantic}</p>
            </MemoryField>
          )}
          {item.episodic && (
            <MemoryField label="Episodic">
              <p>{item.episodic}</p>
            </MemoryField>
          )}
          {hasMore && (
            <button
              type="button"
              className="memento-card__more"
              aria-expanded={expanded}
              onClick={(event) => {
                event.stopPropagation();
                onToggleExpanded();
              }}
            >
              <ChevronIcon open={expanded} size={12} />
              {expanded ? `Hide ${moreLabel}` : `Show ${moreLabel}`}
            </button>
          )}
          {expanded && showInputField && (
            <MemoryField label={originalInputLabel(input)}>
              <p>{input}</p>
            </MemoryField>
          )}
          {expanded && item.keywords?.length > 0 && (
            <MemoryField label="Keywords">
              <div className="memento-chip-row">
                {item.keywords.map((keyword) => (
                  <span key={keyword} className="memento-pill memento-pill--slate">
                    {keyword}
                  </span>
                ))}
              </div>
            </MemoryField>
          )}
        </div>
      )}
    </div>
  );
};

/** Detail panel of the Memory Review (memory-cluster-side-panel.tsx), with Fig2's header layout. */
export const MemoryDetailPanel = ({ cluster, items, selectedMemoryId, onSelectMemory, onToggleActive, getMissionName }) => {
  const bodyRef = useRef(null);
  const cardRefs = useRef(new Map());
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const relatedLabels = visibleActionLabels(cluster?.relatedActions?.join(' / '));
  const relatedPreference = hasPreferenceSignal(cluster?.relatedActions?.join(' / '));
  const isInactiveGroup = cluster?.id === INACTIVE_GROUP_ID;

  // A new cluster starts at the top of its list.
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [cluster?.id]);

  // Bring the selected card into view inside the panel only (never scroll the page).
  useEffect(() => {
    const body = bodyRef.current;
    const card = selectedMemoryId ? cardRefs.current.get(selectedMemoryId) : null;
    if (!body || !card) return;
    const top = card.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
    const bottom = top + card.offsetHeight;
    if (top < body.scrollTop + 8 || bottom > body.scrollTop + body.clientHeight - 8) {
      body.scrollTo({ top: Math.max(0, top - 12), behavior: 'smooth' });
    }
  }, [selectedMemoryId, cluster?.id]);

  const toggleExpanded = (id) =>
    setExpandedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section className="memento-detail" aria-label="Detail panel">
      <div className="memento-detail__head">
        <p className="memento-eyebrow">Detail panel</p>
        <div className="memento-detail__title-row">
          <p className="memento-detail__title">{cluster ? cluster.label : 'Select a cluster'}</p>
          {cluster && <span className="memento-count-pill">{items.length}</span>}
        </div>
        <p className="memento-detail__summary">
          {cluster ? cluster.summary : 'Choose a cluster in the list or a node in the graph to see its memories here.'}
        </p>
        {cluster && (relatedLabels.length > 0 || relatedPreference) && (
          <div className="memento-detail__related">
            <p className="memento-eyebrow">Related actions</p>
            <div className="memento-chip-row">
              {relatedLabels.map((label) => (
                <span key={label} className="memento-pill memento-pill--amber">
                  {label}
                </span>
              ))}
              {relatedPreference && <PreferencePill />}
            </div>
          </div>
        )}
      </div>

      <div className="memento-detail__body" ref={bodyRef}>
        {cluster && <p className="memento-eyebrow">Included memory items</p>}
        {isInactiveGroup && items.length === 0 && <p className="memento-detail__empty">No inactive memories.</p>}
        <div className="memento-detail__cards">
          {items.map((item) => (
            <MemoryCard
              key={item.id}
              item={item}
              selected={item.id === selectedMemoryId}
              missionName={getMissionName(item.session)}
              expanded={expandedIds.has(item.id)}
              onSelect={() => onSelectMemory(item.id)}
              onToggleExpanded={() => toggleExpanded(item.id)}
              onToggleActive={() => onToggleActive(item)}
              cardRef={(node) => {
                if (node) cardRefs.current.set(item.id, node);
                else cardRefs.current.delete(item.id);
              }}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
