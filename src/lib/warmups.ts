/**
 * Warm-ups and stretches, to read and follow. They are not logged.
 * Warm-ups are moving and done before training; stretches are held and done after.
 */

import type { Muscle } from "./types";

export type WarmupKind = "warm-up" | "stretch";

export interface Warmup {
  id: string;
  name: string;
  kind: WarmupKind;
  /** Muscles it prepares or stretches, the main one first. */
  muscles: Muscle[];
  /** How much: reps or time. */
  dose: string;
  how: string;
  /** Equipment needed, if any (ids from the catalog). */
  needs?: string[];
}

function w(id: string, name: string, kind: WarmupKind, muscles: Muscle[], dose: string, how: string, needs?: string[]): Warmup {
  return { id, name, kind, muscles, dose, how, ...(needs ? { needs } : {}) };
}

/** Five easy minutes that raise body temperature before anything else. */
export const GENERAL_WARMUP: Warmup[] = [
  w("easy_cardio", "Easy cardio", "warm-up", [], "5 minutes",
    "Bike, rower, elliptical or an incline walk at an easy pace. You should be warm and breathing a little harder, not tired."),
  w("jumping_jacks", "Jumping jacks", "warm-up", [], "2 rounds of 30 seconds",
    "Light and quick on the balls of your feet. Step side to side instead if jumping bothers your knees."),
];

export const WARMUPS: Warmup[] = [
  // ---------- warm-ups ----------
  w("arm_circles", "Arm circles", "warm-up", ["shoulders", "chest"], "10 forward, 10 back",
    "Arms straight out to the sides. Start with small circles and make them bigger."),
  w("arm_swings", "Cross-body arm swings", "warm-up", ["chest", "shoulders", "back"], "10 swings",
    "Swing both arms open wide, then across your chest so they cross. Alternate which arm is on top."),
  w("scap_push_up", "Scapular push-up", "warm-up", ["chest", "shoulders", "back"], "10 reps",
    "In a push-up position with straight arms, let your chest sink between your shoulder blades, then push the floor away. Arms stay straight."),
  w("incline_push_up", "Easy incline push-up", "warm-up", ["chest", "triceps", "shoulders"], "10 easy reps",
    "Hands on a bench or bar. Slow and controlled, well short of tiring."),
  w("band_pull_apart", "Band pull-apart", "warm-up", ["back", "shoulders"], "15 reps",
    "Hold a light band at shoulder height with straight arms. Pull it apart until it touches your chest, squeezing your shoulder blades.",
    ["resistance_bands"]),
  w("band_dislocate", "Band pass-through", "warm-up", ["shoulders", "chest"], "10 slow reps",
    "Hold a band wide with straight arms. Raise it over your head and behind you, then back. Widen your grip if it pinches.",
    ["resistance_bands"]),
  w("wall_slide", "Wall slide", "warm-up", ["shoulders", "back"], "10 reps",
    "Back and forearms against a wall, elbows bent at 90 degrees. Slide your arms up as far as you can while keeping contact, then down."),
  w("cat_cow", "Cat-cow", "warm-up", ["back", "core"], "8 slow rounds",
    "On hands and knees. Round your back up as you breathe out, then let your belly drop and look up as you breathe in."),
  w("open_book", "Open book", "warm-up", ["back", "chest"], "8 each side",
    "Lie on your side, knees bent, arms straight in front. Open the top arm across to the other side, following it with your eyes."),
  w("dead_hang", "Dead hang", "warm-up", ["back", "shoulders", "biceps"], "20 to 30 seconds",
    "Hang from a bar with a shoulder-width grip and let your shoulders stretch. Feet can touch a box if needed.",
    ["pull_up_bar"]),
  w("band_curl", "Band curl", "warm-up", ["biceps"], "15 light reps",
    "Stand on a light band and curl. Easy pace to get blood into the elbows.", ["resistance_bands"]),
  w("band_pushdown", "Band pushdown", "warm-up", ["triceps"], "15 light reps",
    "Loop a band over a bar or rack and push down with elbows tucked at your sides.", ["resistance_bands"]),
  w("wrist_elbow_circles", "Wrist and elbow circles", "warm-up", ["biceps", "triceps"], "10 each way",
    "Make circles with your wrists, then with your forearms around the elbows. Useful before any pressing or curling."),
  w("bodyweight_squat", "Body-weight squat", "warm-up", ["quads", "glutes"], "10 slow reps",
    "Feet shoulder width, sit down between your heels and pause at the bottom for a second each rep."),
  w("walking_lunge", "Walking lunge", "warm-up", ["quads", "glutes", "hamstrings"], "8 each leg",
    "Long steps, back knee close to the floor, torso tall. Reach your arms overhead for a bigger stretch."),
  w("leg_swing_front", "Leg swings, front to back", "warm-up", ["hamstrings", "glutes", "quads"], "10 each leg",
    "Hold something for balance. Swing one leg forward and back, letting the range grow each swing."),
  w("leg_swing_side", "Leg swings, side to side", "warm-up", ["glutes"], "10 each leg",
    "Face a wall or rack and swing one leg across your body and out to the side."),
  w("glute_bridge", "Glute bridge", "warm-up", ["glutes", "hamstrings"], "12 reps",
    "Lie on your back, feet flat. Drive through your heels and squeeze your glutes at the top for a second."),
  w("inchworm", "Inchworm", "warm-up", ["hamstrings", "core", "shoulders"], "6 reps",
    "Fold forward, walk your hands out to a push-up position, then walk your feet up to your hands."),
  w("bw_good_morning", "Body-weight good morning", "warm-up", ["hamstrings", "back"], "10 reps",
    "Hands behind your head, soft knees. Push your hips back with a flat back until you feel the hamstrings, then stand up."),
  w("worlds_greatest", "Lunge with reach", "warm-up", ["quads", "hamstrings", "glutes", "back"], "5 each side",
    "Step into a deep lunge, put the same-side hand on the floor, rotate and reach the other arm to the ceiling. Then straighten the front leg."),
  w("monster_walk", "Band side walk", "warm-up", ["glutes"], "10 steps each way",
    "Band just above the knees, half squat. Step sideways keeping tension on the band.", ["resistance_bands"]),
  w("ankle_rock", "Knee-to-wall ankle rock", "warm-up", ["calves"], "10 each leg",
    "Foot a few inches from a wall. Push your knee forward to touch the wall with the heel down."),
  w("calf_raise_bw", "Body-weight calf raise", "warm-up", ["calves"], "15 reps",
    "Rise onto your toes and lower slowly. Do them on a step for more range."),
  w("dead_bug_slow", "Slow dead bug", "warm-up", ["core"], "6 each side",
    "On your back, arms up, knees over hips. Lower the opposite arm and leg while your lower back stays pressed down."),
  w("bird_dog", "Bird dog", "warm-up", ["core", "back", "glutes"], "6 each side",
    "On hands and knees, reach one arm forward and the opposite leg back. Hold two seconds, hips level."),

  // ---------- stretches ----------
  w("doorway_chest", "Doorway chest stretch", "stretch", ["chest", "shoulders"], "30 seconds each side",
    "Forearm on a door frame or rack upright, elbow at shoulder height. Step through until you feel the chest open."),
  w("childs_pose", "Child's pose", "stretch", ["back", "shoulders"], "30 to 60 seconds",
    "Kneel, sit back on your heels and reach your arms long on the floor. Walk your hands to one side to stretch that side's lat."),
  w("lat_stretch", "Lat stretch on a rack", "stretch", ["back"], "30 seconds each side",
    "Hold an upright with one hand, sink your hips back and away until you feel the side of your back stretch."),
  w("cross_body_shoulder", "Cross-body shoulder stretch", "stretch", ["shoulders", "back"], "30 seconds each side",
    "Pull one straight arm across your chest with the other hand. Keep the shoulder down, away from your ear."),
  w("biceps_wall", "Biceps wall stretch", "stretch", ["biceps", "chest"], "30 seconds each side",
    "Palm flat on a wall behind you at shoulder height, thumb up. Turn your body away from the wall."),
  w("overhead_triceps", "Overhead triceps stretch", "stretch", ["triceps", "back"], "30 seconds each side",
    "Reach one hand down your back, then gently push that elbow back with the other hand."),
  w("kneeling_hip_flexor", "Kneeling hip flexor stretch", "stretch", ["quads", "glutes"], "30 to 45 seconds each side",
    "Half kneeling. Squeeze the glute of the back leg and shift forward until the front of that hip stretches."),
  w("standing_quad", "Standing quad stretch", "stretch", ["quads"], "30 seconds each side",
    "Hold one ankle behind you, knees together, and push the hip slightly forward."),
  w("hamstring_stretch", "Straight-leg hamstring stretch", "stretch", ["hamstrings"], "30 seconds each side",
    "Heel on a bench, leg straight. Hinge forward with a flat back until you feel the back of the thigh."),
  w("figure_four", "Figure-four stretch", "stretch", ["glutes"], "30 to 45 seconds each side",
    "On your back, cross one ankle over the other knee and pull the bottom thigh toward you."),
  w("ninety_ninety", "90/90 hip stretch", "stretch", ["glutes"], "30 seconds each side",
    "Sit with both knees bent at 90 degrees, one in front, one to the side. Lean forward over the front shin with a tall chest."),
  w("wall_calf", "Wall calf stretch", "stretch", ["calves"], "30 seconds each, straight and bent knee",
    "Hands on a wall, one foot back with the heel down. Hold with the back knee straight, then bent."),
  w("cobra", "Cobra", "stretch", ["core", "back"], "20 to 30 seconds",
    "Lie face down and press your chest up with your hips on the floor. Only go as high as feels easy on your lower back."),
  w("side_bend", "Standing side bend", "stretch", ["core", "back"], "20 seconds each side",
    "Reach one arm overhead and lean to the opposite side without twisting."),
];

export const WARMUPS_BY_ID: Record<string, Warmup> = Object.fromEntries([...GENERAL_WARMUP, ...WARMUPS].map((x) => [x.id, x]));

/** Warm-ups or stretches for one muscle, the ones aimed at it first. */
export function forMuscle(muscle: Muscle, kind: WarmupKind): Warmup[] {
  return WARMUPS.filter((x) => x.kind === kind && x.muscles.includes(muscle)).sort(
    (a, b) => a.muscles.indexOf(muscle) - b.muscles.indexOf(muscle) || a.name.localeCompare(b.name),
  );
}

/**
 * A short routine for a set of muscles: the moves that cover the most of them,
 * each muscle covered at least once where possible. Skips moves needing
 * equipment the gym lacks.
 */
export function routineFor(muscles: Muscle[], kind: WarmupKind, available?: Set<string>, max = 5): Warmup[] {
  const usable = WARMUPS.filter((x) => x.kind === kind && (!x.needs || !available || x.needs.every((n) => available.has(n))));
  const left = new Set(muscles);
  const out: Warmup[] = [];
  while (out.length < max) {
    let best: Warmup | null = null;
    let score = 0;
    for (const x of usable) {
      if (out.includes(x)) continue;
      const s = x.muscles.filter((m) => left.has(m)).length * 10 + x.muscles.filter((m) => muscles.includes(m)).length;
      if (s > score) {
        best = x;
        score = s;
      }
    }
    if (!best) break;
    out.push(best);
    for (const m of best.muscles) left.delete(m);
    if (!left.size && out.length >= Math.min(3, max)) break;
  }
  return out;
}
