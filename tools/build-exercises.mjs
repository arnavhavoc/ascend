// Usage: node tools/build-exercises.mjs <path-to-free-exercise-db exercises.json>
// Generates js/exercises.js — curated subset of https://github.com/yuhonas/free-exercise-db (Unlicense / public domain)
import fs from 'node:fs';

const src = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

const IDS = `Dumbbell_Bench_Press Smith_Machine_Incline_Bench_Press Smith_Machine_Overhead_Shoulder_Press Butterfly Side_Lateral_Raise
Triceps_Pushdown Cable_Rope_Overhead_Triceps_Extension Wide-Grip_Lat_Pulldown T-Bar_Row_with_Handle Lying_T-Bar_Row Seated_Cable_Rows
Reverse_Flyes Reverse_Machine_Flyes Preacher_Curl Hammer_Curls Smith_Machine_Squat Stiff-Legged_Dumbbell_Deadlift Leg_Press Lying_Leg_Curls
Seated_Leg_Curl Calf_Press_On_The_Leg_Press_Machine Knee_Hip_Raise_On_Parallel_Bars Incline_Dumbbell_Press One-Arm_Dumbbell_Row
Seated_Dumbbell_Press Close-Grip_Front_Lat_Pulldown Cable_Crossover Standing_Biceps_Cable_Curl Smith_Machine_Stiff-Legged_Deadlift
Split_Squat_with_Dumbbells Leg_Extensions Hyperextensions_Back_Extensions Cable_Crunch Standing_Calf_Raises
Barbell_Bench_Press_-_Medium_Grip Barbell_Squat Barbell_Deadlift Pullups Chin-Up Dips_-_Triceps_Version Dips_-_Chest_Version
Bent_Over_Barbell_Row Standing_Military_Press Barbell_Curl Barbell_Hip_Thrust Barbell_Glute_Bridge Goblet_Squat Dumbbell_Lunges
Face_Pull Hanging_Leg_Raise Plank Arnold_Dumbbell_Press Incline_Dumbbell_Curl Concentration_Curls EZ-Bar_Skullcrusher Pushups
Dumbbell_Shrug Barbell_Shrug Hack_Squat Seated_Calf_Raise Thigh_Adductor Thigh_Abductor Leverage_Chest_Press Leverage_Shoulder_Press
Leverage_Iso_Row Machine_Preacher_Curls Cable_Seated_Lateral_Raise Bent_Over_Two-Dumbbell_Row Dumbbell_Flyes Incline_Cable_Flye
Straight-Arm_Pulldown Russian_Twist Ab_Roller Walking_Treadmill Running_Treadmill Bicycling_Stationary Rowing_Stationary Elliptical_Trainer
Dumbbell_Step_Ups Glute_Kickback Cable_Hammer_Curls_-_Rope_Attachment Triceps_Pushdown_-_Rope_Attachment Smith_Machine_Bench_Press
Romanian_Deadlift Front_Barbell_Squat Sumo_Deadlift Upright_Barbell_Row Crunches Decline_Crunch Cable_Reverse_Crunch Mountain_Climbers
Tricep_Dumbbell_Kickback Cable_Rear_Delt_Fly Underhand_Cable_Pulldowns V-Bar_Pulldown Smith_Machine_Leg_Press Hammer_Grip_Incline_DB_Bench_Press`
  .split(/\s+/).filter(Boolean);

const NAMES = {
  'Dumbbell_Bench_Press': 'Flat Dumbbell Press',
  'Smith_Machine_Incline_Bench_Press': 'Multi-Press (Incline)',
  'Smith_Machine_Overhead_Shoulder_Press': 'Multi-Press (Shoulder)',
  'Butterfly': 'Pec Fly (Machine)',
  'Side_Lateral_Raise': 'Dumbbell Lateral Raise',
  'Triceps_Pushdown': 'Cable Triceps Pushdown',
  'Cable_Rope_Overhead_Triceps_Extension': 'Overhead Triceps Extension',
  'Wide-Grip_Lat_Pulldown': 'Lat Pulldown',
  'T-Bar_Row_with_Handle': 'T-Bar Row',
  'Lying_T-Bar_Row': 'Chest-Supported T-Bar Row',
  'Seated_Cable_Rows': 'Seated Cable Row',
  'Reverse_Flyes': 'Rear Delt Fly (Dumbbell)',
  'Reverse_Machine_Flyes': 'Rear Delt Fly (Machine)',
  'Hammer_Curls': 'Dumbbell Hammer Curl',
  'Smith_Machine_Squat': 'Smith Squat',
  'Stiff-Legged_Dumbbell_Deadlift': 'Dumbbell Romanian Deadlift',
  'Lying_Leg_Curls': 'Leg Curl (Lying)',
  'Seated_Leg_Curl': 'Leg Curl (Seated)',
  'Calf_Press_On_The_Leg_Press_Machine': 'Calf Raise on Leg Press',
  'Knee_Hip_Raise_On_Parallel_Bars': 'Knee Raise',
  'One-Arm_Dumbbell_Row': 'One-Arm Dumbbell Row',
  'Seated_Dumbbell_Press': 'Seated Dumbbell Shoulder Press',
  'Close-Grip_Front_Lat_Pulldown': 'Close-Grip Lat Pulldown',
  'Cable_Crossover': 'Cable Fly',
  'Standing_Biceps_Cable_Curl': 'Cable Curl',
  'Smith_Machine_Stiff-Legged_Deadlift': 'Smith Romanian Deadlift',
  'Split_Squat_with_Dumbbells': 'Dumbbell Split Squat',
  'Leg_Extensions': 'Leg Extension',
  'Hyperextensions_Back_Extensions': 'Back Extension',
  'Standing_Calf_Raises': 'Calf Raise (Standing)',
  'Barbell_Bench_Press_-_Medium_Grip': 'Barbell Bench Press',
  'Pullups': 'Pull-Up',
  'Dips_-_Triceps_Version': 'Triceps Dip',
  'Dips_-_Chest_Version': 'Chest Dip',
  'Standing_Military_Press': 'Overhead Barbell Press',
  'Pushups': 'Push-Up',
  'Walking_Treadmill': 'Treadmill Walk',
  'Running_Treadmill': 'Treadmill Run',
  'Bicycling_Stationary': 'Stationary Bike',
  'Rowing_Stationary': 'Rowing Machine',
};

// Short coaching cues — the "how" at a glance
const CUES = {
  'Dumbbell_Bench_Press': ['Shoulder blades pinned back & down', 'Lower to mid-chest, elbows ~45° from torso', "Press up and slightly in — don't clank the bells"],
  'Smith_Machine_Incline_Bench_Press': ['Bench at 30–45°', 'Bar touches upper chest', 'Elbows under the bar, control the descent'],
  'Smith_Machine_Overhead_Shoulder_Press': ['Bar lowers to chin / upper-chest level', "Brace core, don't over-arch", 'Press to just short of lockout'],
  'Butterfly': ['Slight fixed bend in elbows', 'Squeeze chest to bring handles together', '2–3 s slow return for a deep stretch'],
  'Side_Lateral_Raise': ['Lead with elbows, not hands', 'Raise to shoulder height', 'Light weight, no swinging'],
  'Triceps_Pushdown': ['Elbows glued to your sides', 'Fully lock out and squeeze', 'Only forearms move'],
  'Cable_Rope_Overhead_Triceps_Extension': ['Face away from stack, staggered stance', 'Elbows forward, deep stretch behind head', 'Extend fully, split the rope at the end'],
  'Wide-Grip_Lat_Pulldown': ['Chest up, slight lean back', 'Drive elbows down to back pockets', 'Bar to upper chest, slow full stretch'],
  'T-Bar_Row_with_Handle': ['Hinge with flat back (or use chest pad)', 'Pull handle toward lower chest', 'Squeeze shoulder blades together'],
  'Lying_T-Bar_Row': ['Chest firmly on pad', 'Pull elbows past torso', 'Pause & squeeze at top'],
  'Seated_Cable_Rows': ['Tall chest, neutral spine', 'Row to belly button', 'Let shoulders reach forward on the stretch'],
  'Reverse_Flyes': ['Hinge forward, slight elbow bend', 'Sweep arms out wide', 'Feel the back of the shoulder'],
  'Reverse_Machine_Flyes': ['Handles at shoulder height', 'Push out with back of hands', "Don't shrug"],
  'Preacher_Curl': ['Armpits snug on the pad', 'Full stretch at the bottom', 'Curl without lifting elbows'],
  'Hammer_Curls': ['Palms facing each other', 'Elbows pinned, no swinging', 'Lower under control'],
  'Smith_Machine_Squat': ['Feet slightly in front of the bar', 'Sit to parallel or lower', 'Drive through mid-foot, knees track toes'],
  'Stiff-Legged_Dumbbell_Deadlift': ['Soft knees, push hips back', 'Dumbbells slide down the thighs', 'Stop at hamstring stretch, flat back'],
  'Leg_Press': ['Lower back stays on the pad', 'Lower until knees ~90° or deeper', "Don't slam-lock knees at top"],
  'Lying_Leg_Curls': ['Hips pressed into pad', 'Curl heels to glutes', 'Slow 2–3 s lowering'],
  'Seated_Leg_Curl': ['Lock the thigh pad down', 'Curl fully, squeeze', 'Control the return'],
  'Calf_Press_On_The_Leg_Press_Machine': ['Balls of feet on platform edge', 'Full stretch at bottom, pause', 'Press up onto toes'],
  'Knee_Hip_Raise_On_Parallel_Bars': ['No swinging', 'Curl pelvis up, knees to chest', 'Lower slowly'],
  'Incline_Dumbbell_Press': ['Bench at ~30°', 'Lower to upper chest, deep stretch', 'Press up in a slight arc'],
  'One-Arm_Dumbbell_Row': ['Hand & knee on bench, flat back', 'Pull dumbbell to hip', 'Full stretch at bottom'],
  'Seated_Dumbbell_Press': ['Back against upright bench', 'Lower to ear level', 'Press up without clashing bells'],
  'Close-Grip_Front_Lat_Pulldown': ['V-bar or close grip', 'Pull to upper chest, elbows tight', 'Full stretch overhead'],
  'Cable_Crossover': ['Step forward, slight lean', 'Hug a big tree, soft elbows', 'Cross hands slightly at the end'],
  'Standing_Biceps_Cable_Curl': ['Elbows by your sides', 'Curl & squeeze at the top', 'Slow negative'],
  'Smith_Machine_Stiff-Legged_Deadlift': ['Hip hinge, soft knees', 'Bar travels close to legs', 'Hamstring stretch, flat back'],
  'Split_Squat_with_Dumbbells': ['Long stance, upright torso', 'Drop back knee straight down', 'Push through front heel'],
  'Leg_Extensions': ['Knee lined up with machine pivot', 'Extend & squeeze quads 1 s', 'Slow return'],
  'Hyperextensions_Back_Extensions': ['Pad at hip crease', 'Hinge down with flat back', "Rise to straight line — don't hyperextend"],
  'Cable_Crunch': ['Kneel, rope by your head', 'Crunch ribs toward pelvis', 'Hips stay still'],
  'Standing_Calf_Raises': ['Full stretch at bottom with a pause', 'Rise as high as possible', 'No bouncing'],
};

const BASE = 'https://raw.githubus ercontent.com/yuhonas/free-exercise-db/main/exercises/';
const byId = Object.fromEntries(src.map(e => [e.id, e]));
const out = IDS.map(id => {
  const e = byId[id];
  if (!e) throw new Error('missing ' + id);
  return {
    id, name: NAMES[id] || e.name,
    primary: e.primaryMuscles, secondary: e.secondaryMuscles,
    equipment: e.equipment || 'other', level: e.level, category: e.category,
    instructions: e.instructions, images: e.images.map(p => BASE + p), cues: CUES[id] || [],
  };
});

fs.writeFileSync(new URL('../js/exercises.js', import.meta.url),
  '// AUTO-GENERATED by tools/build-exercises.mjs — data from free-exercise-db (Unlicense / public domain)\n' +
  'export const IMG_BASE = ' + JSON.stringify(BASE) + ';\n' +
  'export const REMOTE_DB = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json";\n' +
  'export const LIBRARY = ' + JSON.stringify(out, null, 0) + ';\n');
console.log('wrote', out.length, 'exercises');
