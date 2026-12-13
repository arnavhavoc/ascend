// Warm-up, day-specific mobility add-ons, ramp-up sets and static stretching.
// `img` = free-exercise-db id (for photo + full instructions) — only where the DB has a real match.
const IMG = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
const im = id => id ? [IMG + id + '/0.jpg', IMG + id + '/1.jpg'] : [];

const M = (id, name, dose, how, img = null, extra = {}) => ({ id, name, dose, how, images: im(img), dbId: img, ...extra });

export const GENERAL_WARMUP = {
  title: 'General warm-up', minutes: 5,
  items: [
    M('wu_cardio', 'Light cardio', '3 min', 'Bike, rower, or brisk incline walk at an easy pace — stop once you feel slightly warm, not tired.', 'Bicycling_Stationary', { timer: 180 }),
    M('wu_armcircles', 'Arm circles', '10 forward · 10 back', 'Arms straight out to the sides. Start with small circles and gradually make them bigger.', 'Arm_Circles'),
    M('wu_catcow', 'Cat-cow', '8 slow reps', 'On hands and knees. Round your spine up (cat), then let your belly drop and chest lift (cow). Move with your breath.', 'Cat_Stretch'),
    M('wu_wgs', "World's greatest stretch", '5 per side', 'Step into a deep lunge, place the same-side hand inside your front foot, then rotate your chest and reach that arm to the ceiling. (Or: bodyweight lunge with a twist.)', 'Worlds_Greatest_Stretch'),
    M('wu_squat', 'Bodyweight squats', '10 reps', 'Slow and controlled — 2–3 s down, full depth you can hold with a neutral spine, knees tracking over toes.', 'Bodyweight_Squat'),
  ],
};

const UPPER_ADDON = [
  M('mo_pullapart', 'Band pull-aparts', '2 × 15', 'Arms straight in front at shoulder height, pull the band apart until it touches your chest. Squeeze shoulder blades.', 'Band_Pull_Apart'),
  M('mo_dislocate', 'Shoulder dislocates', '10 reps', 'Hold a band or stick with a wide grip. Keeping arms straight, slowly raise it overhead and behind you, then back. Widen grip if you have to bend your elbows.'),
  M('mo_scappushup', 'Scapular push-ups', '10 reps', 'In a push-up plank with arms locked, let your chest sink between your shoulder blades, then push the floor away to spread them. Only the shoulder blades move.'),
  M('mo_wallslide', 'Wall slides / thoracic rotations', '8 per side', 'Back, head and arms against a wall in a "goalpost" shape; slide arms up and down without losing contact. Or: on all fours, hand behind head, rotate elbow down then up to the ceiling.'),
  M('mo_extrot', 'Shoulder external rotations', '2 × 12 per side', 'Band or very light dumbbell. Elbow pinned to your side at 90°, rotate the forearm outward and back slowly.', 'External_Rotation_with_Band'),
];

export const DAY_ADDONS = {
  push: { title: 'Shoulder prep', items: UPPER_ADDON },
  upper: { title: 'Shoulder prep', items: UPPER_ADDON },
  pull: { title: 'Back & grip prep', items: [
    M('mo_hang', 'Dead hangs / scapular pulls', '2 × 20–30 s', 'Hang from the pulldown or pull-up bar. For scapular pulls, keep arms straight and pull your shoulders down away from your ears, then relax.', 'Scapular_Pull-Up', { timer: 30 }),
    M('mo_pullapart', 'Band pull-aparts', '2 × 15', 'Arms straight in front at shoulder height, pull the band apart until it touches your chest. Squeeze shoulder blades.', 'Band_Pull_Apart'),
    M('mo_thoracic', 'Thoracic rotations (all fours)', '8 per side', 'On hands and knees, one hand behind your head. Rotate the elbow down toward the other arm, then up toward the ceiling, following it with your eyes.'),
    M('mo_facepull', 'Light face pulls / rear delt flyes', '2 × 15', 'Very light band or cable. Pull toward your forehead with elbows high, finishing with hands beside your ears.', 'Face_Pull'),
    M('mo_wrist', 'Wrist & forearm circles', '10 each direction', 'Arms out, make slow circles with your wrists both ways. Helps elbows and wrists for curls and rows.', 'Wrist_Circles'),
  ] },
  legs: { title: 'Hip & ankle prep', items: null },
  lower: { title: 'Hip & ankle prep', items: null },
};
DAY_ADDONS.legs.items = DAY_ADDONS.lower.items = [
  M('mo_bridge', 'Glute bridges', '2 × 12', 'On your back, knees bent, feet flat. Drive through your heels to lift your hips; squeeze glutes 1 s at the top.', 'Butt_Lift_Bridge'),
  M('mo_latwalk', 'Banded lateral walks', '2 × 10 steps each way', 'Mini band above knees or at ankles, half-squat position. Step sideways keeping tension — don\'t let your knees cave in.', 'Monster_Walk'),
  M('mo_legswing', 'Leg swings', '10 per leg per direction', 'Hold a rack for balance. Swing one leg front-to-back, then side-to-side, gradually increasing the range.'),
  M('mo_9090', 'Hip 90/90 or deep squat hold', '30–45 s', 'Sit with both knees bent at 90° (one in front, one to the side) and sit tall, or sink into a deep bodyweight squat and hold, pushing knees out with elbows.', null, { timer: 45 }),
  M('mo_ankle', 'Ankle rocks against a wall', '10 per side', 'Half-kneel facing a wall, front toes a few cm away. Drive your knee forward over your toes to touch the wall without lifting the heel.'),
  M('mo_hinge', 'Hip hinge practice', '10 reps', 'No weight or a light dumbbell. Soft knees, push hips straight back keeping a flat back until you feel your hamstrings, then stand tall. Do this before Romanian deadlifts.', 'Stiff-Legged_Dumbbell_Deadlift'),
];

/** Which add-on block a day gets (by its name; falls back to the first exercise's muscles). */
export function addonFor(day) {
  const n = (day?.name || '').toLowerCase();
  for (const k of ['push', 'pull', 'legs', 'upper', 'lower']) if (n.includes(k)) return DAY_ADDONS[k];
  if (/leg|glute|quad|ham/.test(n)) return DAY_ADDONS.legs;
  if (/back|bicep/.test(n)) return DAY_ADDONS.pull;
  if (/chest|shoulder|tricep|arm/.test(n)) return DAY_ADDONS.push;
  return null;
}

export const RAMP_UP = {
  title: 'Ramp-up sets',
  note: 'Before your first heavy exercise. Later exercises usually need one light set, or none if the muscles are already warm.',
  steps: [{ pct: 40, reps: '10' }, { pct: 60, reps: '5' }, { pct: 80, reps: '2–3' }],
};

export const STRETCHES = {
  title: 'Static stretching', note: 'Hold each 30–45 s, 1–2 rounds. Mild tension only — never sharp pain. Best after training or on rest days.',
  items: [
    M('st_chest', 'Chest — doorway stretch', '30–45 s', 'Forearm on a door frame, elbow at shoulder height. Step through gently until you feel the chest open.', null, { timer: 40 }),
    M('st_lats', 'Lats — kneeling bench stretch', '30–45 s', 'Kneel facing a bench, elbows on it, hands together. Sit your hips back and let your chest sink toward the floor.', null, { timer: 40 }),
    M('st_shoulder', 'Shoulders — cross-body stretch', '30–45 s / side', 'Bring one straight arm across your chest and pull it in gently with the other hand at the elbow.', 'Shoulder_Stretch', { timer: 40 }),
    M('st_triceps', 'Triceps — overhead stretch', '30–45 s / side', 'Reach one hand down behind your head, grasp the elbow with the other hand and gently pull.', 'Triceps_Stretch', { timer: 40 }),
    M('st_hipflex', 'Hip flexors — half-kneeling lunge', '30–45 s / side', 'Kneel on one knee, other foot forward. Tuck your pelvis under and squeeze the back glute, then shift forward slightly.', 'Kneeling_Hip_Flexor', { timer: 40 }),
    M('st_hams', 'Hamstrings — toe reach', '30–45 s', 'Seated or standing, slight knee bend, hinge at the hips with a long spine and reach toward your toes.', 'Standing_Toe_Touches', { timer: 40 }),
    M('st_quads', 'Quads — standing quad stretch', '30–45 s / side', 'Stand tall, hold a support, pull one heel toward your glute. Keep knees together and hips tucked.', 'Standing_Elevated_Quad_Stretch', { timer: 40 }),
    M('st_glutes', 'Glutes — figure-4 stretch', '30–45 s / side', 'On your back, cross one ankle over the opposite knee and pull that thigh toward your chest.', null, { timer: 40 }),
    M('st_calves', 'Calves — wall calf stretch', '30–45 s / side', 'Hands on a wall, one leg back with the heel down and knee straight. Lean in until you feel the calf.', 'Calf_Stretch_Hands_Against_Wall', { timer: 40 }),
  ],
};

export const RECOVERY = {
  title: 'Active recovery',
  note: 'On Thursday and Sunday: a 10–15 minute walk plus the stretching routine.',
  items: [M('rc_walk', 'Easy walk', '10–15 min', 'Relaxed pace outdoors or on a treadmill. Conversational effort.', 'Walking_Treadmill', { timer: 600 }), ...STRETCHES.items],
};

/** Full pre-workout list for a given routine day. */
export function warmupFor(day) {
  const add = addonFor(day);
  return [{ ...GENERAL_WARMUP, key: 'general' }, ...(add ? [{ ...add, key: 'addon' }] : [])];
}

/** Ramp-up weights for a working weight, rounded to the plate increment. */
export function rampFor(workW, inc = 2.5) {
  const r = v => Math.max(0, Math.round(v / inc) * inc);
  return RAMP_UP.steps.map(s => ({ ...s, w: workW ? r(workW * s.pct / 100) : null }));
}
