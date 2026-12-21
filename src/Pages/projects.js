import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import '../Components/components.css';
import './pages.css';
import { useFadeInAnimation } from '../hooks/useFadeInAnimation';
import { useTheme } from '../contexts/ThemeContext';
import { PROJECTS, PROJECT_ORDER } from '../Data/projectsMeta';
import { SegmentedControl } from '../Components/SegmentedButton/segmentedbutton';

const MOBILE_BREAKPOINT = 768;
const getIsMobileViewport = () =>
  typeof window !== 'undefined' ? window.innerWidth <= MOBILE_BREAKPOINT : false;
// Two rows. The overlap holds CrafTeam on top (centred over both of its columns) and Feed-O-Meter and
// Memento side by side below; each side keeps its own 2x2 block.
const DIAGRAM_PLACEMENT = {
  datopia: { column: 2, row: 1 },
  brownie: { column: 3, row: 1 },
  elevate: { column: 2, row: 2 },
  'aqua-design': { column: 3, row: 2 },
  crafteam: { column: 5, row: 1, colSpan: 2 },
  'feed-o-meter': { column: 5, row: 2 },
  memento: { column: 6, row: 2 },
  panorama: { column: 8, row: 1 },
  stereohunter: { column: 9, row: 1 },
  aqua: { column: 8, row: 2, colSpan: 2 }
};
// Two ellipses with a wide overlap: the lens is wide enough for Feed-O-Meter and Memento side by side,
// yet narrower than the gap to the inner side columns. The overlay box takes the viewBox's aspect
// ratio, so the SVG is not letterboxed and the % label positions line up with the ellipses.
const DIAGRAM_VIEWBOX = { width: 2582, height: 1200 };
const DIAGRAM_ELLIPSES = {
  left: { cx: 903, cy: 600, rx: 893, ry: 593 },
  right: { cx: 1679, cy: 600, rx: 893, ry: 593 }
};
// Times --diagram-scale (components.css), like every other length in the diagram.
const DIAGRAM_LABEL_OFFSET_REM = 2.1;
const formatPercent = (ratio) => `${(ratio * 100).toFixed(2)}%`;
const getLabelStyle = (ellipse) => ({
  left: `${((ellipse.cx / DIAGRAM_VIEWBOX.width) * 100).toFixed(2)}%`,
  top: `calc(${formatPercent((ellipse.cy - ellipse.ry) / DIAGRAM_VIEWBOX.height)} - ${
    DIAGRAM_LABEL_OFFSET_REM
  }rem * var(--diagram-scale))`
});

// List view only: exhibition-type design projects are grouped under one label. Project pages keep their own type.
const LIST_TYPE_LABELS = {
  Exhibition: 'Design Project',
  'Graduation Exhibition': 'Design Project'
};

const handleMouseEnter = (event) => {
  const hoverSrc = event.currentTarget.getAttribute('data-hover');
  if (hoverSrc) {
    event.currentTarget.src = hoverSrc;
  }
};

const handleMouseLeave = (event) => {
  const originalSrc = event.currentTarget.getAttribute('data-original');
  if (originalSrc) {
    event.currentTarget.src = originalSrc;
  }
};

export const Projects = () => {
  const [scrollContainer, setScrollContainer] = useState(null);
  const [isMobileViewport, setIsMobileViewport] = useState(getIsMobileViewport);
  const [layoutMode, setLayoutMode] = useState('grid');
  const tileRefs = useRef(new Map());
  const tilePositionsRef = useRef(new Map());
  const fadeInRef = useFadeInAnimation({
    threshold: 0.1,
    root: scrollContainer
  });
  const handleScrollContainerRef = useCallback((node) => {
    setScrollContainer(node);
  }, []);
  const { isDark } = useTheme();
  const layoutSegments = useMemo(
    () => [
      { label: 'Grid', value: 'grid' },
      { label: 'Diagram', value: 'diagram' },
      { label: 'List', value: 'list' }
    ],
    []
  );

  const handleLayoutModeChange = (mode) => {
    setLayoutMode(mode);
  };

  const assignTileRef = useCallback((projectId, node) => {
    if (node) {
      tileRefs.current.set(projectId, node);
    } else {
      tileRefs.current.delete(projectId);
    }
  }, []);

  const resolveProjectMedia = (project) => {
    const iconPath = isDark && project.iconDark ? project.iconDark : project.icon;
    const hoverPath = isDark && project.hoverIconDark ? project.hoverIconDark : project.hoverIcon;
    const iconSrc = `${process.env.PUBLIC_URL}${iconPath}`;
    const hoverSrc = hoverPath ? `${process.env.PUBLIC_URL}${hoverPath}` : null;
    return { iconSrc, hoverSrc };
  };

  const renderProjectTile = (project, { isDiagramLayout, isListLayout = false }) => {
    const { iconSrc, hoverSrc } = resolveProjectMedia(project);
    const linkTarget = project.href;
    const isExternal = Boolean(project.external);
    const LinkComponent = isExternal ? 'a' : Link;
    const linkProps = isExternal
      ? {
          href: linkTarget,
          target: '_blank',
          rel: 'noopener noreferrer'
        }
      : { to: linkTarget };
    const placement = DIAGRAM_PLACEMENT[project.id];
    const diagramStyle =
      isDiagramLayout && placement
        ? {
            gridColumn: placement.colSpan
              ? `${placement.column} / span ${placement.colSpan}`
              : `${placement.column}`,
            gridRow: placement.rowSpan
              ? `${placement.row} / span ${placement.rowSpan}`
              : `${placement.row}`
          }
        : undefined;

    if (isListLayout) {
      const summary = project.summary ?? project.subtitle ?? '';
      const listType = LIST_TYPE_LABELS[project.projectType] ?? project.projectType;
      const meta = listType;
      const thumbPath = isDark && project.thumbnailDark ? project.thumbnailDark : project.thumbnail;
      const thumbSrc = thumbPath ? `${process.env.PUBLIC_URL}${thumbPath}` : iconSrc;
      return (
        <div
          className="project-tile project-tile--list"
          key={`${project.id}-list`}
          ref={(node) => assignTileRef(project.id, node)}
        >
          <div className="project-tile__fade-wrapper project-list-item" ref={fadeInRef}>
            <LinkComponent {...linkProps} className="project-list-item__link">
              <div className={`project-list-item__media${thumbPath ? '' : ' project-list-item__media--icon'}`}>
                <img src={thumbSrc} alt={`${project.title} thumbnail`} loading="lazy" decoding="async" />
              </div>
              <div className="project-list-item__body">
                {meta && (
                  <p className="project-list-item__meta">
                    {meta}
                    {/* The list wraps the venue in parentheses, so a venue's own note ("CHI 2027 (to appear)")
                        becomes a comma: "(CHI 2027, to appear)", not nested parentheses. */}
                    {project.venue && (
                      <span className="project-list-item__venue"> ({project.venue.replace(/ \((.+)\)$/, ', $1')})</span>
                    )}
                  </p>
                )}
                <h3 className="project-list-item__title">{project.title}</h3>
                {summary && <p className="project-list-item__summary">{summary}</p>}
                {project.period && <p className="project-list-item__period">{project.period}</p>}
                <span className="project-list-item__read" aria-hidden="true">
                  <span>Read</span>
                  <svg
                    className="project-list-item__arrow"
                    viewBox="0 0 28 12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path className="project-list-item__arrow-shaft" d="M1 6h19" vectorEffect="non-scaling-stroke" />
                    <path className="project-list-item__arrow-head" d="M15.5 1.5L20 6l-4.5 4.5" />
                  </svg>
                </span>
              </div>
            </LinkComponent>
          </div>
        </div>
      );
    }

    return (
      <div
        className={`project-tile${isDiagramLayout ? ' project-tile--diagram' : ''}`}
        key={project.id}
        style={diagramStyle}
        ref={(node) => assignTileRef(project.id, node)}
      >
        <div className="project-tile__fade-wrapper" ref={fadeInRef}>
          <LinkComponent
            {...linkProps}
            className="project-tile__link"
          >
            <div className="project-tile__image-container">
              <img
                src={iconSrc}
                data-original={iconSrc}
                data-hover={hoverSrc || undefined}
                alt={`${project.title} icon`}
                className="project-tile__image"
                loading="lazy"
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
              />
            </div>
            <p className="project-tile__title">
              {project.title}
            </p>
            {!isDiagramLayout && project.venue && (
              <p className="project-tile__venue">{project.venue}</p>
            )}
          </LinkComponent>
        </div>
      </div>
    );
  };

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }
    const handleResize = () => {
      setIsMobileViewport(getIsMobileViewport());
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useLayoutEffect(() => {
    if (isMobileViewport && layoutMode !== 'grid') {
      setLayoutMode('grid');
    }
  }, [isMobileViewport, layoutMode]);

  useEffect(() => () => {
    tileRefs.current.clear();
    tilePositionsRef.current.clear();
  }, []);

  const shouldUseDiagramLayout = !isMobileViewport && layoutMode === 'diagram';
  const shouldUseListLayout = !isMobileViewport && layoutMode === 'list';
  const previousLayoutRef = useRef(layoutMode);
  useLayoutEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    const previousLayout = previousLayoutRef.current;
    previousLayoutRef.current = layoutMode;
    // Grid <-> Diagram share the same icon tiles, so they slide into place (FLIP).
    // List has different markup and simply fades in like a fresh page load.
    const involvesList = previousLayout === 'list' || layoutMode === 'list';
    if (involvesList) {
      const positions = new Map();
      tileRefs.current.forEach((node, projectId) => {
        if (node) positions.set(projectId, node.getBoundingClientRect());
      });
      tilePositionsRef.current = positions;
      return undefined;
    }

    const newPositions = new Map();
    tileRefs.current.forEach((node, projectId) => {
      if (!node) {
        return;
      }

      const rect = node.getBoundingClientRect();
      newPositions.set(projectId, rect);
      const previousRect = tilePositionsRef.current.get(projectId);
      if (!previousRect) {
        return;
      }

      const deltaX = previousRect.left - rect.left;
      const deltaY = previousRect.top - rect.top;
      if (deltaX === 0 && deltaY === 0) {
        return;
      }

      node.style.transition = 'none';
      node.style.transform = `translate(${deltaX}px, ${deltaY}px)`;

      requestAnimationFrame(() => {
        node.style.transition = '';
        node.style.transform = '';
      });
    });

    tilePositionsRef.current = newPositions;

    return undefined;
  }, [layoutMode, shouldUseDiagramLayout, shouldUseListLayout, isMobileViewport]);

  const tilesClassName = [
    'project-tiles',
    shouldUseDiagramLayout ? 'project-tiles--diagram' : shouldUseListLayout ? 'project-tiles--list' : 'project-tiles--grid'
  ]
    .filter(Boolean)
    .join(' ');

  const pageClassName = `page page--projects${
    shouldUseDiagramLayout ? ' page--projects--diagram' : ''
  }`;

  return (
    <div className={pageClassName}>
      <div className={`projects${shouldUseDiagramLayout ? ' projects--diagram' : ''}`}>
        {!isMobileViewport && (
          <div className="projects__layout-toggle" ref={fadeInRef}>
            <SegmentedControl
              name="projects-layout"
              segments={layoutSegments}
              value={layoutMode}
              callback={handleLayoutModeChange}
            />
          </div>
        )}
        <div className={tilesClassName} ref={handleScrollContainerRef} data-layout-mode={layoutMode}>
          {shouldUseDiagramLayout && scrollContainer && (
            <div
              className="projects-diagram-overlay"
              aria-hidden="true"
              style={{ aspectRatio: `${DIAGRAM_VIEWBOX.width} / ${DIAGRAM_VIEWBOX.height}` }}
            >
              <svg
                className="projects-diagram-overlay__svg"
                viewBox={`0 0 ${DIAGRAM_VIEWBOX.width} ${DIAGRAM_VIEWBOX.height}`}
                preserveAspectRatio="xMidYMid meet"
                overflow="visible"
                ref={fadeInRef}
              >
                {Object.entries(DIAGRAM_ELLIPSES).map(([key, ellipse]) => (
                  <ellipse
                    key={key}
                    className={`projects-diagram-ellipse projects-diagram-ellipse--${key}`}
                    cx={ellipse.cx}
                    cy={ellipse.cy}
                    rx={ellipse.rx}
                    ry={ellipse.ry}
                  />
                ))}
              </svg>
              <span
                className="projects-diagram-overlay__label projects-diagram-overlay__label--left"
                style={getLabelStyle(DIAGRAM_ELLIPSES.left)}
              >
                <span className="projects-diagram-overlay__label-content" ref={fadeInRef}>
                  Design (+HCI)
                </span>
              </span>
              <span
                className="projects-diagram-overlay__label projects-diagram-overlay__label--right"
                style={getLabelStyle(DIAGRAM_ELLIPSES.right)}
              >
                <span className="projects-diagram-overlay__label-content" ref={fadeInRef}>
                  AI
                </span>
              </span>
            </div>
          )}
          {PROJECT_ORDER.map((projectId) => {
            const project = PROJECTS[projectId];
            if (!project) {
              return null;
            }
            return renderProjectTile(project, {
              isDiagramLayout: shouldUseDiagramLayout,
              isListLayout: shouldUseListLayout
            });
          })}
        </div>
      </div>
    </div>
  );
};
