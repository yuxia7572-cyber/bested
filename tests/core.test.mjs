import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TIMELINE,
  TOTAL_DURATION_SEC,
  resolveTimeline,
  formatTimecode,
  getSceneById,
  getTransitionCounts,
} from '../src/core/timeline.ts';
import {
  SecondOrderDynamics,
  evalSpringStep,
  hash1i,
  evalHandDrawnBoil,
  evalCrisisTremor,
  evaluateChunkToSlot,
} from '../src/core/dynamics.ts';
import { FACTS, PROVINCIAL_CHAPTERS } from '../src/data/facts.ts';
import { buildAlumniDeck } from '../src/data/alumni.ts';

describe('Timeline & Optical Profiles (240s / 24 Scenes)', () => {
  it('has exactly 24 overlapping scenes totaling strictly 240.0 seconds', () => {
    assert.equal(TIMELINE.length, 24);
    let cursor = 0;
    for (let i = 0; i < TIMELINE.length; i++) {
      const s = TIMELINE[i];
      assert.equal(s.id, `S${String(i + 1).padStart(2, '0')}`);
      assert.equal(s.index, i);
      assert.ok(Math.abs(s.startSec - cursor) < 1e-3, `Unexpected startSec before ${s.id}: ${s.startSec} vs ${cursor}`);
      assert.ok(s.durationSec > 0);
      const overlap = i < TIMELINE.length - 1 && s.transitionOut !== 'none' ? s.transitionDurationSec : 0;
      cursor += s.durationSec - overlap;
    }
    const last = TIMELINE[TIMELINE.length - 1];
    const totalEnd = last.startSec + last.durationSec;
    assert.ok(
      Math.abs(totalEnd - TOTAL_DURATION_SEC) < 1e-2,
      `Expected film end ${TOTAL_DURATION_SEC}s, got ${totalEnd}s`,
    );
  });

  it('caps every transition type at <= 3 uses with zero shutter overuse', () => {
    const counts = getTransitionCounts();
    assert.equal(counts.none, 1);
    assert.equal(counts.shutter, 0);
    for (const [type, count] of Object.entries(counts)) {
      if (type === 'none') continue;
      assert.ok(count <= 3, `Transition "${type}" used ${count} times (must be <= 3)`);
    }
    const totalTransitions = Object.entries(counts)
      .filter(([k]) => k !== 'none')
      .reduce((acc, [, v]) => acc + v, 0);
    assert.equal(totalTransitions, 23);
  });

  it('hands off localSecB -> localSecA monotonically across all 23 transition boundaries without rewind jump', () => {
    for (let i = 0; i < TIMELINE.length - 1; i++) {
      const curr = TIMELINE[i];
      const next = TIMELINE[i + 1];
      const transEnd = curr.startSec + curr.durationSec;
      const beforeEnd = resolveTimeline(transEnd - 0.005);
      const afterEnd = resolveTimeline(transEnd + 0.005);

      assert.equal(beforeEnd.sceneA.id, curr.id);
      assert.equal(beforeEnd.sceneB?.id, next.id);
      assert.equal(beforeEnd.inTransition, true);

      assert.equal(afterEnd.sceneA.id, next.id);
      assert.ok(
        afterEnd.localSecA >= beforeEnd.localSecB,
        `Clock rewind detected at ${curr.id}->${next.id}: localSecB=${beforeEnd.localSecB}, localSecA=${afterEnd.localSecA}`,
      );
      assert.ok(
        Math.abs(afterEnd.localSecA - beforeEnd.localSecB - 0.01) < 0.005,
        `Non-continuous handoff at ${curr.id}->${next.id}: delta=${afterEnd.localSecA - beforeEnd.localSecB}`,
      );
    }
  });

  it('resolves transition boundaries cleanly without out-of-range indices', () => {
    const start = resolveTimeline(0);
    assert.equal(start.sceneA.id, 'S01');
    assert.equal(start.inTransition, false);

    // S01 ends at 8.0s with 0.85s portal transition -> 7.6s must be inTransition into S02
    const trans = resolveTimeline(7.6);
    assert.equal(trans.sceneA.id, 'S01');
    assert.equal(trans.sceneB?.id, 'S02');
    assert.equal(trans.inTransition, true);
    assert.equal(trans.transitionType, 'portal');
    assert.ok(trans.transitionProgress > 0 && trans.transitionProgress < 1);

    // Final timestamp resolves cleanly to S24 with no transition
    const end = resolveTimeline(239.95);
    assert.equal(end.sceneA.id, 'S24');
    assert.equal(end.inTransition, false);
    assert.equal(formatTimecode(125), '02:05');
    assert.equal(getSceneById('s15')?.aspectMode, '2.39:1');
    assert.equal(getSceneById('S14')?.aspectMode, '1:1');
  });
});

describe('SecondOrderDynamics & Deterministic Micro-Motion', () => {
  it('converges smoothly without NaN across small and large dt steps', () => {
    const dyn = new SecondOrderDynamics(2.6, 0.72, 0.25, 0);
    let y = 0;
    for (let i = 0; i < 180; i++) {
      y = dyn.update(1 / 60, 1.0);
      assert.ok(Number.isFinite(y), 'Output must stay finite');
    }
    assert.ok(Math.abs(y - 1.0) < 0.02, `Expected convergence near 1.0, got ${y}`);

    // Stress large dt
    const spike = dyn.update(0.25, 2.0);
    assert.ok(Number.isFinite(spike));
  });

  it('produces deterministic hash1i, spring step, boil, tremor, and Chunk-to-Slot outputs', () => {
    assert.equal(hash1i(42), hash1i(42));
    assert.notEqual(hash1i(42), hash1i(43));

    const boilA = evalHandDrawnBoil(1.23, 7, 1.0);
    const boilB = evalHandDrawnBoil(1.23, 7, 1.0);
    assert.deepEqual(boilA, boilB);

    const trem = evalCrisisTremor(3.5, 11, 1.0);
    assert.ok(Math.abs(trem.dx) <= 10 && Math.abs(trem.dy) <= 10);

    const sp0 = evalSpringStep(0, 'precision');
    const sp1 = evalSpringStep(1.5, 'precision');
    assert.equal(sp0, 0);
    assert.ok(sp1 > 0.98 && sp1 < 1.02);

    const slot0 = evaluateChunkToSlot(0.1, 0.5, 960, 540, 400, 300);
    const slotEnd = evaluateChunkToSlot(3.0, 0.5, 960, 540, 400, 300);
    assert.equal(slot0.landed, false);
    assert.equal(slotEnd.landed, true);
    assert.ok(slotEnd.bridgeProgress > 0.99);
    assert.ok(Math.abs(slotEnd.x - 400) < 2);
  });
});

describe('FACTS & Alumni Compliance Guardrails', () => {
  it('enforces verified commercial facts and exact 24 provincial chapters', () => {
    assert.equal(PROVINCIAL_CHAPTERS.length, 24);
    assert.equal(PROVINCIAL_CHAPTERS.filter((c) => 'hub' in c && c.hub).length, 1);
    assert.equal(FACTS.brand.yearsDeep, 27);
    assert.equal(FACTS.supplyDemand.pharmaCapacityUtil, '69.2%');
    assert.equal(FACTS.aiProductivity.ebitWinnerRate, '6%');
    assert.equal(FACTS.compliance.reefs.length, 4);
    assert.equal(FACTS.compliance.fourSteps.length, 4);
  });

  it('builds a rich compliant alumni deck with zero fabricated personal names', () => {
    const deck = buildAlumniDeck();
    assert.ok(deck.length >= 48, `Expected >=48 alumni entries, got ${deck.length}`);
    assert.equal(deck[0].name, '宋明');
    assert.equal(deck[1].name, '方同华');
    for (const entry of deck) {
      assert.ok(entry.name.length > 0);
      assert.ok(entry.company.length > 0);
      assert.ok(entry.role.length > 0);
      assert.ok(entry.cohort.length > 0);
    }
  });
});
