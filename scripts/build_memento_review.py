#!/usr/bin/env python3
"""
Builds the Memento page's Memory Review data (public/projects/memento/memory-review.json) from one study
participant's records. It replays the review screen the participant saw after onboarding and after each of the
nine mission sessions (the "after" snapshots; the page has no before/after toggle).

Source: the analysis workspace's participant layer (Memento_Analysis/data/participants, local only):
  memories_0_1_2.jsonl, memory_cluster_snapshots.jsonl, memory_retrieval_logs.jsonl,
  memory_activation_logs.jsonl, missions.jsonl, mission_participants.jsonl, embeddings.npy

Per review (0 = onboarding, 1-9 = sessions) the page gets:
  - the snapshot's active memories, clusters (label, summary, related actions) and similarity edges
  - each shown memory's retention at that review, replayed from the retrieval, decay and activation logs. New
    memories start at 0.5, so a past review shows its own weights, not the final ones.
  - why each inactive memory was inactive at that time: deactivated by the participant (with their reason),
    archived as a near-duplicate, or retention decayed to 0
  - the memories created since the previous review (diamonds, NEW, +n) and those archived in between
Cluster colors map the snapshots' stable color indexes onto the Fig2 palette. Clusters shown together never
share a color, and a color index keeps its color across reviews.

De-identification:
  - Memory ids, uids, emails, timestamps, embeddings and agent replies (`output`) stay out.
  - The participant's display name, which the clustering prompt wrote into cluster summaries, becomes "the user".
  - Internal ids quoted in memory text (the artboard UUIDs in final-design memories) are dropped.
  - The build fails if a name token, an email, an original id or a UUID survives anywhere in the output.

Korean text: inputs are shown as English translations from --translations, a JSON object keyed by
sha1(korean)[:12]. The Korean original stays for "Show original input". --worksheet writes every string that
still needs a translation. --review writes a Markdown file with all the text the page would publish, to read
before committing. Keep that file out of the repository.

  python3 scripts/build_memento_review.py \\
      --source ~/Desktop/GIT/Memento_Analysis/data/participants --participant 5 \\
      --translations assets/memento/p5-translations.json \\
      --out public/projects/memento/memory-review.json --review /tmp/memento-review.md
"""

import argparse
import hashlib
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

INITIAL_WEIGHT = 0.5
ONBOARDING = 'onboarding'
SESSIONS = 9

MISSION_TITLE_RULES = [
    (re.compile(r'^스타트업 랜딩페이지 디자인 · (.+)$'), 'Startup Landing Page · {}'),
    (re.compile(r'^이커머스 제품 리스팅 페이지 디자인 · (.+)$'), 'E-commerce Product Listing Page · {}'),
    (re.compile(r'^포트폴리오 히어로 섹션 디자인 · (.+)$'), 'Portfolio Hero Section · {}'),
]
FINAL_DESIGN = re.compile(r'^최종 디자인 확정: 시안 (\d+)(?: · (.+))?$')
PREFERENCE = re.compile(r'^선호 표시: (좋아요|싫어요)\s*\n(?:\s*\n)?이유: (.*?)\n\s*\n평가된 답변의 원래 질문:\s*\n(.*)$', re.S)
HANGUL = re.compile('[가-힣]')
EMAIL = re.compile(r'[\w.+-]+@[\w-]+\.[\w.-]+')
UUID = re.compile(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', re.I)
# Final-design memories quote the artboard id the agent returned ("artboard ID <id>", "on artboard <id>",
# "as <id>"). The id goes with its lead-in so the sentence still reads.
QUOTED_ID = re.compile(r'\s*(?:as\s+|on\s+artboard\s+)?' + UUID.pattern, re.I)


def key_of(text):
    return hashlib.sha1(text.encode('utf-8')).hexdigest()[:12]


def load_rows(source, name, participant=None):
    rows = []
    with open(source / name, encoding='utf-8') as handle:
        for line in handle:
            row = json.loads(line)
            if participant is None or row.get('_p') == participant:
                rows.append(row)
    return rows


class Translator:
    """English for Korean strings; records what is missing instead of failing on the first one."""

    def __init__(self, table):
        self.table = table
        self.missing = {}

    def __call__(self, korean, kind):
        korean = (korean or '').strip()
        if not korean:
            return ''
        if not HANGUL.search(korean):
            return korean
        key = key_of(korean)
        if key in self.table:
            return self.table[key]
        self.missing[key] = {'kind': kind, 'ko': korean}
        return korean


class Scrubber:
    """Replaces the participant's display name(s) with "the user", drops quoted internal ids, and checks that no
    trace of the name is left."""

    def __init__(self, names):
        self.names = sorted({name.strip() for name in names if name and name.strip()}, key=len, reverse=True)
        self.tokens = sorted({token for name in self.names for token in re.split(r'\s+', name) if len(token) >= 2})

    def __call__(self, text):
        if not text:
            return text
        text = QUOTED_ID.sub('', text)
        for name in self.names:
            pattern = re.escape(name) + r"(['’]s)?"
            text = re.sub(r'(^|[.!?]\s+|\n\s*)' + pattern, lambda m: m.group(1) + 'The user' + ("'s" if m.group(2) else ''), text)
            text = re.sub(r'\b' + pattern, lambda m: 'the user' + ("'s" if m.group(1) else ''), text)
        return text

    def leaks(self, blob):
        found = []
        for token in self.names + self.tokens:
            if re.search(r'(?<![\w])' + re.escape(token) + r'(?![\w])', blob):
                found.append('name token')
        return found


def mission_title(raw_title, mission_id):
    if mission_id == ONBOARDING:
        return 'Onboarding'
    for pattern, template in MISSION_TITLE_RULES:
        match = pattern.match(raw_title or '')
        if match:
            return template.format(match.group(1).strip())
    raise SystemExit(f'Unknown mission title pattern for {mission_id}; add a rule to MISSION_TITLE_RULES.')


def headline_and_original(memory, translate):
    """(English headline, Korean original or None) for a memory card."""
    raw_input = (memory.get('input') or '').strip()
    if memory.get('sourceType') == 'before_session':
        source_text = ((memory.get('source') or {}).get('sourceText') or '').strip()
        return translate(source_text or raw_input, 'before-session answer'), raw_input or None

    first_line = raw_input.split('\n', 1)[0].strip()
    final = FINAL_DESIGN.match(first_line)
    if final:
        design = f' · {final.group(2).strip()}' if final.group(2) else ''
        return f'Final design: Concept {final.group(1)}{design}', None

    preference = PREFERENCE.match(raw_input)
    if preference:
        verb = 'Liked' if preference.group(1) == '좋아요' else 'Disliked'
        reason = translate(preference.group(2), 'preference reason')
        request = translate(preference.group(3), 'request')
        headline = f'{verb} the reply to “{request}”'
        if reason:
            headline += f' — “{reason}”'
        return headline, raw_input

    return translate(raw_input, 'request'), raw_input or None


def assign_color_slots(review_snapshots):
    """Stable color index -> palette slot, using as few slots as the largest snapshot needs.

    Indexes that appear in one snapshot never share a slot. Slots go out in order of first appearance (snapshot,
    then list position), so the first snapshot's clusters take the palette's first colors from the top of the list.
    """
    first_seen = {}
    together = defaultdict(set)
    for position, snapshot in enumerate(review_snapshots):
        indexes = [cluster.get('colorIndex') for cluster in snapshot['graphClusters'] if cluster.get('colorIndex') is not None]
        for rank, index in enumerate(indexes):
            first_seen.setdefault(index, (position, rank))
            together[index].update(other for other in indexes if other != index)
    ordered = sorted(first_seen, key=lambda value: first_seen[value])
    largest = max((len(snapshot['graphClusters']) for snapshot in review_snapshots), default=0)

    def search(limit):
        """Exact coloring: most constrained index first (DSATUR), and a new color only one past the highest in use."""
        slots = {}

        def place():
            if len(slots) == len(ordered):
                return True
            index = max(
                (value for value in ordered if value not in slots),
                key=lambda value: (len({slots[other] for other in together[value] if other in slots}),
                                   len(together[value]), -ordered.index(value)),
            )
            taken = {slots[other] for other in together[index] if other in slots}
            ceiling = min(limit, max(slots.values(), default=-1) + 2)
            for slot in range(ceiling):
                if slot not in taken:
                    slots[index] = slot
                    if place():
                        return True
                    del slots[index]
            return False

        return slots if place() else None

    limit = max(largest, 1)
    slots = search(limit)
    while slots is None:
        limit += 1
        slots = search(limit)
    # Renumber the color classes by first appearance, so the first snapshot's list reads palette 0, 1, 2, ...
    renumber = {}
    for index in ordered:
        renumber.setdefault(slots[index], len(renumber))
    return {index: renumber[slot] for index, slot in slots.items()}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--source', required=True, type=Path, help='Memento_Analysis/data/participants')
    parser.add_argument('--participant', required=True, type=int, help='P-number, e.g. 5')
    parser.add_argument('--translations', type=Path, help='JSON {sha1(korean)[:12]: english}')
    parser.add_argument('--out', type=Path, help='output JSON (public/projects/memento/memory-review.json)')
    parser.add_argument('--worksheet', type=Path, help='write the strings that still need a translation here')
    parser.add_argument('--review', type=Path, help='write a Markdown file with every published text here')
    parser.add_argument('--allow-missing', action='store_true', help='keep Korean where a translation is missing')
    args = parser.parse_args()

    source, participant = args.source.expanduser(), args.participant
    table = json.loads(args.translations.read_text(encoding='utf-8')) if args.translations and args.translations.exists() else {}
    translate = Translator(table)

    # ---------------------------------------------------------------- load
    snapshots = load_rows(source, 'memory_cluster_snapshots.jsonl', participant)
    by_phase = {(snapshot['missionId'], snapshot['phase']): snapshot for snapshot in snapshots}
    missions = sorted(
        {snapshot['missionId'] for snapshot in snapshots if snapshot['missionId'] != ONBOARDING},
        key=lambda mission: by_phase[(mission, 'after')]['generatedAt'],
    )
    if len(missions) != SESSIONS:
        raise SystemExit(f'expected {SESSIONS} mission sessions, found {len(missions)}')
    order = {ONBOARDING: 0, **{mission: index + 1 for index, mission in enumerate(missions)}}
    session_key = {mission: f's{index}' for mission, index in order.items()}

    titles = {}
    for row in load_rows(source, 'missions.jsonl'):
        mission = row.get('_mission_id') or row.get('_id')
        if mission in order:
            titles[mission] = row.get('title')
    mission_titles = {session_key[mission]: mission_title(titles.get(mission), mission) for mission in order}

    memories = load_rows(source, 'memories_0_1_2.jsonl', participant)
    memories = [memory for memory in memories if (memory.get('source') or {}).get('missionId') in order]
    memories.sort(key=lambda m: (order[m['source']['missionId']], m.get('createdAt') or 0, m['_id']))
    short = {memory['_id']: f'm{index + 1}' for index, memory in enumerate(memories)}
    by_id = {memory['_id']: memory for memory in memories}
    session_of = {memory['_id']: order[memory['source']['missionId']] for memory in memories}

    names = {row.get('displayName') for row in load_rows(source, 'mission_participants.jsonl', participant)}
    for extra in ('users.jsonl', 'auth_users.jsonl'):
        if (source / extra).exists():
            for row in load_rows(source, extra, participant):
                names.update({row.get('displayName'), row.get('display_name'), row.get('name')})
    scrub = Scrubber(names - {None})
    uids = {row.get('_uid') for row in snapshots + memories if row.get('_uid')}

    # ------------------------------------------------------- retention replay
    logs = sorted(load_rows(source, 'memory_retrieval_logs.jsonl', participant), key=lambda row: row['createdAt'])
    activations = load_rows(source, 'memory_activation_logs.jsonl', participant)
    applied = sorted(
        (row for row in activations if row.get('applied') and row.get('appliedAt') and row.get('memoryId') in by_id),
        key=lambda row: row['appliedAt'],
    )
    events = defaultdict(list)
    for log in logs:
        for kind in ('scoreDeltas', 'idleDecayDeltas'):
            for delta in log.get(kind) or []:
                if isinstance(delta, dict) and delta.get('memoryId') in by_id:
                    events[delta['memoryId']].append((log['createdAt'], delta.get('previousWeight'), delta.get('weight')))
    for row in applied:
        events[row['memoryId']].append((row['appliedAt'], row.get('previousWeight'), INITIAL_WEIGHT if row['active'] else 0.0))
    for timeline in events.values():
        timeline.sort(key=lambda event: event[0])

    def weight_at(memory_id, when):
        timeline = events.get(memory_id) or []
        last = None
        for moment, _previous, weight in timeline:
            if moment > when:
                break
            last = weight
        if last is not None:
            return last
        if timeline:
            return timeline[0][1] if timeline[0][1] is not None else INITIAL_WEIGHT
        final = by_id[memory_id].get('weight')
        return final if isinstance(final, (int, float)) else INITIAL_WEIGHT

    def deactivation_at(memory_id, when):
        state = None
        for row in applied:
            if row['appliedAt'] > when:
                break
            if row['memoryId'] == memory_id:
                state = row
        return state if state is not None and not state['active'] else None

    # ------------------------------------------------------------ positions
    embeddings = np.load(source / 'embeddings.npy', mmap_mode='r')
    matrix = np.stack([np.asarray(embeddings[memory['_embedding_index']], dtype=np.float64) for memory in memories])
    matrix -= matrix.mean(axis=0)
    _u, _s, components = np.linalg.svd(matrix, full_matrices=False)
    projected = matrix @ components[:2].T
    projected /= np.maximum(np.abs(projected).max(axis=0), 1e-9)
    position = {memory['_id']: [round(float(x), 3), round(float(y), 3)] for memory, (x, y) in zip(memories, projected)}

    # --------------------------------------------------------- memories out
    memories_out = []
    for memory in memories:
        headline, original = headline_and_original(memory, translate)
        signal = memory.get('preferenceSignal')
        vote = signal.get('vote') if isinstance(signal, dict) else None
        keywords = []
        for word in list(memory.get('keywords') or []) + list(memory.get('keyword') or []):
            if word and word not in keywords:
                keywords.append(word)
        entry = {
            'id': short[memory['_id']],
            'session': session_of[memory['_id']],
            'sourceType': memory.get('sourceType'),
            'action': memory.get('agentActionCategory') or memory.get('action') or '',
            'semantic': scrub(memory.get('semantic') or ''),
            'episodic': scrub(memory.get('episodic') or ''),
            'input': scrub(headline),
            'original': scrub(original) if original and original != headline else None,
            'keywords': [scrub(word) for word in keywords],
            'preference': {'good': 'like', 'bad': 'dislike'}.get(vote),
            'position': position[memory['_id']],
        }
        memories_out.append({key: value for key, value in entry.items() if value not in (None, '', [])})

    # -------------------------------------------------------------- reviews
    reviews = [ONBOARDING] + missions
    # Fig2 shows the session-1 review, so its clusters take the palette's first colors from the top of its list.
    color_order = [missions[0], ONBOARDING] + missions[1:]
    color_slots = assign_color_slots([by_phase[(mission, 'after')] for mission in color_order])

    sessions_out = []
    previous_review = None
    for mission in reviews:
        index = order[mission]
        snapshot = by_phase[(mission, 'after')]
        moment = snapshot['generatedAt']
        cumulative = [memory['_id'] for memory in memories if session_of[memory['_id']] <= index]
        promoted = [memory_id for memory_id in cumulative if session_of[memory_id] == index]
        archived_now = [
            memory_id for memory_id in cumulative
            if by_id[memory_id].get('archivedAt') and by_id[memory_id]['archivedAt'] <= moment
            and (previous_review is None or previous_review < by_id[memory_id]['archivedAt'])
        ]
        active = set(snapshot['itemIds'])
        unknown = active - set(cumulative)
        if unknown:
            raise SystemExit(f'review {index}: {len(unknown)} active memories outside the shown set')
        weights, inactive = {}, {}
        for memory_id in cumulative:
            weight = weight_at(memory_id, moment)
            if memory_id not in active:
                disabled = deactivation_at(memory_id, moment)
                archived_at = by_id[memory_id].get('archivedAt')
                if disabled:
                    detail = scrub(translate(disabled.get('reason'), 'deactivation reason'))
                    inactive[short[memory_id]] = ['user', detail] if detail else 'user'
                elif archived_at and archived_at <= moment:
                    inactive[short[memory_id]] = 'similar'
                else:
                    inactive[short[memory_id]] = 'zero'
                    weight = 0
            weights[short[memory_id]] = round(float(weight if weight is not None else INITIAL_WEIGHT), 2)
        clusters = []
        for cluster in snapshot['graphClusters']:
            members = [short[item] for item in cluster.get('itemIds') or [] if item in short]
            if not members:
                continue
            clusters.append({
                'id': cluster.get('id'),
                'label': scrub(cluster.get('label') or ''),
                'summary': scrub(cluster.get('summary') or ''),
                'relatedActions': list(cluster.get('relatedActions') or []),
                'itemIds': members,
                'colorIndex': color_slots.get(cluster.get('colorIndex'), 0),
            })
        edges = [
            [short[edge['sourceId']], short[edge['targetId']], round(float(edge['weight']), 3)]
            for edge in snapshot.get('graphEdges') or []
            if edge.get('sourceId') in short and edge.get('targetId') in short
        ]
        sessions_out.append({
            'index': index,
            'missionId': session_key[mission],
            'promotedIds': [short[memory_id] for memory_id in promoted],
            'sessionArchivedIds': [short[memory_id] for memory_id in archived_now],
            'itemIds': [short[memory_id] for memory_id in cumulative if memory_id in active],
            'clusters': clusters,
            'edges': edges,
            'weights': weights,
            'inactive': inactive,
        })
        previous_review = moment

    output = {
        'version': 3,
        'sample': False,
        'participant': f'P{participant}',
        'missions': mission_titles,
        'memories': memories_out,
        'sessions': sessions_out,
    }

    # ------------------------------------------------------------- checks
    if translate.missing:
        print(f'{len(translate.missing)} strings have no translation yet.', file=sys.stderr)
        if args.worksheet:
            args.worksheet.write_text(json.dumps(translate.missing, ensure_ascii=False, indent=1), encoding='utf-8')
            print(f'worksheet: {args.worksheet}', file=sys.stderr)
        if not args.allow_missing:
            raise SystemExit('add the translations (or pass --allow-missing) and run again')

    blob = json.dumps(output, ensure_ascii=False)
    problems = scrub.leaks(blob)
    if EMAIL.search(blob):
        problems.append('email address')
    if any(uid in blob for uid in uids):
        problems.append('uid')
    if any(memory['_id'] in blob for memory in memories) or 'mission-2026' in blob:
        problems.append('original id')
    if UUID.search(blob):
        problems.append('internal id (UUID)')
    if problems:
        raise SystemExit(f'de-identification check failed: {sorted(set(problems))}')

    slot_count = max(color_slots.values()) + 1 if color_slots else 0
    print(f'P{participant}: {len(memories_out)} memories, {len(sessions_out)} reviews, {slot_count} cluster colors, '
          f'{len(scrub.names)} name(s) scrubbed', file=sys.stderr)

    if args.out:
        args.out.write_text(json.dumps(output, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        print(f'wrote {args.out} ({args.out.stat().st_size / 1024:.0f} KB)', file=sys.stderr)
    if args.review:
        args.review.write_text(review_markdown(output), encoding='utf-8')
        print(f'review: {args.review}', file=sys.stderr)


def review_markdown(data):
    """Every text the page publishes, grouped for a read-through before committing."""
    lines = [f"# Memento memory review data — {data['participant']}", '',
             'Everything below ends up in public/projects/memento/memory-review.json.', '']
    missions = data['missions']
    by_session = defaultdict(list)
    for memory in data['memories']:
        by_session[memory['session']].append(memory)
    reasons = {}
    for session in data['sessions']:
        for memory_id, value in session['inactive'].items():
            if isinstance(value, list):
                reasons[memory_id] = value[1]
    for index in sorted(by_session):
        lines += [f"## Memories from {missions.get(f's{index}', f's{index}')} (session {index})", '']
        for memory in by_session[index]:
            lines.append(f"### {memory['id']} · {memory.get('sourceType')} · {memory.get('action')}"
                         + (f" · {memory['preference']}" if memory.get('preference') else ''))
            lines.append(f"- **Headline (EN):** {memory.get('input', '')}")
            if memory.get('original'):
                lines.append(f"- **Original (KO):** {memory['original']}".replace('\n', ' ⏎ '))
            lines.append(f"- **Semantic:** {memory.get('semantic', '')}")
            lines.append(f"- **Episodic:** {memory.get('episodic', '')}")
            if memory.get('keywords'):
                lines.append(f"- **Keywords:** {', '.join(memory['keywords'])}")
            if memory['id'] in reasons:
                lines.append(f"- **Deactivation reason:** {reasons[memory['id']]}")
            lines.append('')
    for session in data['sessions']:
        title = missions[session['missionId']]
        name = title if session['index'] == 0 else f"Session {session['index']} — {title}"
        lines += [f"## Review after {name}", '',
                  f"{len(session['itemIds'])} active, {len(session['inactive'])} inactive, "
                  f"{len(session['clusters'])} clusters, {len(session['edges'])} edges", '']
        for cluster in session['clusters']:
            lines.append(f"- **{cluster['label']}** ({len(cluster['itemIds'])}): {cluster['summary']}")
        lines.append('')
    return '\n'.join(lines) + '\n'


if __name__ == '__main__':
    main()
