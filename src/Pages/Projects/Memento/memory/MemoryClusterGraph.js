import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clamp,
  edgeWeightNormalizer,
  expandedHull,
  layoutSimilarityGraph,
  radiusForWeight
} from './graphLayout';
import {
  formatRetention,
  hasPreferenceSignal,
  inactiveReasonLabel,
  memoryHeadline,
  sourceLabel,
  sourceTone,
  visibleActionLabels
} from './memoryReview';
import { MinusIcon, PlusIcon } from './icons';
import { PreferencePill } from './MemoryDetailPanel';

const MIN_ZOOM = 0.55;
const MAX_ZOOM = 5;
const PAD = 60;
const DIMMED_OPACITY = 0.55;
const INACTIVE_OPACITY = 0.7;
const GRID_SPACING = 40;
const HOVER_CARD_WIDTH = 264;

const pointsAttr = (points) => points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');

/**
 * Memory graph of the Memory Review (memory-cluster-graph.tsx), drawn in SVG.
 * Circles are existing memories and diamonds are memories created in this session; size follows retention.
 * Drag to pan; zoom with the buttons or Ctrl/⌘ + wheel (plain wheel keeps scrolling the page).
 * A new viewKey (another review) resets the zoom and pan.
 */
export const MemoryClusterGraph = ({
  viewKey,
  items,
  edges,
  clusters,
  resolveItem,
  selectedClusterId,
  selectedMemoryId,
  hasNewNodes,
  period,
  emptyMessage,
  getMissionName,
  onSelectNode
}) => {
  const wrapperRef = useRef(null);
  const svgRef = useRef(null);
  const [size, setSize] = useState({ width: 600, height: 600 });
  const [view, setView] = useState({ zoom: 1, offsetX: 0, offsetY: 0 });
  const [hover, setHover] = useState(null);
  const [drag, setDrag] = useState(null);
  const hasItems = items.length > 0;

  useEffect(() => {
    setView({ zoom: 1, offsetX: 0, offsetY: 0 });
    setHover(null);
  }, [viewKey]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setSize({
        width: Math.max(320, Math.floor(entry.contentRect.width)),
        height: Math.max(320, Math.floor(entry.contentRect.height))
      });
    });
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  // Layout depends on the review data only, so toggling a memory's state never moves nodes.
  const layout = useMemo(() => layoutSimilarityGraph(items, clusters, edges), [items, clusters, edges]);

  const points = useMemo(() => {
    const clusterByItemId = new Map();
    clusters.forEach((cluster) => cluster.itemIds.forEach((id) => clusterByItemId.set(id, cluster)));
    const radiusOf = radiusForWeight(items);
    const raw = items.map((item) => layout.get(item.id) ?? { x: 0, y: 0 });
    const minX = Math.min(...raw.map((point) => point.x), -1);
    const maxX = Math.max(...raw.map((point) => point.x), 1);
    const minY = Math.min(...raw.map((point) => point.y), -1);
    const maxY = Math.max(...raw.map((point) => point.y), 1);
    const scaleX = maxX === minX ? 1 : Math.max(size.width - PAD * 2, 1) / (maxX - minX);
    const scaleY = maxY === minY ? 1 : Math.max(size.height - PAD * 2, 1) / (maxY - minY);
    return items.map((item, index) => {
      const cluster = clusterByItemId.get(item.id) ?? null;
      return {
        id: item.id,
        item,
        clusterId: cluster?.id ?? 'unclustered',
        color: cluster?.color ?? '#94a3b8',
        radius: radiusOf(item.weight),
        x: PAD + (raw[index].x - minX) * scaleX,
        y: size.height - PAD - (raw[index].y - minY) * scaleY
      };
    });
  }, [clusters, items, layout, size.height, size.width]);

  const pointById = useMemo(() => new Map(points.map((point) => [point.id, point])), [points]);

  const toScreen = useCallback(
    (point) => ({
      x: size.width / 2 + (point.x - size.width / 2) * view.zoom + view.offsetX,
      y: size.height / 2 + (point.y - size.height / 2) * view.zoom + view.offsetY
    }),
    [size.height, size.width, view.offsetX, view.offsetY, view.zoom]
  );

  // Scales the zoom by `factor` around a screen point. The factor is applied to the latest zoom,
  // so events that arrive before the next render (trackpad pinch) all count.
  const zoomBy = useCallback(
    (screenX, screenY, factor) => {
      setView((previous) => {
        const zoom = clamp(previous.zoom * factor, MIN_ZOOM, MAX_ZOOM);
        const worldX = (screenX - size.width / 2 - previous.offsetX) / previous.zoom + size.width / 2;
        const worldY = (screenY - size.height / 2 - previous.offsetY) / previous.zoom + size.height / 2;
        return {
          zoom,
          offsetX: screenX - size.width / 2 - (worldX - size.width / 2) * zoom,
          offsetY: screenY - size.height / 2 - (worldY - size.height / 2) * zoom
        };
      });
    },
    [size.height, size.width]
  );

  // Ctrl/⌘ + wheel (and trackpad pinch) zooms; a plain wheel keeps scrolling the page.
  // A mouse notch zooms about 10%, and the many small pinch deltas add up smoothly.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    const handleWheel = (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = svg.getBoundingClientRect();
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1);
      zoomBy(event.clientX - rect.left, event.clientY - rect.top, Math.exp(-clamp(pixels, -40, 40) * 0.0025));
    };
    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => svg.removeEventListener('wheel', handleWheel);
  }, [hasItems, zoomBy]);

  const localPoint = (event) => {
    const rect = svgRef.current.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const pointAt = (screen) => {
    const world = {
      x: (screen.x - size.width / 2 - view.offsetX) / view.zoom + size.width / 2,
      y: (screen.y - size.height / 2 - view.offsetY) / view.zoom + size.height / 2
    };
    for (let index = points.length - 1; index >= 0; index -= 1) {
      const point = points[index];
      if (Math.hypot(point.x - world.x, point.y - world.y) <= (point.radius + 8) / Math.sqrt(view.zoom)) return point;
    }
    return null;
  };

  const handlePointerDown = (event) => {
    if (event.button !== 0) return;
    const screen = localPoint(event);
    const point = pointAt(screen);
    if (point) {
      onSelectNode(point.item.id, point.clusterId);
      return;
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that is already gone cannot be captured; panning still works while it stays over the graph.
    }
    setHover(null);
    setDrag({ pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, offsetX: view.offsetX, offsetY: view.offsetY });
  };

  const handlePointerMove = (event) => {
    if (drag) {
      setView((previous) => ({
        ...previous,
        offsetX: drag.offsetX + event.clientX - drag.startX,
        offsetY: drag.offsetY + event.clientY - drag.startY
      }));
      return;
    }
    const screen = localPoint(event);
    const point = pointAt(screen);
    setHover(point ? { id: point.id, ...screen } : null);
  };

  const endDrag = (event) => {
    if (drag && drag.pointerId === event.pointerId) {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      setDrag(null);
    }
  };

  const selectedPointId = selectedMemoryId ?? null;
  const hoveredPoint = hover ? pointById.get(hover.id) : null;

  const areas = clusters
    .filter((cluster) => !cluster.hideArea)
    .map((cluster) => {
      const members = cluster.itemIds.map((id) => pointById.get(id)).filter(Boolean).map(toScreen);
      if (members.length === 0) return null;
      const selected = cluster.id === selectedClusterId;
      const fillOpacity = selected ? 0.22 : 0.09;
      const strokeOpacity = selected ? 0.85 : 0.4;
      if (members.length === 1) {
        return (
          <circle
            key={cluster.id}
            cx={members[0].x}
            cy={members[0].y}
            r={28 * view.zoom}
            fill={cluster.color}
            fillOpacity={fillOpacity}
            stroke={cluster.color}
            strokeOpacity={strokeOpacity}
            strokeWidth={selected ? 2 : 1}
          />
        );
      }
      if (members.length === 2) {
        return (
          <line
            key={cluster.id}
            x1={members[0].x}
            y1={members[0].y}
            x2={members[1].x}
            y2={members[1].y}
            stroke={cluster.color}
            strokeOpacity={fillOpacity}
            strokeWidth={(selected ? 42 : 34) * view.zoom}
            strokeLinecap="round"
          />
        );
      }
      return (
        <polygon
          key={cluster.id}
          points={pointsAttr(expandedHull(members))}
          fill={cluster.color}
          fillOpacity={fillOpacity}
          stroke={cluster.color}
          strokeOpacity={strokeOpacity}
          strokeWidth={selected ? 2 : 1}
          strokeLinejoin="round"
        />
      );
    });

  const normalizeWeight = edgeWeightNormalizer(edges.map((edge) => edge.weight));
  const edgeLines = [...edges]
    .sort((a, b) => a.weight - b.weight)
    .map((edge) => {
      const source = pointById.get(edge.sourceId);
      const target = pointById.get(edge.targetId);
      if (!source || !target) return null;
      const a = toScreen(source);
      const b = toScreen(target);
      const sameSelected = Boolean(selectedClusterId) && source.clusterId === selectedClusterId && target.clusterId === selectedClusterId;
      const touchesSelected = Boolean(selectedPointId) && (source.id === selectedPointId || target.id === selectedPointId);
      const crossCluster = source.clusterId !== target.clusterId;
      const weight = normalizeWeight(edge.weight);
      const opacity = touchesSelected ? 0.48 : sameSelected ? 0.34 : selectedClusterId ? 0.08 : 0.14 + weight * 0.08;
      return (
        <line
          key={`${edge.sourceId}-${edge.targetId}`}
          className={crossCluster ? 'memento-graph__edge--cross' : undefined}
          x1={a.x}
          y1={a.y}
          x2={b.x}
          y2={b.y}
          stroke={crossCluster ? undefined : source.color}
          strokeOpacity={opacity}
          strokeWidth={touchesSelected ? 2.2 : sameSelected ? 1.7 : 0.8 + weight * 1.1}
          strokeLinecap="round"
        />
      );
    });

  const nodes = points.map((point) => {
    const item = resolveItem(point.item);
    const screen = toScreen(point);
    const selected = selectedPointId === point.id;
    const hovered = hover?.id === point.id;
    const dimmed = selectedClusterId && point.clusterId !== selectedClusterId && !selected;
    const radius = Math.max(2.9, point.radius * Math.sqrt(view.zoom) + (selected || hovered ? 2.2 : 0));
    const opacity = selected || hovered ? 1 : item.inactive ? INACTIVE_OPACITY : dimmed ? DIMMED_OPACITY : 1;
    const className = `memento-graph__node${item.inactive ? ' is-inactive' : ''}${selected ? ' is-selected' : ''}`;
    const fill = item.inactive ? undefined : point.color;
    if (item.isNew) {
      const half = radius * 1.25;
      return (
        <polygon
          key={point.id}
          className={`${className} is-new`}
          points={pointsAttr([
            { x: screen.x, y: screen.y - half },
            { x: screen.x + half, y: screen.y },
            { x: screen.x, y: screen.y + half },
            { x: screen.x - half, y: screen.y }
          ])}
          fill={fill}
          opacity={opacity}
        />
      );
    }
    return <circle key={point.id} className={className} cx={screen.x} cy={screen.y} r={radius} fill={fill} opacity={opacity} />;
  });

  // Fig2's dotted grid: fixed to the canvas (it does not pan or zoom), a line every 40px.
  const gridX = [];
  for (let x = GRID_SPACING; x < size.width; x += GRID_SPACING) gridX.push(x);
  const gridY = [];
  for (let y = GRID_SPACING; y < size.height; y += GRID_SPACING) gridY.push(y);

  const hoverItem = hoveredPoint && !drag ? resolveItem(hoveredPoint.item) : null;
  const hoverLeft = hover ? clamp(hover.x + 14, 12, Math.max(12, size.width - HOVER_CARD_WIDTH - 12)) : 0;
  const hoverTop = hover ? clamp(hover.y + 14, 12, Math.max(12, size.height - 200)) : 0;

  return (
    <div className="memento-graph" ref={wrapperRef}>
      {!hasItems ? (
        <p className="memento-graph__empty">{emptyMessage}</p>
      ) : (
        <svg
          ref={svgRef}
          className={`memento-graph__canvas${drag ? ' is-dragging' : hover ? ' is-pointing' : ''}`}
          width={size.width}
          height={size.height}
          role="img"
          aria-label={`Memory graph with ${items.length} memories in ${clusters.filter((c) => !c.hideArea).length} clusters`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={() => setDrag(null)}
          onPointerLeave={() => setHover(null)}
        >
          <g className="memento-graph__grid">
            {gridX.map((x) => (
              <line key={`gx${x}`} x1={x} y1={0} x2={x} y2={size.height} />
            ))}
            {gridY.map((y) => (
              <line key={`gy${y}`} x1={0} y1={y} x2={size.width} y2={y} />
            ))}
          </g>
          <g>{areas}</g>
          <g>{edgeLines}</g>
          <g>{nodes}</g>
        </svg>
      )}

      {hasItems && (
        <div className="memento-graph__zoom">
          <button
            type="button"
            className="memento-icon-button"
            onClick={() => zoomBy(size.width / 2, size.height / 2, 1.25)}
            aria-label="Zoom in"
            title="Zoom in"
          >
            <PlusIcon size={14} />
          </button>
          <button
            type="button"
            className="memento-icon-button"
            onClick={() => zoomBy(size.width / 2, size.height / 2, 1 / 1.25)}
            aria-label="Zoom out"
            title="Zoom out"
          >
            <MinusIcon size={14} />
          </button>
          <button
            type="button"
            className="memento-graph__zoom-value"
            onClick={() => setView({ zoom: 1, offsetX: 0, offsetY: 0 })}
            title="Reset view"
          >
            {Math.round(view.zoom * 100)}%
          </button>
        </div>
      )}

      {hasNewNodes && hasItems && (
        <div className="memento-graph__legend">
          <span>
            <span className="memento-graph__legend-mark" aria-hidden="true">
              ◆
            </span>
            new {period}
          </span>
          {items.some((item) => !item.isNew) && (
            <span>
              <span className="memento-graph__legend-mark" aria-hidden="true">
                ●
              </span>
              existing memory
            </span>
          )}
        </div>
      )}

      {hoverItem && (
        <div
          className={`memento-graph__hover${hoverItem.isNew && !hoverItem.inactive ? ' is-new' : ''}`}
          style={{ left: hoverLeft, top: hoverTop, width: HOVER_CARD_WIDTH }}
        >
          <div className="memento-card__top">
            <span className="memento-card__origin">
              {hoverItem.isNew && <span className="memento-pill memento-pill--new">NEW</span>}
              <span className="memento-card__mission">{getMissionName(hoverItem.session)}</span>
            </span>
          </div>
          <div className="memento-card__meta">
            <span className={`memento-pill memento-pill--${sourceTone(hoverItem.sourceType)}`}>
              {sourceLabel(hoverItem.sourceType)}
            </span>
            {visibleActionLabels(hoverItem.action).map((label) => (
              <span key={label} className="memento-pill memento-pill--amber">
                {label}
              </span>
            ))}
            {hasPreferenceSignal(hoverItem.action, hoverItem.preference) && <PreferencePill vote={hoverItem.preference} />}
            {hoverItem.inactive && <span className="memento-pill memento-pill--muted">Inactive</span>}
            {formatRetention(hoverItem.weight) && (
              <span className="memento-card__retention">Retention {formatRetention(hoverItem.weight)}</span>
            )}
          </div>
          {hoverItem.inactive && <p className="memento-card__reason">Inactive reason: {inactiveReasonLabel(hoverItem)}</p>}
          <p className="memento-graph__hover-text">{memoryHeadline(hoverItem)}</p>
        </div>
      )}
    </div>
  );
};
