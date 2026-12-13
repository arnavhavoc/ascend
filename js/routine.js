import { uid } from './util.js';

// Default routine. Index = JS day of week (0 = Sunday … 6 = Saturday).
// rest = seconds of rest after each set; ss = superset group letter.
const E = (exId, sets, repMin, repMax, rest = 90, extra = {}) => ({ exId, sets, repMin, repMax, rest, ss: '', note: '', ...extra });

export const DEFAULT_ROUTINE = [
  { name: 'Rest', rest: true, exercises: [] },
  { name: 'Push', rest: false, exercises: [
    E('Dumbbell_Bench_Press', 3, 6, 10, 150),
    E('Smith_Machine_Incline_Bench_Press', 3, 8, 12, 120),
    E('Smith_Machine_Overhead_Shoulder_Press', 3, 8, 10, 120),
    E('Butterfly', 2, 10, 15, 75),
    E('Side_Lateral_Raise', 4, 12, 15, 60),
    E('Triceps_Pushdown', 3, 10, 15, 75),
    E('Cable_Rope_Overhead_Triceps_Extension', 2, 10, 15, 75),
  ] },
  { name: 'Pull', rest: false, exercises: [
    E('Wide-Grip_Lat_Pulldown', 3, 8, 12, 120),
    E('T-Bar_Row_with_Handle', 3, 8, 10, 120, { note: 'Chest-supported if available' }),
    E('Seated_Cable_Rows', 2, 10, 12, 90),
    E('Reverse_Flyes', 3, 12, 15, 60),
    E('Preacher_Curl', 3, 8, 12, 75),
    E('Hammer_Curls', 2, 10, 12, 75),
  ] },
  { name: 'Legs', rest: false, exercises: [
    E('Smith_Machine_Squat', 3, 6, 10, 150),
    E('Stiff-Legged_Dumbbell_Deadlift', 3, 8, 10, 120),
    E('Leg_Press', 3, 10, 12, 120),
    E('Lying_Leg_Curls', 3, 10, 15, 75),
    E('Calf_Press_On_The_Leg_Press_Machine', 3, 12, 15, 60),
    E('Knee_Hip_Raise_On_Parallel_Bars', 3, 10, 15, 60),
  ] },
  { name: 'Rest', rest: true, exercises: [] },
  { name: 'Upper', rest: false, exercises: [
    E('Incline_Dumbbell_Press', 3, 8, 10, 120),
    E('One-Arm_Dumbbell_Row', 3, 8, 12, 90),
    E('Seated_Dumbbell_Press', 2, 8, 12, 90),
    E('Close-Grip_Front_Lat_Pulldown', 3, 10, 12, 90),
    E('Cable_Crossover', 2, 12, 15, 75),
    E('Side_Lateral_Raise', 4, 12, 15, 60, { ss: 'A' }),
    E('Reverse_Flyes', 3, 12, 15, 60, { ss: 'A' }),
    E('Standing_Biceps_Cable_Curl', 3, 10, 15, 60, { ss: 'B' }),
    E('Cable_Rope_Overhead_Triceps_Extension', 3, 10, 15, 60, { ss: 'B' }),
  ] },
  { name: 'Lower', rest: false, exercises: [
    E('Leg_Press', 3, 8, 10, 120),
    E('Smith_Machine_Stiff-Legged_Deadlift', 3, 8, 10, 120),
    E('Split_Squat_with_Dumbbells', 2, 8, 12, 90, { note: 'Reps are per leg' }),
    E('Leg_Extensions', 3, 12, 15, 75),
    E('Lying_Leg_Curls', 2, 10, 15, 75),
    E('Hyperextensions_Back_Extensions', 2, 10, 15, 75),
    E('Cable_Crunch', 3, 12, 15, 60),
    E('Standing_Calf_Raises', 3, 12, 15, 60),
  ] },
];

export const freshRoutine = () => DEFAULT_ROUTINE.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e, k: uid() })) }));
