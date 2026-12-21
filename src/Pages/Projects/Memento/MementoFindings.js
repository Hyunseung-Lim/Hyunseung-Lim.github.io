import PropTypes from 'prop-types';

// The paper's two Findings tables (memory_type and memory_mismatches), laid out like Feed-O-Meter's categorization table.
// P and S are the numbers of participants (of 20) and sessions (of 180) in which the category or type came up.

const MEMORY_TYPES = [
  {
    category: 'User information',
    counts: 'P: 16, S: 61',
    types: [
      {
        name: 'User design preferences',
        counts: 'P: 12, S: 36',
        description: "The user's preferences for design outcomes, whether expressed in words or shown in action.",
        examples: [
          '“Remember that I prefer information shown as minimally as possible, and follow that when writing design briefs.” (P3, S2)',
          '“I do not prefer serif type in most design cases, so I would rather it not be used.” (P16, S2)'
        ]
      },
      {
        name: 'User work practices',
        counts: 'P: 11, S: 23',
        description: 'Habitual ways in which the user proceeds through design work.',
        examples: [
          '“I like to work by changing one thing at a time, revising one element after another.” (P17, S1)',
          '“Once a mockup exists, I quickly generate several alternatives and compare them to decide the final one.” (P6, S8)'
        ]
      },
      {
        name: 'User vocabulary',
        counts: 'P: 6, S: 15',
        description: 'What the user means by the terms they use to describe designs.',
        examples: [
          '“The line spacing I want, and roughly what 120%, 140%, and 160% line spacing mean.” (P10, S7)',
          '“I want it to know the difference between ‘generate an image yourself,’ ‘search for an image,’ and ‘use the image I provided.’” (P20, S7)'
        ]
      }
    ]
  },
  {
    category: 'Agent directives',
    counts: 'P: 19, S: 108',
    types: [
      {
        name: 'Design directives',
        counts: 'P: 16, S: 58',
        description: 'Rules that the design output must follow.',
        examples: [
          '“Hero section titles should run to at most two lines, with at most one line break.” (P19, S8)',
          '“No mindless overuse of sans serif. Pick the typeface to fit the situation.” (P8, S5)'
        ]
      },
      {
        name: 'Collaboration directives',
        counts: 'P: 14, S: 52',
        description: 'Rules on how the agent should proceed through the work, rather than on what the output should be.',
        examples: [
          '“Keep to the order of new draft, brief, style, reference research, brief revision, style revision, then mockup.” (P9, S4)',
          '“When you fetch three references, do not bring overlapping ones. Bring three that differ.” (P5, S9)'
        ]
      },
      {
        name: 'Communication directives',
        counts: 'P: 12, S: 31',
        description: 'Rules on how the agent should respond and communicate with the user.',
        examples: [
          '“When you bring a reference, tell me specifically which part of that website matched my instruction and why you chose it.” (P5, S7)',
          '“No need to explain at length why you designed it that way. I would rather you kept it dry, like ‘Here is the design.’” (P18, S1)'
        ]
      }
    ]
  },
  {
    category: 'Agent failures',
    counts: 'P: 19, S: 61',
    // No types: the category cell spans the Type column.
    types: [
      {
        name: null,
        description:
          "Incidents in which the agent acted against the user's instructions, which the user wanted remembered so that they would not recur.",
        examples: [
          '“It generates images on its own instead of using the one I provided. I hope this gets fixed.” (P20, S6)',
          '“I asked for the same thing over and over. I want it to remember why I kept asking, and to stop returning the same disappointing result.” (P12, S9)'
        ]
      }
    ]
  }
];

const MEMORY_MISMATCHES = [
  {
    type: 'Incorrect memories',
    counts: 'P: 19, S: 83',
    subtypes: [
      {
        name: 'Misinterpreted intent or behavior patterns',
        counts: 'P: 16, S: 58',
        description:
          'The agent misreads the intent behind task-driven choices or reactions, or generalizes repeated actions and trial and error into preferences or work practices the user does not endorse.'
      },
      {
        name: 'Misunderstood user vocabulary',
        counts: 'P: 5, S: 9',
        description:
          "The agent misunderstands the user's vocabulary, so the stored memory reflects a meaning the user did not intend."
      },
      {
        name: 'Mismatched grouping',
        counts: 'P: 6, S: 17',
        description:
          'The grouping, hierarchy, or labeling of memories does not match how the user understands their relationships.'
      }
    ]
  },
  {
    type: 'Unnecessary memories',
    counts: 'P: 18, S: 59',
    subtypes: [
      {
        name: 'Low-priority information',
        counts: 'P: 17, S: 33',
        description:
          'Minor operations, temporary fixes, or incidental details that the user does not consider worth retaining.'
      },
      {
        name: 'Condition-specific information',
        counts: 'P: 10, S: 24',
        description:
          'Information that applies only under a specific condition, such as the current mission or project, and that the user does not want carried forward to later work.'
      },
      {
        name: 'Unwanted repetition',
        counts: 'P: 2, S: 3',
        description:
          'Repeated or similar memories that the user considers unnecessary, including those they worry may give a preference undue weight.'
      }
    ]
  },
  {
    type: 'Missing memories',
    counts: 'P: 19, S: 62',
    subtypes: [
      {
        name: 'Lost specifics',
        counts: 'P: 16, S: 36',
        description:
          'Specific information conveyed in the interaction, such as keywords, rules, numerical values, or visual details, is missing or reduced to a general description.'
      },
      {
        name: 'Uncaptured information',
        counts: 'P: 9, S: 14',
        description:
          'Information the user wanted remembered but left unexpressed or could not adequately convey in words.'
      },
      {
        name: 'Stored but forgotten or overlooked',
        counts: 'P: 9, S: 14',
        description:
          "Memories that were stored but later deactivated by the system's forgetting mechanism, or remained active but were overlooked by participants during review."
      }
    ]
  }
];

const CountedLabel = ({ label, counts }) => (
  <>
    {label}
    <br />
    <span className="memento-table__count">({counts})</span>
  </>
);

CountedLabel.propTypes = {
  label: PropTypes.string.isRequired,
  counts: PropTypes.string.isRequired
};

export const MementoFindings = ({ fadeRef = null }) => (
  <section className="project-section memento-findings-section">
    <h2 className="section-title project-fade-block" ref={fadeRef}>
      Findings
    </h2>

    <div className="memento-findings-subsection">
      <h3 className="section-subtitle project-fade-block" ref={fadeRef}>
        Types of Information Users Want Remembered
      </h3>
      <div className="memento-table-wrapper project-table-wrapper project-fade-block" ref={fadeRef}>
        <table className="memento-table memento-table--types project-table">
          <thead>
            <tr>
              <th>Category</th>
              <th>Type</th>
              <th className="memento-table__description-heading">Description</th>
              <th className="memento-table__example-heading">Example memory review entry</th>
            </tr>
          </thead>
          <tbody>
            {MEMORY_TYPES.map(({ category, counts, types }) =>
              types.map(({ name, counts: typeCounts, description, examples }, index) => (
                <tr key={`${category}-${name ?? 'all'}`}>
                  {index === 0 && (
                    <td rowSpan={types.length} colSpan={name ? 1 : 2} className="memento-table__group">
                      <CountedLabel label={category} counts={counts} />
                    </td>
                  )}
                  {name && (
                    <td className="memento-table__type">
                      <CountedLabel label={name} counts={typeCounts} />
                    </td>
                  )}
                  <td className="memento-table__description">{description}</td>
                  <td className="memento-table__example">
                    {examples.map((example) => (
                      <span key={example} className="memento-table__quote">
                        {example}
                      </span>
                    ))}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <p className="memento-table-caption project-caption">
          Types of information participants wanted the agent to remember, grouped into user information, agent directives,
          and agent failures, with example entries from their memory reviews. P = participant, S = session. Under each
          category and type, P and S are the numbers of participants (of 20) and sessions (of 180) in which participants
          listed it among what they wanted the agent to remember.
        </p>
      </div>
    </div>

    <div className="memento-findings-subsection">
      <h3 className="section-subtitle project-fade-block" ref={fadeRef}>
        Types of Memory Mismatches
      </h3>
      <div className="memento-table-wrapper project-table-wrapper project-fade-block" ref={fadeRef}>
        <table className="memento-table memento-table--mismatches project-table">
          <thead>
            <tr>
              <th>Type</th>
              <th>Subtype</th>
              <th className="memento-table__description-heading">Description</th>
            </tr>
          </thead>
          <tbody>
            {MEMORY_MISMATCHES.map(({ type, counts, subtypes }) =>
              subtypes.map(({ name, counts: subtypeCounts, description }, index) => (
                <tr key={`${type}-${name}`}>
                  {index === 0 && (
                    <td rowSpan={subtypes.length} className="memento-table__group">
                      <CountedLabel label={type} counts={counts} />
                    </td>
                  )}
                  <td className="memento-table__type">
                    <CountedLabel label={name} counts={subtypeCounts} />
                  </td>
                  <td className="memento-table__description">{description}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <p className="memento-table-caption project-caption">
          Types of memory mismatches participants reported in their post-session memory reviews, grouped into incorrect,
          unnecessary, and missing memories. P and S are the numbers of participants (of 20) and sessions (of 180) in which
          participants reported each type or subtype.
        </p>
      </div>
    </div>
  </section>
);

MementoFindings.propTypes = {
  fadeRef: PropTypes.oneOfType([PropTypes.func, PropTypes.shape({ current: PropTypes.instanceOf(Element) })])
};
