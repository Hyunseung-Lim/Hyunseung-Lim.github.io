import { useMemo } from 'react';
// Anonymized team data built by scripts/build-crafteam-teams.mjs from the raw study export in private/ (git-ignored).
// Never import the raw export: everything under src/ ships in the public bundle.
import crafteamTeams from '../../../Data/crafteam_teams.json';

const GRAPH_WIDTH = 260;
const GRAPH_HEIGHT = 200;
const GRAPH_PADDING = 32;
const OWNER_NODE_RADIUS = 14;
const AGENT_NODE_RADIUS = 10;
const OWNER_NODE = '나';

const normalizePositions = (team, ownerGraphLabel = 'Me') => {
  const agentsByKey = new Map((team.agents ?? []).map((agent) => [agent.key, agent]));
  const nodes = [];

  Object.entries(team.positions ?? {}).forEach(([key, position]) => {
    if (key === OWNER_NODE) {
      nodes.push({
        id: 'owner',
        key: OWNER_NODE,
        label: ownerGraphLabel,
        type: 'owner',
        x: position.x,
        y: position.y,
        radius: OWNER_NODE_RADIUS
      });
      return;
    }

    const agent = agentsByKey.get(key);
    if (agent) {
      nodes.push({
        id: key,
        key,
        label: agent.name ?? key,
        type: 'agent',
        x: position.x,
        y: position.y,
        radius: AGENT_NODE_RADIUS
      });
    }
  });

  if (nodes.length === 0) {
    // fallback layout: owner at center, agents arranged radially
    const agents = team.agents ?? [];
    const nodeCount = Math.min(agents.length, 6);
    const radius = Math.min(GRAPH_WIDTH, GRAPH_HEIGHT) / 2 - GRAPH_PADDING;

    nodes.push({
      id: 'owner',
      key: OWNER_NODE,
      label: ownerGraphLabel,
      type: 'owner',
      x: GRAPH_WIDTH / 2,
      y: GRAPH_HEIGHT / 2,
      radius: OWNER_NODE_RADIUS
    });

    for (let index = 0; index < nodeCount; index += 1) {
      const agent = agents[index];
      const angle = (index / Math.max(1, nodeCount)) * Math.PI * 2;
      nodes.push({
        id: agent.key,
        key: agent.key,
        label: agent.name ?? `Agent ${index + 1}`,
        type: 'agent',
        x: GRAPH_WIDTH / 2 + radius * Math.cos(angle),
        y: GRAPH_HEIGHT / 2 + radius * Math.sin(angle),
        radius: AGENT_NODE_RADIUS
      });
    }

    return nodes;
  }

  const [minX, maxX] = nodes.reduce(
    ([min, max], node) => [Math.min(min, node.x), Math.max(max, node.x)],
    [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
  );
  const [minY, maxY] = nodes.reduce(
    ([min, max], node) => [Math.min(min, node.y), Math.max(max, node.y)],
    [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
  );

  const scaleX = (GRAPH_WIDTH - GRAPH_PADDING * 2) / Math.max(1, maxX - minX);
  const scaleY = (GRAPH_HEIGHT - GRAPH_PADDING * 2) / Math.max(1, maxY - minY);

  return nodes.map((node) => ({
    ...node,
    x: GRAPH_PADDING + (node.x - minX) * scaleX,
    y: GRAPH_HEIGHT - GRAPH_PADDING - (node.y - minY) * scaleY,
    radius: node.radius ?? (node.type === 'owner' ? OWNER_NODE_RADIUS : AGENT_NODE_RADIUS)
  }));
};

const buildEdges = (team, nodes) => {
  const nodeMap = new Map(nodes.map((node) => [node.key, node]));

  return (team.relationships ?? [])
    .map((relationship) => {
      const fromNode = nodeMap.get(relationship.from);
      const toNode = nodeMap.get(relationship.to);

      if (!fromNode || !toNode) {
        return null;
      }

      return {
        id: `${fromNode.id}-${toNode.id}-${relationship.type}`,
        from: fromNode,
        to: toNode,
        type: relationship.type
      };
    })
    .filter(Boolean);
};

const TeamStructureStat = ({ label, value }) => (
  <div className="crafteam-team-card__stat">
    <span className="crafteam-team-card__stat-value">{value}</span>
    <span className="crafteam-team-card__stat-label">{label}</span>
  </div>
);

const TeamStructureGraph = ({ team, ownerLabel = 'Me', participantLabel }) => {
  const nodes = useMemo(() => normalizePositions(team, ownerLabel), [team, ownerLabel]);
  const edges = useMemo(() => buildEdges(team, nodes), [team, nodes]);

  return (
    <svg
      className="crafteam-team-graph"
      viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`${participantLabel ?? ownerLabel} team structure`}
    >
      <defs>
        <marker
          id="crafteam-arrow-solid"
          markerWidth="10"
          markerHeight="10"
          refX="8"
          refY="5"
          orient="auto"
          markerUnits="userSpaceOnUse"
        >
          <path d="M0,0 L10,5 L0,10 z" fill="#4c59c7" />
        </marker>
        <marker
          id="crafteam-arrow-dashed"
          markerWidth="10"
          markerHeight="10"
          refX="8"
          refY="5"
          orient="auto"
          markerUnits="userSpaceOnUse"
        >
          <path d="M0,0 L10,5 L0,10 z" fill="#8590d3" />
        </marker>
      </defs>

      {edges.map((edge) => {
        const dx = edge.to.x - edge.from.x;
        const dy = edge.to.y - edge.from.y;
        const length = Math.hypot(dx, dy) || 1;
        const startOffset = edge.from.radius ?? AGENT_NODE_RADIUS;
        const endOffset = (edge.to.radius ?? AGENT_NODE_RADIUS) + 4;
        const startX = edge.from.x + (dx / length) * startOffset;
        const startY = edge.from.y + (dy / length) * startOffset;
        const endX = edge.to.x - (dx / length) * endOffset;
        const endY = edge.to.y - (dy / length) * endOffset;

        const edgeClass = `crafteam-team-graph__edge crafteam-team-graph__edge--${edge.type?.toLowerCase?.() ?? 'peer'}`;
        const markerEnd = edge.type === 'SUPERVISOR' ? 'url(#crafteam-arrow-solid)' : undefined;

        return (
          <line
            key={edge.id}
            x1={startX}
            y1={startY}
            x2={endX}
            y2={endY}
            className={edgeClass}
            markerEnd={markerEnd}
          />
        );
      })}

      {nodes.map((node) => (
        <g key={node.id} className="crafteam-team-graph__node" transform={`translate(${node.x}, ${node.y})`}>
          <circle
            r={node.radius ?? (node.type === 'owner' ? OWNER_NODE_RADIUS : AGENT_NODE_RADIUS)}
            className={`crafteam-team-graph__node-circle crafteam-team-graph__node-circle--${node.type}`}
          />
          <text className="crafteam-team-graph__node-label" dy={node.type === 'owner' ? 32 : 26}>
            {node.label}
          </text>
        </g>
      ))}
    </svg>
  );
};

// One row per participant (P1..Pn in the order they first appear in the data), teams numbered within each row.
const PARTICIPANT_ROWS = (() => {
  const rows = new Map();

  crafteamTeams.forEach((team) => {
    if (!rows.has(team.participant)) {
      rows.set(team.participant, {
        participantLabel: `P${team.participant}`,
        participantIndex: team.participant,
        teams: []
      });
    }

    const row = rows.get(team.participant);
    row.teams.push({ team, teamSequence: row.teams.length + 1 });
  });

  return Array.from(rows.values()).sort((a, b) => a.participantIndex - b.participantIndex);
})();

export const CrafteamTeamStructure = ({ fadeRef }) => {
  return (
    <div className="crafteam-team-grid">
      {PARTICIPANT_ROWS.map(({ participantLabel, participantIndex, teams }) => (
        <div className="crafteam-team-row" key={`participant-row-${participantIndex}`}>
          {teams.map(({ team, teamSequence }) => {
            const stats = team.activity;

            return (
              <article
                key={`${participantLabel}-team-${teamSequence}`}
                className="crafteam-team-card"
                ref={fadeRef}
              >
                <header className="crafteam-team-card__header">
                  <div className="crafteam-team-card__title-row">
                    <h3 className="crafteam-team-card__title">
                      <span className="crafteam-team-card__title-participant">{participantLabel}</span>{' '}
                      <span className="crafteam-team-card__title-team">Team{teamSequence}</span>
                    </h3>
                  </div>
                </header>

                <p className="crafteam-team-card__topic">
                  <span className="crafteam-team-card__topic-label">Topic:</span>{' '}
                  {team.topic ?? 'Untitled brief'}
                </p>

                <TeamStructureGraph
                  team={team}
                  ownerLabel="Me"
                  participantLabel={participantLabel}
                />

                <footer className="crafteam-team-card__stats">
                  <TeamStructureStat label="Ideas" value={stats.ideaGeneration} />
                  <TeamStructureStat label="Evaluation" value={stats.evaluation} />
                  <TeamStructureStat label="Feedback" value={stats.feedback} />
                  <TeamStructureStat label="Requests" value={stats.request} />
                </footer>
              </article>
            );
          })}
        </div>
      ))}
    </div>
  );
};
