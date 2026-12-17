# STICKAGEDDON

> *Kung fu · pixel brutality.*

A one-file, dependency-free browser brawler. One stickman. Endless waves. Everything
bleeds. Rendered at a chunky 480×270 and blown up 2× with no smoothing for that
Infernal-Runner crunch, animated with two-segment limbs (elbows, knees) so the kung fu
actually *looks* like kung fu.

Open `index.html` in any modern browser. Press **SPACE**. Try to survive.

---

## The Legend of the Last Lotus Fist

Long ago the Jade Dojo trained only those with a calm heart. Then the Red Sash arrived —
a thousand fighters who had traded their calm for a grudge — and they burned the hall to
its white bones. When the smoke cleared, only one student remained: a lanky, red-banded
nobody the masters had never bothered to name. He had no forms left to learn. No
teaching scrolls. No fear, because the only person who ever believed in him was ash.

What he had was the courtyard, the rubble platforms where the pagodas used to be, and a
fury that moved faster than technique.

That was forty winters ago. The Red Sash come up the mountain every season now, wave
after wave, because a grudge is patient and a hundred men is a *budget*. And the nameless
student — the villagers call him the **Lotus Fist** — is still standing on the same broken
tiles, still too stubborn to die, swinging whatever the dead drop in his hands.

He does not want to win. He is not going to. He just refuses, one more wave, to lose.

*They are coming for your limbs.*

---

## Controls

| Action | Keys |
|---|---|
| Move | `A` / `D` (or `←` `→`) |
| Jump (double jump) | `SPACE` (or `↑`) — hold longer to jump higher |
| Punch | `B` |
| Kick | `N` (becomes a **flying kick** in mid-air) |
| Spin | `M` (ground) → **spin kick**, clears all sides |
| Stomp | `M` (in mid-air) → **super stomp**, ground slam |
| Throw | `B` **while holding shurikens** |
| Pause | `P` |
| Mute | `T` |
| Start / restart | `SPACE` |

**The golden rule:** *do not stop hitting things.* Every connected hit feeds a **combo**
meter. Combos make you hit harder, trigger slow-mo on big impacts, and at 8 / 16 / 26 hits
shout `NICE!` / `WOW!` / `KUNGFU!!!`. Get hit once and the combo dies with your dignity.

---

## Moves

- **Punch** — fast, short reach. With shurikens equipped, `B` throws a star instead.
- **Kick** — a chambered roundhouse. In the air it is a **flying kick**, which *dominates*
  every enemy grab/choke attempt — spam it to break a choke that would otherwise kill you.
- **Spin kick** (`M` on the ground) — a 360° sweep. Hits everything around you and deflects
  incoming shurikens (`CUT!`).
- **Super stomp** (`M` in the air) — drive both feet into the floor for a shockwave that
  launches every nearby enemy. The ground keeps a crater of blood where it lands.
- **Double jump** — your platform mobility, and the only way onto the top tiles.

**Bowl 'em:** a knocked-down body that sails across the arena *bowls* into other enemies on
contact — a bowling-ball of broken fighter. Chain it for cheap kills and a `BOWLED!` shout.

**Wall splat:** launch a fighter at a wall fast enough and the skull sticks there with a
smear. Physics does the rest of your kill-count for you.

---

## The Arena

A brick courtyard with **five floating stone platforms** in a staggered pyramid
(ground → two side ledges → two mid → one high perch). They are **one-way** — you fall
up through them and land on top. They are not decoration:

- The **Lotus Fist** uses them to reset, dodge, stomp from a height, and pick off archers.
- **The enemies use them too.** Melee fighters *hop after you* the moment you go up; the
  ninja will bound between ledges to keep his throwing angle. Turtle on the high perch and
  they will simply come and get you.

---

## Enemies

Every wave scales up in number. Four archetypes, all drawn as ink-black or red stickmen:

| Fighter | Colour | HP | Speed | Weapon & behaviour |
|---|---|---|---|---|
| **Disciple** (white) | bone-white | 3 | fast | Bare-handed. Jabs and lunging **grabs**. The endless rank-and-file. |
| **Sash** (red) | crimson | 4 | medium | Wields a **staff**. Carries it in a diagonal guard and does a wide **SWING** sweep; can also **CHOKE** you (counter it with a flying kick). |
| **Ogre** (fat) | black, bulky | 7 | slow | Swings a heavy **axe** in an overhead **SLAM** that shakes the screen. Tanky — launch it, don't out-punch it. |
| **Ninja** (fast) | black, quick | 2 | very fast | Ranged. **Kites** to keep distance and hurls spinning **shurikens**. Kill it before it circles; deflect its stars with a spin kick. |

Each telegraphs a strike with a flickering **`!`** overhead — attack during the wind-up to
interrupt it.

---

## Weapons

Fighters drop what they carry — walk over a bobbing pickup to arm yourself (`+STAFF` /
`+AXE` / `+STARS`). Your bare-knuckle moves stay; weapons *add reach and a flourish*:

- **Staff** — a long brown bo held in a diagonal guard; bigger spin-kick arc, longer
  sweeping strikes.
- **Axe** — grey blade; the spin kick cleaves; big, satisfying, gibs for days.
- **Shurikens** — the thrown kind. `B` becomes a ranged star with a proper cock-and-whip
  throwing pose. Great for the fat Ogre you can't reach, terrible when a Ninja is in your
  face.

You carry one weapon at a time; grab another to swap.

---

## How it's built

- **One file**, `index.html` (~1200 lines, zero dependencies, no build step, no network).
- Canvas 2D on a 480×270 backbuffer, blitted 2× with `image-rendering: pixelated`.
- Hand-rolled engine: a fixed-ish step, gravity, one-way platform sweeps,
  and a tiny **Verlet ragdoll** solver for the corpses (skulls, hips, feet, hands linked by
  distance constraints → floppy, bouncy, wall-sticking dead).
- **Two-segment limbs**: each pose is `[upperAngle, jointBend]`, mirrored by facing, so
  every strike has an elbow and a knee. Attack poses *snap* fast and recover slower —
  the whole "kung fu" feel is that asymmetric timing, not the pixels.
- Everything juicy: hit-stop, slow-mo on death, screen shake, blood **decals** stamped into
  a persistent layer, gib props, comic `POW!/CRUNCH!` pops, and a procedural **WebAudio**
  kit (square-wave hits + formant *yelps* pitched per enemy type — Ogres growl, Ninjas
  squeak).
- Kill feed on the right keeps score-adjacent taunts (`L + KUNGFU`, `ONE IN A ROW`...).

No images, no fonts, no audio files ship with the game — it's all drawn and synthesised
at runtime. That's why the whole game is a single file you can email yourself.

---

## The End

There is no victory screen, because the Legend says the Red Sash always sends the next
hundred. There is only **BEST** (your best kill count, kept across runs in the session) and
a death card that tells you exactly how far you got before they finally took your limbs.

Go be the Lotus Fist. *One more wave.*
