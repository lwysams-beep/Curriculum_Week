import {
  SysConfig,
  StaffingSlot,
  ClassInfo,
  getClassesForConfig,
} from './saveManager';
import { AssignStepId } from './components/SmartAssignModal';

export type AssignScope = 'SINGLE_DAY' | 'ALL_DAYS';

export interface SmartAssignParams {
  config: SysConfig;
  activeDay: string;
  scope: AssignScope;
  schedule: Record<string, StaffingSlot[]>;
  availableTeachers: string[];
  teacherDetails: Record<string, { job: string; short: string }>;
  classTeacherInfo: Record<string, ClassInfo>;
  defaultCapacity: number;
  assignMode: 'AVERAGE' | 'JOB_BASED';
  jobTargets: Record<string, number>;
  jobLimitScope: 'GLOBAL' | 'DAILY';
  assignOrder: AssignStepId[];
  dailyCap: number;
  allowForceFill: boolean;
  hostRestrictions?: Record<string, Record<number, Record<string, string[]>>>;
}

export interface SmartAssignSummary {
  daysAssigned: number;
  trialsRun: number;
  chainSwaps: number;
  loadSwaps: number;
  totalSubstitutes: number;
  minDaily: number;
  maxDaily: number;
  minGlobal: number;
  maxGlobal: number;
}

export interface SmartAssignResult {
  schedule: Record<string, StaffingSlot[]>;
  summary: SmartAssignSummary;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function runOptimizedSmartAssign(
  params: SmartAssignParams
): SmartAssignResult {
  const {
    config,
    activeDay,
    scope,
    schedule,
    availableTeachers,
    teacherDetails,
    classTeacherInfo,
    defaultCapacity,
    assignMode,
    jobTargets,
    jobLimitScope,
    assignOrder,
    dailyCap,
    allowForceFill,
    hostRestrictions = {},
  } = params;

  const isAllowedByHost = (
    dKey: string,
    period: number,
    teacher: string,
    classId: string
  ): boolean => {
    const allowed = hostRestrictions[dKey]?.[period]?.[teacher];
    if (!allowed || allowed.length === 0) return true;
    return allowed.includes(classId);
  };

  const activeClasses = getClassesForConfig(config);
  const allDayKeys = Array.from(
    { length: config.daysCount },
    (_, i) => `Day ${i + 1}`
  );
  const targetDays = scope === 'ALL_DAYS' ? allDayKeys : [activeDay];
  const availableSet = new Set(availableTeachers);

  // Prepare base schedule ensuring all targetDays exist
  const baseSchedule: Record<string, StaffingSlot[]> = {};
  Object.keys(schedule).forEach((dKey) => {
    baseSchedule[dKey] = (schedule[dKey] || []).map((s) => ({
      ...s,
      teachers: [...s.teachers],
    }));
  });
  targetDays.forEach((dKey) => {
    if (!baseSchedule[dKey] || baseSchedule[dKey].length === 0) {
      const slots: StaffingSlot[] = [];
      activeClasses.forEach((cls) => {
        for (let p = 1; p <= config.periodsCount; p++) {
          slots.push({
            classId: cls,
            period: p,
            teachers: [],
            capacity: defaultCapacity,
          });
        }
      });
      baseSchedule[dKey] = slots;
    }
  });

  // Track pre-existing (locked) teacher assignments so we don't move teachers the user manually placed
  const lockedKeys = new Set<string>();
  targetDays.forEach((dKey) => {
    (baseSchedule[dKey] || []).forEach((s) => {
      s.teachers.forEach((t) => {
        lockedKeys.add(`${dKey}__${s.classId}__${s.period}__${t}`);
      });
    });
  });

  const isLocked = (dKey: string, cls: string, p: number, t: string) =>
    lockedKeys.has(`${dKey}__${cls}__${p}__${t}`);

  // Precompute teacher classification & limits
  const totalTeachers = availableTeachers.length || 1;
  let totalGlobalCapacity = 0;
  allDayKeys.forEach((dKey) => {
    const slots = baseSchedule[dKey];
    if (slots && slots.length > 0) {
      totalGlobalCapacity += slots.reduce((sum, s) => sum + s.capacity, 0);
    } else {
      totalGlobalCapacity +=
        activeClasses.length * config.periodsCount * defaultCapacity;
    }
  });
  const globalBaselineLoad = Math.ceil(totalGlobalCapacity / totalTeachers);

  const sampleDaySlots = baseSchedule[targetDays[0]] || [];
  const sampleDailyCapacity = sampleDaySlots.reduce(
    (sum, s) => sum + s.capacity,
    0
  );

  let vpCount = 0;
  let dirCount = 0;
  const teacherRoleType: Record<string, 'VP' | 'DIR' | 'REG'> = {};
  availableTeachers.forEach((t) => {
    const job = teacherDetails[t]?.job || '';
    if (job.includes('副校')) {
      vpCount++;
      teacherRoleType[t] = 'VP';
    } else if (job.includes('主任')) {
      dirCount++;
      teacherRoleType[t] = 'DIR';
    } else {
      teacherRoleType[t] = 'REG';
    }
  });

  const regularCount = Math.max(1, totalTeachers - vpCount - dirCount);
  const vpGlobalCap =
    jobLimitScope === 'GLOBAL'
      ? jobTargets['副校長'] ?? 0
      : (jobTargets['副校長'] ?? 0) * config.daysCount;
  const dirGlobalCap =
    jobLimitScope === 'GLOBAL'
      ? jobTargets['主任'] ?? 0
      : (jobTargets['主任'] ?? 0) * config.daysCount;
  const remainingGlobalCap = Math.max(
    0,
    totalGlobalCapacity - vpCount * vpGlobalCap - dirCount * dirGlobalCap
  );
  const regularGlobalBaseline = Math.max(
    1,
    Math.ceil(remainingGlobalCap / regularCount)
  );

  const vpDailyEst =
    jobLimitScope === 'DAILY'
      ? jobTargets['副校長'] ?? 0
      : Math.ceil((jobTargets['副校長'] ?? 0) / Math.max(1, config.daysCount));
  const dirDailyEst =
    jobLimitScope === 'DAILY'
      ? jobTargets['主任'] ?? 0
      : Math.ceil((jobTargets['主任'] ?? 0) / Math.max(1, config.daysCount));
  const remainingDailyCap = Math.max(
    0,
    sampleDailyCapacity - vpCount * vpDailyEst - dirCount * dirDailyEst
  );
  const regularDailyBaseline = Math.max(
    dailyCap,
    Math.ceil(remainingDailyCap / regularCount)
  );

  const getLimits = (t: string): { maxDay: number; maxGlobal: number } => {
    if (assignMode === 'AVERAGE') {
      return { maxDay: dailyCap, maxGlobal: globalBaselineLoad };
    }
    const role = teacherRoleType[t] || 'REG';
    if (role === 'VP') {
      const limit = jobTargets['副校長'] ?? 0;
      return jobLimitScope === 'GLOBAL'
        ? { maxDay: Math.min(dailyCap, limit), maxGlobal: limit }
        : { maxDay: limit, maxGlobal: limit * config.daysCount };
    }
    if (role === 'DIR') {
      const limit = jobTargets['主任'] ?? 0;
      return jobLimitScope === 'GLOBAL'
        ? { maxDay: Math.min(dailyCap, limit), maxGlobal: limit }
        : { maxDay: limit, maxGlobal: limit * config.daysCount };
    }
    return {
      maxDay: regularDailyBaseline,
      maxGlobal: regularGlobalBaseline,
    };
  };

  // Precompute subject & head lookups
  const isClassHead = (t: string, cls: string) =>
    classTeacherInfo[cls]?.head === t;

  const isSubjectTeacher = (t: string, cls: string) => {
    const info = classTeacherInfo[cls];
    if (!info) return false;
    return (info.subjects || []).some((s) => s.teacher === t);
  };

  const isSubstitute = (t: string, cls: string) => {
    const info = classTeacherInfo[cls];
    if (!info) return false;
    return info.head !== t && !(info.subjects || []).some((s) => s.teacher === t);
  };

  // Precompute global loads from NON-target days (fixed context when scope === 'SINGLE_DAY')
  const fixedGlobalLoad: Record<string, number> = {};
  availableTeachers.forEach((t) => {
    fixedGlobalLoad[t] = 0;
  });
  const targetDaySet = new Set(targetDays);
  Object.keys(baseSchedule).forEach((dKey) => {
    if (targetDaySet.has(dKey)) return;
    (baseSchedule[dKey] || []).forEach((s) => {
      s.teachers.forEach((t) => {
        if (fixedGlobalLoad[t] !== undefined) fixedGlobalLoad[t]++;
      });
    });
  });

  // Compute loads for a candidate schedule
  const computeLoads = (candSched: Record<string, StaffingSlot[]>) => {
    const dayLoads: Record<string, Record<string, number>> = {};
    const globalLoad: Record<string, number> = { ...fixedGlobalLoad };

    targetDays.forEach((dKey) => {
      const dl: Record<string, number> = {};
      availableTeachers.forEach((t) => (dl[t] = 0));
      (candSched[dKey] || []).forEach((s) => {
        s.teachers.forEach((t) => {
          if (dl[t] !== undefined) {
            dl[t]++;
            globalLoad[t] = (globalLoad[t] || 0) + 1;
          }
        });
      });
      dayLoads[dKey] = dl;
    });

    return { dayLoads, globalLoad };
  };

  // Priority B Scoring Function (lower = better):
  // 1) Respect limits -> 2) Daily & Global balance (spread <= 1) -> 3) Minimize substitutes -> 4) Head/Subject bonus
  const evaluateSchedule = (candSched: Record<string, StaffingSlot[]>): number => {
    const { dayLoads, globalLoad } = computeLoads(candSched);
    let cost = 0;

    // 1. Limit violations & daily balance per target day
    targetDays.forEach((dKey) => {
      const dl = dayLoads[dKey];
      const slots = candSched[dKey] || [];
      const dayCapSum = slots.reduce((s, x) => s + x.capacity, 0);
      const dayIdeal = dayCapSum / totalTeachers;

      const regDailyVals: number[] = [];
      availableTeachers.forEach((t) => {
        const l = dl[t] || 0;
        const { maxDay } = getLimits(t);
        if (l > maxDay) {
          cost += (l - maxDay) * 1200;
        }
        if (assignMode === 'AVERAGE' || teacherRoleType[t] === 'REG') {
          regDailyVals.push(l);
          const diff = l - dayIdeal;
          cost += diff * diff * 75;
        }
      });

      if (regDailyVals.length > 0) {
        const spread = Math.max(...regDailyVals) - Math.min(...regDailyVals);
        if (spread > 1) {
          cost += (spread - 1) * 450;
        }
      }

      // Substitute & preference score
      slots.forEach((s) => {
        s.teachers.forEach((t) => {
          if (isSubstitute(t, s.classId)) {
            cost += 95;
          } else if (isClassHead(t, s.classId)) {
            cost -= 10;
          } else if (isSubjectTeacher(t, s.classId)) {
            cost -= 4;
          }
        });
      });
    });

    // 2. Global balance across all teachers
    const globalIdeal =
      Object.values(globalLoad).reduce((a, b) => a + b, 0) / totalTeachers;
    const regGlobalVals: number[] = [];
    availableTeachers.forEach((t) => {
      const gl = globalLoad[t] || 0;
      const { maxGlobal } = getLimits(t);
      if (gl > maxGlobal) {
        cost += (gl - maxGlobal) * 1000;
      }
      if (assignMode === 'AVERAGE' || teacherRoleType[t] === 'REG') {
        regGlobalVals.push(gl);
        const diff = gl - globalIdeal;
        cost += diff * diff * 80;
      }
    });

    if (regGlobalVals.length > 0) {
      const gSpread = Math.max(...regGlobalVals) - Math.min(...regGlobalVals);
      if (gSpread > 1) {
        cost += (gSpread - 1) * 500;
      }
    }

    return cost;
  };

  // Single constructive trial
  const runSingleTrial = (randomize: boolean): Record<string, StaffingSlot[]> => {
    const trialSched: Record<string, StaffingSlot[]> = {};
    Object.keys(baseSchedule).forEach((dKey) => {
      trialSched[dKey] = baseSchedule[dKey].map((s) => ({
        ...s,
        teachers: [...s.teachers],
      }));
    });

    const globalLoad: Record<string, number> = { ...fixedGlobalLoad };
    // Count already-locked teachers in targetDays
    targetDays.forEach((dKey) => {
      (trialSched[dKey] || []).forEach((s) => {
        s.teachers.forEach((t) => {
          if (globalLoad[t] !== undefined) globalLoad[t]++;
        });
      });
    });

    const jitter: Record<string, number> = {};
    availableTeachers.forEach((t) => {
      jitter[t] = randomize ? Math.random() * 0.45 : 0;
    });

    targetDays.forEach((dKey) => {
      const daySlots = trialSched[dKey];
      const dayLoad: Record<string, number> = {};
      availableTeachers.forEach((t) => (dayLoad[t] = 0));
      daySlots.forEach((s) => {
        s.teachers.forEach((t) => {
          if (dayLoad[t] !== undefined) dayLoad[t]++;
        });
      });

      const isFree = (t: string, slot: StaffingSlot) => {
        if (!availableSet.has(t)) return false;
        if (!isAllowedByHost(dKey, slot.period, t, slot.classId)) return false;
        if (slot.teachers.includes(t)) return false;
        return !daySlots.some(
          (s) =>
            s.period === slot.period &&
            s.classId !== slot.classId &&
            s.teachers.includes(t)
        );
      };

      const underLimit = (t: string) => {
        const { maxDay, maxGlobal } = getLimits(t);
        return (dayLoad[t] || 0) < maxDay && (globalLoad[t] || 0) < maxGlobal;
      };

      const assign = (t: string, slot: StaffingSlot) => {
        slot.teachers.push(t);
        dayLoad[t] = (dayLoad[t] || 0) + 1;
        globalLoad[t] = (globalLoad[t] || 0) + 1;
      };

      const slotOrder = randomize ? shuffleArray(daySlots) : daySlots;

      const sortByLoad = (list: string[]) =>
        list.sort((a, b) => {
          const scoreA = (dayLoad[a] || 0) * 1.15 + (globalLoad[a] || 0) + (jitter[a] || 0);
          const scoreB = (dayLoad[b] || 0) * 1.15 + (globalLoad[b] || 0) + (jitter[b] || 0);
          return scoreA - scoreB;
        });

      assignOrder.forEach((step) => {
        if (step === 'class_head') {
          slotOrder.forEach((slot) => {
            if (slot.teachers.length >= slot.capacity) return;
            const head = classTeacherInfo[slot.classId]?.head;
            if (head && isFree(head, slot) && underLimit(head)) {
              assign(head, slot);
            }
          });
        } else if (step === 'subject_teacher') {
          slotOrder.forEach((slot) => {
            if (slot.teachers.length >= slot.capacity) return;
            const subjTeachers = (
              classTeacherInfo[slot.classId]?.subjects || []
            )
              .map((s) => s.teacher)
              .filter((t, i, arr) => arr.indexOf(t) === i);
            const cands = sortByLoad(
              subjTeachers.filter((t) => isFree(t, slot) && underLimit(t))
            );
            for (const t of cands) {
              if (slot.teachers.length < slot.capacity) assign(t, slot);
            }
          });
        } else if (step === 'cross_fill') {
          slotOrder.forEach((slot) => {
            const needed = slot.capacity - slot.teachers.length;
            if (needed <= 0) return;
            const cands = sortByLoad(
              availableTeachers.filter((t) => isFree(t, slot) && underLimit(t))
            );
            for (let i = 0; i < needed; i++) {
              const t = cands.shift();
              if (t) assign(t, slot);
            }
          });
        }
      });

      if (allowForceFill) {
        slotOrder.forEach((slot) => {
          const needed = slot.capacity - slot.teachers.length;
          if (needed <= 0) return;
          const cands = sortByLoad(
            availableTeachers.filter((t) => isFree(t, slot))
          );
          for (let i = 0; i < needed; i++) {
            const t = cands.shift();
            if (t) assign(t, slot);
          }
        });
      }
    });

    return trialSched;
  };

  // Phase 1: Multi-Start Search (36 trials)
  const TRIALS = 36;
  let bestSchedule = runSingleTrial(false);
  let bestCost = evaluateSchedule(bestSchedule);

  for (let i = 1; i < TRIALS; i++) {
    const cand = runSingleTrial(true);
    const cost = evaluateSchedule(cand);
    if (cost < bestCost) {
      bestCost = cost;
      bestSchedule = cand;
    }
  }

  // Phase 2A: Same-Period 2-4 Person Chain Swaps (Augmenting Cycles to cut substitutes with ZERO load change)
  let chainSwaps = 0;
  for (let pass = 0; pass < 4; pass++) {
    let improvedInPass = false;

    targetDays.forEach((dKey) => {
      const daySlots = bestSchedule[dKey] || [];
      for (let p = 1; p <= config.periodsCount; p++) {
        const periodSlots = daySlots.filter((s) => s.period === p);
        if (periodSlots.length < 2) continue;

        // Try to improve any substitute teacher in this period via 2..4-way cyclic swap
        for (let sIdx = 0; sIdx < periodSlots.length; sIdx++) {
          const startSlot = periodSlots[sIdx];
          for (let tPos = 0; tPos < startSlot.teachers.length; tPos++) {
            const subT = startSlot.teachers[tPos];
            if (!isSubstitute(subT, startSlot.classId)) continue;
            if (isLocked(dKey, startSlot.classId, p, subT)) continue;

            // BFS for an improving cycle of length 2..4:
            // node = { slotIdx, teacherIdx }, moving teacher from prevNode -> nextNode
            interface ChainNode {
              slotIdx: number;
              teacher: string;
            }
            const queue: ChainNode[][] = [[{ slotIdx: sIdx, teacher: subT }]];
            let foundChain: ChainNode[] | null = null;

            while (queue.length > 0 && !foundChain) {
              const path = queue.shift()!;
              if (path.length >= 4) continue;
              const last = path[path.length - 1];
              const lastSlot = periodSlots[last.slotIdx];
              const usedSlots = new Set(path.map((n) => n.slotIdx));

              // Look for another slot whose teacher is a NON-substitute for lastSlot.classId
              for (let nextIdx = 0; nextIdx < periodSlots.length; nextIdx++) {
                if (usedSlots.has(nextIdx)) continue;
                const nextSlot = periodSlots[nextIdx];

                for (const candT of nextSlot.teachers) {
                  if (isLocked(dKey, nextSlot.classId, p, candT)) continue;
                  if (lastSlot.teachers.includes(candT)) continue;
                  if (!isAllowedByHost(dKey, p, candT, lastSlot.classId)) continue;
                  // Must genuinely help lastSlot (be non-substitute for lastSlot)
                  if (isSubstitute(candT, lastSlot.classId)) continue;

                  const nextPath = [...path, { slotIdx: nextIdx, teacher: candT }];

                  // Can we close the cycle by putting path[0].teacher (subT) into nextSlot?
                  if (
                    !nextSlot.teachers.includes(subT) &&
                    isAllowedByHost(dKey, p, subT, nextSlot.classId)
                  ) {
                    // Count substitutes before vs after rotating teachers along nextPath:
                    // nextPath[i].slot gets nextPath[i+1].teacher, and last slot gets nextPath[0].teacher
                    let subBefore = 0;
                    let subAfter = 0;
                    for (let k = 0; k < nextPath.length; k++) {
                      const curSlot = periodSlots[nextPath[k].slotIdx];
                      const oldT = nextPath[k].teacher;
                      const newT = nextPath[(k + 1) % nextPath.length].teacher;
                      if (isSubstitute(oldT, curSlot.classId)) subBefore++;
                      if (isSubstitute(newT, curSlot.classId)) subAfter++;
                    }
                    if (subAfter < subBefore) {
                      foundChain = nextPath;
                      break;
                    }
                  }

                  if (nextPath.length < 4) {
                    queue.push(nextPath);
                  }
                }
                if (foundChain) break;
              }
            }

            if (foundChain) {
              // Execute the 2..4 person cyclic swap atomically!
              for (let k = 0; k < foundChain.length; k++) {
                const curSlot = periodSlots[foundChain[k].slotIdx];
                const oldT = foundChain[k].teacher;
                const newT = foundChain[(k + 1) % foundChain.length].teacher;
                const idxInSlot = curSlot.teachers.indexOf(oldT);
                if (idxInSlot >= 0) {
                  curSlot.teachers[idxInSlot] = newT;
                }
              }
              chainSwaps++;
              improvedInPass = true;
            }
          }
        }
      }
    });

    if (!improvedInPass) break;
  }

  bestCost = evaluateSchedule(bestSchedule);

  // Phase 2B: Load-Balancing & Free-Teacher Substitute Replacement (Priority B)
  let loadSwaps = 0;
  for (let pass = 0; pass < 6; pass++) {
    let improved = false;
    const { dayLoads, globalLoad } = computeLoads(bestSchedule);

    targetDays.forEach((dKey) => {
      const daySlots = bestSchedule[dKey] || [];
      for (let p = 1; p <= config.periodsCount; p++) {
        const periodSlots = daySlots.filter((s) => s.period === p);
        const busyInPeriod = new Set<string>();
        periodSlots.forEach((s) =>
          s.teachers.forEach((t) => busyInPeriod.add(t))
        );
        const freeInPeriod = availableTeachers.filter(
          (t) => !busyInPeriod.has(t)
        );
        if (freeInPeriod.length === 0) continue;

        periodSlots.forEach((slot) => {
          for (let tPos = 0; tPos < slot.teachers.length; tPos++) {
            const curT = slot.teachers[tPos];
            if (!availableSet.has(curT)) continue;
            if (isLocked(dKey, slot.classId, p, curT)) continue;

            // Find best free teacher to replace curT if it strictly lowers overall Priority B cost
            let bestRepl: string | null = null;
            let bestNewCost = bestCost;

            for (const freeT of freeInPeriod) {
              if (busyInPeriod.has(freeT)) continue;
              if (!isAllowedByHost(dKey, p, freeT, slot.classId)) continue;
              const { maxDay, maxGlobal } = getLimits(freeT);
              if (
                (dayLoads[dKey][freeT] || 0) >= maxDay ||
                (globalLoad[freeT] || 0) >= maxGlobal
              ) {
                continue;
              }
              // Quick filter: only test if freeT has lower load OR fixes a substitute
              const loadBetter =
                (dayLoads[dKey][freeT] || 0) < (dayLoads[dKey][curT] || 0) ||
                (globalLoad[freeT] || 0) < (globalLoad[curT] || 0);
              const subBetter =
                isSubstitute(curT, slot.classId) &&
                !isSubstitute(freeT, slot.classId);
              if (!loadBetter && !subBetter) continue;

              // Tentatively swap
              slot.teachers[tPos] = freeT;
              const newCost = evaluateSchedule(bestSchedule);
              if (newCost < bestNewCost - 0.5) {
                bestNewCost = newCost;
                bestRepl = freeT;
              }
              // Revert
              slot.teachers[tPos] = curT;
            }

            if (bestRepl) {
              slot.teachers[tPos] = bestRepl;
              busyInPeriod.delete(curT);
              busyInPeriod.add(bestRepl);
              dayLoads[dKey][curT] = (dayLoads[dKey][curT] || 1) - 1;
              dayLoads[dKey][bestRepl] = (dayLoads[dKey][bestRepl] || 0) + 1;
              globalLoad[curT] = (globalLoad[curT] || 1) - 1;
              globalLoad[bestRepl] = (globalLoad[bestRepl] || 0) + 1;
              bestCost = bestNewCost;
              loadSwaps++;
              improved = true;
            }
          }
        });
      }
    });

    if (!improved) break;
  }

  // Final summary stats
  const finalLoads = computeLoads(bestSchedule);
  let totalSubstitutes = 0;
  targetDays.forEach((dKey) => {
    (bestSchedule[dKey] || []).forEach((s) => {
      s.teachers.forEach((t) => {
        if (isSubstitute(t, s.classId)) totalSubstitutes++;
      });
    });
  });

  const activeDayLoads = availableTeachers.map(
    (t) => finalLoads.dayLoads[targetDays[0]]?.[t] || 0
  );
  const allGlobalLoads = availableTeachers.map(
    (t) => finalLoads.globalLoad[t] || 0
  );

  return {
    schedule: bestSchedule,
    summary: {
      daysAssigned: targetDays.length,
      trialsRun: TRIALS,
      chainSwaps,
      loadSwaps,
      totalSubstitutes,
      minDaily: activeDayLoads.length ? Math.min(...activeDayLoads) : 0,
      maxDaily: activeDayLoads.length ? Math.max(...activeDayLoads) : 0,
      minGlobal: allGlobalLoads.length ? Math.min(...allGlobalLoads) : 0,
      maxGlobal: allGlobalLoads.length ? Math.max(...allGlobalLoads) : 0,
    },
  };
}
