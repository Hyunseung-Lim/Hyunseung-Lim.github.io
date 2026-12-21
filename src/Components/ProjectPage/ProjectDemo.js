import { assetUrl } from './assetUrl';

const joinClasses = (...names) => names.filter(Boolean).join(' ');

/**
 * Interactive system demo (Feed-O-Meter / StereoHunter / Memento).
 * The frame breaks out of the text column to min(1200px, 96vw). Below 1200px the frame and its note
 * are hidden and the static fallback image is shown instead (see .project-demo in project-pages.css).
 */
export const ProjectDemo = ({
  className = '',
  frameClassName = '',
  fadeRef = null,
  note = null,
  fallbackSrc = null,
  fallbackAlt = '',
  children
}) => (
  <section className={joinClasses('project-demo', className, fadeRef ? 'project-fade-block' : '')} ref={fadeRef}>
    <div className={joinClasses('project-demo__frame', 'project-demo-frame', frameClassName)}>{children}</div>
    {note && <p className="project-demo__note project-caption">{note}</p>}
    {fallbackSrc && (
      <div className="project-demo__fallback">
        <img className="img-fluid" src={assetUrl(fallbackSrc)} alt={fallbackAlt} loading="lazy" />
      </div>
    )}
  </section>
);
