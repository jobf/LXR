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

  