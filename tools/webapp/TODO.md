# LXR Web App — TODO

## Enum / dropdown work (next session priority)

Several params are currently rendered as 0–127 sliders but need dropdowns with
named options. The valid values must be read from firmware source before
implementing.

### Params needing enums

| Param | Entries in params.js | Where to look in firmware |
|---|---|---
| **LFO Wave** | 155–160 | waveform type enum / array |
| **LFO Target** | 167–172 | `modTargets` array — **voice-dependent** |
| **Velo Dest** | 149–154 | same `modTargets` array |
| **Oscillator Wave** (drum voices 1–3) | 1–3 | waveform type enum |
| **Wave / Mod Wave** (snare, cym, hh) | 4, 6, 7, 20–26 | same |
| **Filter Type** | 191–196 | filter mode enum |
| **Audio Out** | 215–220 | output routing enum |

Note: LFO Target and Velo Dest share the `modTargets` array but the **valid
range differs by voice type** (drum vs snare vs cymbal vs hihat). May need
per-voice option lists.

### Implementation plan

1. Read relevant firmware files to extract enum values and labels
2. Add `type: 'enum', options: [{ value, label }, ...]` to affected entries
   in `params.js`
3. Update `buildVoiceSection` in `app.js` to call a new `buildSelect()`
   instead of `buildSlider()` when `p.type === 'enum'`
4. Style `<select>` elements to match the dark theme (already have `.track-sel`
   as a starting point)

### Known ranges already fixed

These were confirmed and applied this session:

| Param | Entries | max |
|---|---|---|
| Vol Mod On/Off | 137–142 | 1 |
| LFO Voice | 161–166 | 5 |
| LFO Retrigger | 173–178 | 1 |4
| LFO Sync | 179–184 | 1 |

---

## Other outstanding items

- **Codec / EQ / Limiter** — `FRONT_CODEC_CONTROL` (0xb3) has no `FPS_*`
  command yet. Requires firmware change before UI can be added.
  Controls: EQ on/off, bass/treble freq & gain, limiter enable/attack/release/max/min.

- **Step sequencer** — deliberately deferred from v1. Will need its own
  section once the above is settled.

- **State restore on connect** — sequencer state (mutes, lengths, MIDI ch/note,
  BPM) is not returned by `FPS_STATE_DUMP`. Need to send the relevant
  `FPS_SEQ_CC` request sub-commands after connecting to populate those controls.
  Sound params (sliders) are already covered by the dump.


LFO Target and Velo Dest: midi.setParam clamps values to 0–127, but modTarget indices go up to 210 investigate

● Now I have the full picture. There are two bugs:

  1. USB receive: midiParser_parseMidiMessage has a comment "we don't interpret sysex data right now" — USB SysEx never reaches fps_dispatchSysEx.
  2. USB send: fps_sendSysEx only calls uart_sendMidiByte (DIN MIDI USART2) — responses never go to USB.

  There's also the DIN FIFO overflow (dump is 1524 bytes, FIFO is 256). The fix for all three at once is to make fps_sendStateDump set a flag and drain one message
  per main-loop tick via a new fps_tick(), which naturally limits both FIFO and USB buffer pressure. Let me read main.c to find the right insertion point, then
  write all the changes.

  

  a structured picture of what's reachable but not yet exposed.

  ---
  What's already handled but unexposed in the web app
  
  All of the following are handled by frontParser_dispatchMsg (the same path FPS_SEQ_CC uses), so no new FPS opcodes are needed for the set side — just new sub-commands piggybacking on
  the existing passthrough. The gap is purely UI + dump.

  Per-track params (need voice/track selection context)

  ┌──────────────────┬────────────────────────────────────────────────────────────────────────────┬──────────────────────────────────────────────────────┐
  │     Feature      │                               Sub-command(s)                               │                     What it does                     │
  ├──────────────────┼────────────────────────────────────────────────────────────────────────────┼──────────────────────────────────────────────────────┤
  │ Euclidean rhythm │ LENGTH (0x17), STEPS (0x18), ROTATION (0x35), SUBSTEP_ROTATION (0x46)      │ Generate Euclidean beat patterns; 4 values per track │
  ├──────────────────┼────────────────────────────────────────────────────────────────────────────┼──────────────────────────────────────────────────────┤
  │ Track scale      │ TRACK_SCALE (0x3c)                                                         │ Quantize the track's notes to a musical scale        │
  ├──────────────────┼────────────────────────────────────────────────────────────────────────────┼──────────────────────────────────────────────────────┤
  │ Track rotation   │ TRACK_ROTATION (0x34)                                                      │ Shift the track's start point 0-15 steps             │
  ├──────────────────┼────────────────────────────────────────────────────────────────────────────┼──────────────────────────────────────────────────────┤
  │ Transpose amount │ TRANSPOSE (0x43)                                                           │ Per-track transpose in semitones                     │
  ├──────────────────┼────────────────────────────────────────────────────────────────────────────┼──────────────────────────────────────────────────────┤
  │ Transpose on/off │ TRANSPOSE_ON_OFF (0x44)                                                    │ Enable/disable transpose                             │
  ├──────────────────┼────────────────────────────────────────────────────────────────────────────┼──────────────────────────────────────────────────────┤
  │ Roll params      │ ROLL_RATE (0x11), ROLL_NOTE (0x40), ROLL_VELOCITY (0x41), ROLL_MODE (0x42) │ Flam/roll behavior per voice                         │
  ├──────────────────┼────────────────────────────────────────────────────────────────────────────┼──────────────────────────────────────────────────────┤
  │ Roll on/off      │ ROLL_ON_OFF (0x10)                                                         │ Enable roll for a voice                              │
  └──────────────────┴────────────────────────────────────────────────────────────────────────────┴──────────────────────────────────────────────────────┘

  Global/pattern-level params

  ┌────────────────┬──────────────────────────┬────────────────────────────────────────────────┐
  │    Feature     │      Sub-command(s)      │                  What it does                  │
  ├────────────────┼──────────────────────────┼────────────────────────────────────────────────┤
  │ SOM X/Y        │ POSX (0x29), POSY (0x2a) │ Self-organizing map position (generative mode) │
  ├────────────────┼──────────────────────────┼────────────────────────────────────────────────┤
  │ SOM Flux       │ FLUX (0x2b)              │ SOM variation amount                           │
  ├────────────────┼──────────────────────────┼────────────────────────────────────────────────┤
  │ SOM Freq       │ SOM_FREQ (0x2c)          │ SOM frequency per track                        │
  ├────────────────┼──────────────────────────┼────────────────────────────────────────────────┤
  │ Set loop       │ SET_LOOP (0x45)          │ Set loop point                                 │
  ├────────────────┼──────────────────────────┼────────────────────────────────────────────────┤
  │ Record mode    │ REC_ON_OFF (0x1B)        │ Toggle sequencer recording                     │
  ├────────────────┼──────────────────────────┼────────────────────────────────────────────────┤
  │ Pattern change │ CHANGE_PAT (0x0b)        │ Schedule pattern switch                        │
  └────────────────┴──────────────────────────┴────────────────────────────────────────────────┘


 ---
  SOM (Self-Organizing Map)
  
  It's a pre-trained 3×3 grid of 9 "nodes", each node containing 128 probability values per track (7 tracks × 128 steps worth of data). On every 8th sub-step, som_tick fires and:

  1. Uses X/Y (-1 to +1 each, mapped from 0-127) to pick which 4 nodes form a quad, then bilinearly interpolates between them to get a probability value per track
  2. Adds Flux — random noise scaled 0–1, added to each value (makes position imprecise/organic)
  3. For each track: if that interpolated value > Freq threshold (0-127, per track), trigger the voice with a volume derived from the value

  So X/Y navigates a space of 9 pre-baked rhythmic patterns and you land somewhere between them. Flux blurs your position stochastically. Freq per track sets the "sensitivity" — how
  likely that track fires at the current position. It's an autonomous generative layer on top of the normal sequencer.

  ---
  Roll / Flam
  
  Roll fires a voice repeatedly at the Rate (subdivisions). Mode controls what triggers it:
  - Trig — fires on every roll tick regardless of the step grid (always-on roll)
  - Note — only on active steps, using Roll Note instead of the step's note
  - Velocity — only on active steps, using Roll Velocity instead of the step's velocity
  - Both — only on active steps, overrides both note and velocity
  - All — every tick, overrides both note and velocity

  Skip First skips the first hit of each roll (turns a roll into a true flam — the original step beat is silent, only the repetitions sound).

  ---
  Loop
  
  A step-level loop region. Length 0 = off; non-zero sets a loop length in steps. The sequencer loops back within that window rather than advancing the full pattern. Set while playing
  to create real-time loop points.
  - Trig — fires on every roll tick regardless of the step grid (always-on roll)
  - Note — only on active steps, using Roll Note instead of the step's note
  - Velocity — only on active steps, using Roll Velocity instead of the step's velocity
  - Both — only on active steps, overrides both note and velocity
  - All — every tick, overrides both note and velocity

  Skip First skips the first hit of each roll (turns a roll into a true flam — the original step beat is silent, only the repetitions sound).

  ---
  Loop

  A step-level loop region. Length 0 = off; non-zero sets a loop length in steps. The sequencer loops back within that window rather than advancing the full pattern. Set while playing
  to create real-time loop points.

  ---
  Pattern Beat / Next

  changeBar — after how many bars the pattern changes (1-indexed: value 0 = change every bar, 1 = every 2 bars, etc.). nextPattern — which pattern to jump to when the bar count fires.
  Together they set up chained pattern sequences without manual intervention.


fixing the front panel
  claude --resume c12d5fa8-4bd2-4a82-ab67-50b508668f0b