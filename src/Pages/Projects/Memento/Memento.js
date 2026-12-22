import { useState } from 'react';
import { Topbar } from '../../../Components/Topbar/topbar';
import { Footer } from '../../../Components/Footer/footer';
import { PageLoadGuard } from '../../../Components/PageLoader/PageLoadGuard';
import { useFadeInAnimation } from '../../../hooks/useFadeInAnimation';
import { useProjectPageFrame } from '../../../hooks/useProjectPageFrame';
import { useTheme } from '../../../contexts/ThemeContext';
import { PROJECTS } from '../../../Data/projectsMeta';
import {
  ProjectHeader,
  ProjectBanner,
  ProjectDivider,
  ProjectBibtexSection,
  collectProjectAssets
} from '../../../Components/ProjectPage';
import { assetUrl } from '../../../Components/ProjectPage/assetUrl';
import { MementoUI, MEMENTO_UI_ASSET_PATHS } from './MementoUI';
import { MementoFindings } from './MementoFindings';
import './Memento.css';

const projectData = PROJECTS.memento;

// arXiv BibTeX until the CHI 2027 proceedings are out (then the ACM DL export). public/bib/hyunseung_chi_2027.bib
// holds the same entry plus the abstract, which the Scholar landing page reads.
const BIBTEX = `@misc{lim2026remembermelikethat,
      title={Remember Me, But Not Like That: Exploring User Expectations of Agent Memory in Design Collaboration Across Sessions},
      author={Hyunseung Lim and Sunmyeong Lee and Kihoon Son and Taewan Kim and Hwajung Hong},
      year={2026},
      eprint={2612.31810},
      archivePrefix={arXiv},
      primaryClass={cs.HC},
      url={https://arxiv.org/abs/2612.31810},
}`;

// Paper figures (scripts/make_figures.py): the light SVG export and a dark recolor on the Memory UI's dark tokens.
// width/height are the SVG's own size, so the box keeps its aspect ratio before the image loads.
const FIGURES = {
  overview: { light: '/projects/memento/overview.webp', dark: '/projects/memento/overview_dark.webp', width: 1987, height: 731 },
  studyProcedure: {
    light: '/projects/memento/study_procedure.webp',
    dark: '/projects/memento/study_procedure_dark.webp',
    width: 1623,
    height: 469
  }
};

const PAGE_ASSETS = collectProjectAssets(projectData, [
  ...Object.values(FIGURES).flatMap(({ light, dark }) => [light, dark]),
  ...MEMENTO_UI_ASSET_PATHS
]);

// Figures keep the text column's width like Feed-O-Meter's; `wide` breaks one out to the demo frame's width
// (System Overview, whose labels are too small at the column width).
const Figure = ({ figure, alt, wide = false, fadeRef }) => {
  const { isDark } = useTheme();
  return (
    <div className={`memento-figure${wide ? ' memento-figure--wide' : ''} project-fade-block`} ref={fadeRef}>
      <img
        src={assetUrl(isDark ? figure.dark : figure.light)}
        alt={alt}
        width={figure.width}
        height={figure.height}
        loading="lazy"
      />
    </div>
  );
};

// Same skeleton as Feed-O-Meter: intro, System Overview (figure + text), the system demo (<ProjectDemo>, image
// below 1200px), User Study > Study Procedure, then the findings tables. Texts condense the CHI 2027 paper
// (abstract, 3.1 System Overview, 4 User Study).
export const MementoProject = () => {
  const [scrollRoot, setScrollRoot] = useState(null);
  const fadeInRef = useFadeInAnimation({ root: scrollRoot });
  const { pageClassName, shouldHideThemeToggle } = useProjectPageFrame(
    projectData.banner ?? null,
    projectData.themeMode ?? 'auto'
  );

  return (
    <PageLoadGuard assets={PAGE_ASSETS} message={`Loading ${projectData.title}...`}>
      <div className={`${pageClassName} project-page--${projectData.id}`}>
        <Topbar hideThemeToggle={shouldHideThemeToggle} />
        <ProjectBanner project={projectData} />

        <div className="project-container" ref={setScrollRoot}>
          <ProjectHeader project={projectData} fadeRef={fadeInRef} />
          <main className="project-content">
            <section className="project-section project-section--intro">
              <p className="section-text project-fade-block" ref={fadeInRef}>
                As design collaboration with LLM-based agents continues across sessions, agent memory becomes important
                for carrying forward users' work practices and preferences. However, stored memories can be accurate yet
                still not match what users want remembered, which may hinder sustained collaboration. We developed
                Memento, a technology probe that lets users compare the agent's memories with their expectations and
                record how they want to resolve mismatches. We deployed it in a two-week, nine-session study with 20
                participants experienced in visual interface design.
              </p>
            </section>
            <section className="project-section memento-overview-section">
              <h2 className="section-title project-fade-block" ref={fadeInRef}>
                System Overview
              </h2>
              <Figure
                figure={FIGURES.overview}
                wide
                alt="Overview of Memento: the Design Workspace UI, the memory architecture (construction, management, and retrieval), and the Memory UI"
                fadeRef={fadeInRef}
              />
              <p className="section-text memento-figure-description project-fade-block" ref={fadeInRef}>
                Memento is a web application where users carry out visual interface design tasks with an LLM-based
                agent that maintains a long-term memory across sessions. In the Design Workspace UI, users work on a
                different design mission in each session, asking the agent to search for references, develop design
                ideas, and generate mockups. The agent builds its memory from these interactions, and after each
                session, users inspect and intervene in the new memories through the Memory UI. The updated memory
                carries over into the agent's work in the next session.
              </p>
            </section>
            <section className="project-section memento-ui-section">
              <h2 className="section-title project-fade-block" ref={fadeInRef}>
                Memory UI of Memento
              </h2>
              <MementoUI fadeRef={fadeInRef} />
            </section>
            <ProjectDivider fadeRef={fadeInRef} />
            <section className="project-section memento-study-section">
              <h2 className="section-title project-fade-block" ref={fadeInRef}>
                User Study
              </h2>
              <div className="memento-study-subsection">
                <h3 className="section-subtitle project-fade-block" ref={fadeInRef}>
                  Study Procedure
                </h3>
                <Figure
                  figure={FIGURES.studyProcedure}
                  alt="Study procedure: an introductory session, nine main sessions over two weeks, and a post-study interview, with one main session expanded into a pre-session note, a 30-minute design session, and a 10-minute memory review"
                  fadeRef={fadeInRef}
                />
                <p className="section-text memento-figure-description project-fade-block" ref={fadeInRef}>
                  Over two weeks, 20 participants experienced in visual interface design completed an introductory
                  session and nine main sessions with Memento, followed by a post-study interview. Each main session
                  consisted of an optional pre-session note, a 30-minute design session with the agent, and a memory
                  review, in which participants inspected the memories formed in that session and deactivated those
                  they did not want kept.
                </p>
              </div>
            </section>
            <ProjectDivider fadeRef={fadeInRef} />
            <MementoFindings fadeRef={fadeInRef} />
            <ProjectBibtexSection fadeRef={fadeInRef} text={BIBTEX} />
          </main>
        </div>

        <Footer />
      </div>
    </PageLoadGuard>
  );
};
