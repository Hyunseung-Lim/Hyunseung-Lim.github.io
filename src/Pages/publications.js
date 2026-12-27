import React, { useRef, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import '../Components/components.css';
import './pages.css';
import { SegmentedControl } from '../Components/SegmentedButton/segmentedbutton';
import { useFadeInAnimation } from '../hooks/useFadeInAnimation';
import { Topbar } from '../Components/Topbar/topbar';
import { Footer } from '../Components/Footer/footer';
import publicationData from '../Data/publications.json';
import personLinks from '../Data/personLinks.json';

// Fields: "hci" (HCI/HAI) and "ai" (AI/ML/NLP) follow the venue's community (CHI, IJHCS, DIS… vs NeurIPS, EMNLP,
// ACL…; a workshop follows its host conference); the rest are topics. Mobile shows the first three toggles only.

const isArxivLink = (href) => /(^|\/\/|\.)arxiv\.org(\/|$)/i.test(href);

export const Publications = (props) => {
    const fadeInRef = useFadeInAnimation();


    const [isMobile, setIsMobile] = useState(Number(window.innerWidth <= 992));
    
    // Create all refs at component top level
    const fieldControlRef = useRef();
    const typeControlRef = useRef();
    const allRef1 = useRef();
    const hciRef1 = useRef();
    const aiRef1 = useRef();
    const creativityRefMobile = useRef();
    const allRef2 = useRef();
    const hciRef2 = useRef();
    const aiRef2 = useRef();
    const creativityRef = useRef();
    const learningRef = useRef();
    const ethicsRef = useRef();
    const allRef3 = useRef();
    const firstAuthorRef1 = useRef();
    const fullPaperRef = useRef();
    const othersRef3 = useRef();
    const allRef4 = useRef();
    const firstAuthorRef2 = useRef();
    const conferenceRef = useRef();
    const journalRef = useRef();
    const posterRef = useRef();
    const workshopRef = useRef();
    

    useEffect(() => {
        const handleResize = () => {
            setIsMobile(Number(window.innerWidth <= 992));
        };

        window.addEventListener('resize', handleResize);

        return () => {
            window.removeEventListener('resize', handleResize);
        };
    }, []);

    const [fieldValue, setFieldValue] = useState("all");
    const [typeValue, setTypeValue] = useState("all");
    const [yearList, setYearList] = useState([]);
    const [filteredPublications, setFilteredPublications] = useState([]);

    const renderAuthorName = (name, index) => {
        const trimmed = name.trim();
        if (!trimmed) return null;

        const link = personLinks[trimmed];
        const isHighlighted = trimmed === 'Hyunseung Lim';
        const classNames = [];
        if (isHighlighted) classNames.push('highlight_author');

        if (link) {
            classNames.push('author-link');
            return (
                <a
                    href={link}
                    className={classNames.join(' ') || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    {trimmed}
                </a>
            );
        }

        return (
            <span className={classNames.join(' ') || undefined}>
                {trimmed}
            </span>
        );
    };

    const renderAuthors = (authorString) => {
        if (!authorString) {
            return null;
        }

        const authors = authorString.split(',').map((name) => name.trim()).filter(Boolean);
        if (authors.length === 0) {
            return null;
        }

        if (isMobile && authors.length > 6) {
            const displayedAuthors = authors.slice(0, 4);
            const remainingCount = authors.length - displayedAuthors.length;
            const fragments = displayedAuthors.map((name, index) => (
                <React.Fragment key={`${name}-${index}`}>
                    {index > 0 && ', '}
                    {renderAuthorName(name, index)}
                </React.Fragment>
            ));
            fragments.push(
                <React.Fragment key="more-authors">
                    , and {remainingCount} more authors
                </React.Fragment>
            );
            return fragments;
        }

        return authors.map((name, index) => (
            <React.Fragment key={`${name}-${index}`}>
                {index > 0 && ', '}
                {renderAuthorName(name, index)}
            </React.Fragment>
        ));
    };

    function getYear(currentPubs) {
        let newYearList = [];
        for (let i = 0; i < currentPubs.length; i++) {
            if (currentPubs[i].year && currentPubs[i].year > 0 && !newYearList.includes(currentPubs[i].year)) {
                newYearList = [...newYearList, currentPubs[i].year];
            }
        }
        return newYearList.sort((a, b) => b - a);
    }

    useEffect(() => {
        const validData = publicationData.filter(pub => pub.title && pub.year > 0);
        const years = getYear(validData);
        setYearList(years);
        setFilteredPublications(validData);
    }, []);

    useEffect(() => {
        let filteredData = publicationData.filter(pub => pub.title && pub.year > 0);

        if (fieldValue !== "all") {
            filteredData = filteredData.filter(pub => pub.field && pub.field.includes(fieldValue));
        }

        if (typeValue !== "all") {
            if (typeValue === "first_author") {
                filteredData = filteredData.filter(pub => 
                    pub.author && pub.author.startsWith("Hyunseung Lim")
                );
            } else if (typeValue === "full_paper") {
                filteredData = filteredData.filter(pub => 
                    pub.type === "conference" || pub.type === "journal"
                );
            } else if (typeValue === "others_pub") {
                filteredData = filteredData.filter(pub => 
                    pub.type === "poster" || pub.type === "workshop" || pub.type === "preprint"
                );
            } else {
                filteredData = filteredData.filter(pub => pub.type === typeValue);
            }
        }

        const newYears = getYear(filteredData);
        setYearList(newYears);
        setFilteredPublications(filteredData);
    }, [fieldValue, typeValue]);

    return(
        <>
            <Topbar/>
            <div className='page'>
                <div className="publications">
                    <div ref={fadeInRef} className={`selection ${isMobile ? 'selection--mobile' : ''}`}>
                        <SegmentedControl
                            name="field"
                            callback={(val) => setFieldValue(val)}
                            controlRef={fieldControlRef}
                            segments={isMobile ? [
                                {label: "All", value: "all", ref: allRef1},
                                {label: "HCI/HAI", value: "hci", ref: hciRef1},
                                {label: "AI/ML/NLP", value: "ai", ref: aiRef1},
                                {label: "Creativity", value: "creativity", ref: creativityRefMobile}
                            ] : [
                                {label: "All", value: "all", ref: allRef2},
                                {label: "HCI/HAI", value: "hci", ref: hciRef2},
                                {label: "AI/ML/NLP", value: "ai", ref: aiRef2},
                                {label: "Creativity", value: "creativity", ref: creativityRef},
                                {label: "Learning", value: "learning", ref: learningRef},
                                {label: "AI Ethics", value: "ethics", ref: ethicsRef}
                            ]}
                        />
                        <SegmentedControl
                            name="type"
                            callback={(val) => setTypeValue(val)}
                            controlRef={typeControlRef}
                            segments={isMobile ? [
                                {label: "All", value: "all", ref: allRef3},
                                {label: "First Author", value: "first_author", ref: firstAuthorRef1},
                                {label: "Full Paper", value: "full_paper", ref: fullPaperRef},
                                {label: "Others", value: "others_pub", ref: othersRef3}
                            ] : [
                                {label: "All", value: "all", ref: allRef4},
                                {label: "First Author", value: "first_author", ref: firstAuthorRef2},
                                {label: "Conference", value: "conference", ref: conferenceRef},
                                {label: "Journal", value: "journal", ref: journalRef},
                                {label: "Poster", value: "poster", ref: posterRef},
                                {label: "Workshop", value: "workshop", ref: workshopRef}
                            ]}
                        />                    
                    </div>
                    <div className='publicationlist'>
                        {yearList.map(year =>
                            <div key={year}>
                                <div ref={fadeInRef} className="year">{year}</div>
                                {filteredPublications.filter(pub => pub.year === year && pub.title && pub.year > 0).map(publication =>
                                    <div key={publication.title + (publication.authors?.join('') || publication.author || '')} className="publication">
                                        <div ref={fadeInRef} className="info">
                                            <div className="maininfo">
                                                <div ref={fadeInRef} className="title">{publication.title}</div>
                                                <div ref={fadeInRef} className="authors">
                                                    {renderAuthors(publication.author)}
                                                </div>
                                                <div ref={fadeInRef} className="venue-links">
                                                    <span className="venue-text">{publication.venue}</span>
                                                    {/* A track name after the venue, in regular weight: "NeurIPS 2025 Datasets and Benchmarks Track". */}
                                                    {publication.venueNote && (
                                                        <span className="venue-note">{publication.venueNote}</span>
                                                    )}
                                                    {/* Plain text after the venue, desktop only: "Special Issue on AI-Generated Personas" (the title up to its colon;
                                                        the full title is the tooltip). */}
                                                    {publication.specialIssue && !isMobile && (
                                                        <span className="special-issue" title={`Special Issue: ${publication.specialIssue}`}>
                                                            Special Issue on {publication.specialIssue.split(':')[0]}
                                                        </span>
                                                    )}
                                                    {publication.award && (
                                                        <span className="award">{publication.award}</span>
                                                    )}
                                                    {(() => {
                                                        const linkEntries = [];
                                                        const addLink = ({ key, href, label, newTab = true, primary = false }) => {
                                                            if (!href) return;
                                                            const classNames = ['venue-link'];
                                                            if (primary) classNames.push('venue-link--primary');
                                                            const isInternal = !newTab && href.startsWith('/');
                                                            let element;
                                                            if (isInternal) {
                                                                element = (
                                                                    <Link key={key} to={href} className={classNames.join(' ')}>
                                                                        {label}
                                                                    </Link>
                                                                );
                                                            } else {
                                                                const props = {};
                                                                if (newTab) {
                                                                    props.target = '_blank';
                                                                    props.rel = 'noopener noreferrer';
                                                                }
                                                                element = (
                                                                    <a key={key} href={href} className={classNames.join(' ')} {...props}>
                                                                        {label}
                                                                    </a>
                                                                );
                                                            }
                                                            linkEntries.push({
                                                                key,
                                                                primary,
                                                                element
                                                            });
                                                        };

                                                        const projectRoute = publication.project;
                                                        if (projectRoute) {
                                                            addLink({ key: 'project-web', href: projectRoute, label: 'WEB', newTab: false, primary: true });
                                                        }
                                                        if (publication.pdf) addLink({ key: 'pdf', href: `/PDF/${publication.pdf}`, label: 'PDF', primary: true });
                                                        if (publication.doi) addLink({
                                                            key: 'doi',
                                                            href: publication.doi,
                                                            label: isArxivLink(publication.doi) ? 'arXiv' : 'DOI'
                                                        });
                                                        if (publication.link) addLink({ key: 'link', href: publication.link, label: 'LINK' });
                                                        if (publication.recording) addLink({ key: 'recording', href: publication.recording, label: 'REC' });
                                                        if (publication.video) addLink({ key: 'video', href: publication.video, label: 'VID' });
                                                        if (publication.bibtex) addLink({ key: 'bib', href: `/bib/${publication.bibtex}`, label: 'BIB' });

                                                        const visibleEntries = isMobile
                                                            ? linkEntries.filter(entry => entry.primary)
                                                            : linkEntries;

                                                        return visibleEntries.map((entry, index) => (
                                                            <React.Fragment key={entry.key}>
                                                                {index > 0 && <span className="separator"> • </span>}
                                                                {entry.element}
                                                            </React.Fragment>
                                                        ));
                                                    })()}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
            <Footer/>
        </>
    )
}
