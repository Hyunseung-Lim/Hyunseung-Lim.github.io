#!/usr/bin/env node
/**
 * Builds src/Data/crafteam_teams.json, the only CrafTeam study data the site ships, from the raw export.
 *
 * Input:  private/crafteam/structured_teams.json, the raw export (git-ignored). It holds participant emails, names,
 *         profiles, password hashes, survey answers and full chat logs, so nothing under src/ may import it.
 * Output: per team, only what the Team Structure grid draws: the participant number (P1..Pn in order of first
 *         appearance), topic, agent names, node positions, relationships, and activity counts precomputed from the
 *         chat log. Agent ids and node keys become per-team keys (a1, a2, ...); the owner node stays '나'.
 *
 * It refuses to write if a participant identifier (email, owner field, survey name answer) would reach the output.
 *
 *   node scripts/build-crafteam-teams.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SOURCE = path.join(ROOT, 'private', 'crafteam', 'structured_teams.json');
const OUTPUT = path.join(ROOT, 'src', 'Data', 'crafteam_teams.json');
const OWNER_NODE = '나';
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g;

const parseJSON = (value, fallback) => {
  if (!value || typeof value !== 'string') return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

// The rules the page used when it counted activity from the raw chat log.
const countActivity = (chatMessages) => {
  const stats = { ideaGeneration: 0, evaluation: 0, feedback: 0, request: 0 };
  if (!Array.isArray(chatMessages)) return stats;

  chatMessages.forEach((entry) => {
    let message = entry;
    if (typeof message === 'string') {
      try {
        message = JSON.parse(message);
      } catch {
        return;
      }
    }

    if (message?.type === 'system' && typeof message.payload === 'object') {
      const content = message.payload?.content ?? '';
      if (typeof content === 'string') {
        if (content.includes('아이디어를 생성')) stats.ideaGeneration += 1;
        else if (content.includes('아이디어를 평가')) stats.evaluation += 1;
        else if (content.includes('피드백')) stats.feedback += 1;
      }
    } else if (message?.type === 'make_request') {
      stats.request += 1;
    } else if (message?.type === 'feedback_session_summary') {
      stats.feedback += 1;
    }
  });

  return stats;
};

const slimTeam = (team, participant) => {
  const keyByAgentId = new Map();
  const keyByNodeKey = new Map();
  const agents = (Array.isArray(team.agents) ? team.agents : []).map((agent, index) => {
    const key = `a${index + 1}`;
    if (!agent.agentId || !agent.node_key || keyByAgentId.has(agent.agentId) || keyByNodeKey.has(agent.node_key)) {
      throw new Error(`team ${participant}: agent ${index + 1} has a missing or duplicate id/node key`);
    }
    keyByAgentId.set(agent.agentId, key);
    keyByNodeKey.set(agent.node_key, key);
    return { key, name: agent.agent_info?.name ?? agent.node_key };
  });

  // Positions are keyed by node key in the export; entries that match no agent were never drawn.
  const positions = {};
  Object.entries(parseJSON(team.team_info?.nodePositions, {}) ?? {}).forEach(([nodeKey, position]) => {
    if (typeof position?.x !== 'number' || typeof position?.y !== 'number') return;
    const key = nodeKey === OWNER_NODE ? OWNER_NODE : keyByNodeKey.get(nodeKey);
    if (key) positions[key] = { x: position.x, y: position.y };
  });

  // Relationships point at agent ids; ones whose ends match no agent were never drawn.
  const relationships = [];
  const rawRelationships = parseJSON(team.team_info?.relationships, []);
  (Array.isArray(rawRelationships) ? rawRelationships : []).forEach((relationship) => {
    const from = relationship?.from === OWNER_NODE ? OWNER_NODE : keyByAgentId.get(relationship?.from);
    const to = relationship?.to === OWNER_NODE ? OWNER_NODE : keyByAgentId.get(relationship?.to);
    if (from && to) relationships.push({ from, to, type: relationship.type });
  });

  return {
    participant,
    topic: team.team_info?.topic ?? null,
    agents,
    positions,
    relationships,
    activity: countActivity(team.chat)
  };
};

const rawText = fs.readFileSync(SOURCE, 'utf8');
const rawTeams = JSON.parse(rawText);

const participantByOwner = new Map();
const teams = rawTeams.map((team) => {
  const ownerKey = team.owner_info?.id ?? team.owner_info?.email ?? `owner-${team.team_id}`;
  if (!participantByOwner.has(ownerKey)) participantByOwner.set(ownerKey, participantByOwner.size + 1);
  return slimTeam(team, participantByOwner.get(ownerKey));
});

// Privacy gate: no participant identifier may appear anywhere in the output. Only field names are reported.
const sensitive = new Map();
const addSensitive = (value, field) => {
  if (typeof value === 'string' && value.trim().length >= 4) sensitive.set(value.trim(), field);
};
(rawText.match(EMAIL) ?? []).forEach((value) => addSensitive(value, 'email'));
rawTeams.forEach((team) => {
  Object.entries(team.owner_info ?? {}).forEach(([field, value]) => addSensitive(value, `owner_info.${field}`));
  addSensitive(team.team_info?.ownerId, 'team_info.ownerId');
  (team.agents ?? []).forEach((agent) => addSensitive(agent.agent_info?.userId, 'agent_info.userId'));
  (team.evaluations ?? []).forEach((answers) =>
    Object.entries(answers ?? {}).forEach(([question, answer]) => {
      if (question.includes('이름')) addSensitive(answer, 'evaluations.name');
    })
  );
});

const outputText = `[\n${teams.map((team) => `  ${JSON.stringify(team)}`).join(',\n')}\n]\n`;
const leakedFields = [...sensitive].filter(([value]) => outputText.includes(value)).map(([, field]) => field);
if (leakedFields.length > 0 || EMAIL.test(outputText)) {
  console.error(`Refusing to write: participant data would be shipped (${[...new Set(leakedFields)].join(', ') || 'email'}).`);
  process.exit(1);
}

fs.writeFileSync(OUTPUT, outputText);
const count = (pick) => teams.reduce((sum, team) => sum + pick(team), 0);
console.log(`${path.relative(ROOT, OUTPUT)}: ${teams.length} teams, ${participantByOwner.size} participants, ` +
  `${count((t) => t.agents.length)} agents, ${count((t) => t.relationships.length)} relationships, ` +
  `activity total ${count((t) => Object.values(t.activity).reduce((a, b) => a + b, 0))}, ` +
  `${Math.round(Buffer.byteLength(outputText) / 1024)} KB (raw export ${Math.round(Buffer.byteLength(rawText) / 1024)} KB). ` +
  `Checked ${sensitive.size} participant values: none in the output.`);
