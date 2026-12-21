import { OffRecordLayout } from '../OffRecordLayout';
import { PageLoadGuard } from '../../../Components/PageLoader/PageLoadGuard';
import { assetUrl } from '../../../Components/ProjectPage/assetUrl';
import './movie.css';

const AWARD_LABEL = 'Best Motion Picture';

// Newest year first, nominees in title order. Each poster is public/movies/<year>/<poster>.webp, built from
// assets/movies/<year>/<poster>.png by scripts/make_posters.py.
const MOVIE_YEARS = [
  {
    year: 2026,
    nominees: [
      { title: 'Digger', poster: 'digger' },
      { title: 'Possible Love', poster: 'possible_love' },
      { title: 'You Can See Everything', poster: 'you_can_see_everything' }
    ]
  },
  {
    year: 2025,
    nominees: [
      { title: 'One Battle After Another', poster: 'one_battle_after_another' },
      { title: 'Sinners', poster: 'sinners' },
      { title: 'The World of Love', poster: 'the_world_of_love' }
    ]
  },
  {
    year: 2024,
    nominees: [
      { title: 'Anatomy of a Fall', poster: 'anatomy_of_a_fall' },
      { title: 'Look Back', poster: 'look_back' },
      { title: 'The Zone of Interest', poster: 'the_zone_of_interest' }
    ]
  },
  {
    year: 2023,
    nominees: [
      { title: 'Monster', poster: 'monster' },
      { title: 'Oppenheimer', poster: 'oppenheimer' },
      { title: 'Spider-Man: Across the Spider-Verse', poster: 'spider-man_across_the_spider_verse' }
    ]
  },
  {
    year: 2022,
    nominees: [
      { title: 'Decision to Leave', poster: 'decision_to_leave' },
      { title: 'Everything Everywhere All at Once', poster: 'everything_everywhere_all_at_once' },
      { title: 'The Worst Person in the World', poster: 'the_worst_person_in_the_world' }
    ]
  }
];

const posterSrc = (year, poster) => assetUrl(`/movies/${year}/${poster}.webp`);

// The loader waits only for the rows on the first screen: phones show two years, desktop the first year and the top
// of the second. Lower rows load lazily, so adding a year doesn't lengthen the wait.
const FIRST_SCREEN_POSTERS = MOVIE_YEARS.slice(0, 2).flatMap(({ year, nominees }) =>
  nominees.map(({ poster }) => posterSrc(year, poster))
);

export const MovieOffRecord = () => (
  <PageLoadGuard assets={FIRST_SCREEN_POSTERS} message="Loading movies...">
    <OffRecordLayout
      pageId="movie"
      title="MOVIE"
      subtitle={(
        <>
          <a
            className="movie-subtitle-link"
            href="https://pedia.watcha.com/ko-KR/users/OkexJPw7rKvdb"
            target="_blank"
            rel="noreferrer"
          >
            Hyunseung
          </a>
          's Movie of the Year
        </>
      )}
    >
      {(fadeInRef) =>
        MOVIE_YEARS.map(({ year, nominees }) => (
          <section className="project-section off-record-movie-section" key={year}>
            <div className="off-record-placeholder-heading project-fade-block" ref={fadeInRef}>
              <p className="off-record-placeholder-title">{AWARD_LABEL}</p>
              <p className="off-record-placeholder-year">{year}</p>
            </div>
            <div className="off-record-movie-row">
              {nominees.map(({ title, poster }) => (
                <article className="off-record-movie-card project-fade-block" ref={fadeInRef} key={title}>
                  <div className="off-record-movie-poster">
                    {/* loading before src: React sets attributes in this order, and Firefox has ignored a lazy flag
                        set after src (bug 1647077). */}
                    <img loading="lazy" className="img-cover" src={posterSrc(year, poster)} alt={`${title} poster`} />
                  </div>
                  <p className="off-record-movie-title">{title}</p>
                </article>
              ))}
            </div>
          </section>
        ))
      }
    </OffRecordLayout>
  </PageLoadGuard>
);
