/*
 * frontPanelSysex.c
 *
 * See frontPanelSysex.h for protocol description.
 */

#include "frontPanelSysex.h"
#include "Uart.h"
#include "MidiMessages.h"
#include "MidiParser.h"
#include "frontPanelParser.h"
#include "../Hardware/USB/usb_manager.h"
#include "../Hardware/TriggerOut.h"
#include "../globals.h"
#include "../Sequencer/sequencer.h"
#include "../Sequencer/EuklidGenerator.h"
#include "../Sequencer/SomGenerator.h"
#include "../DSPAudio/DrumVoice.h"
#include "../DSPAudio/Snare.h"
#include "../DSPAudio/CymbalVoice.h"
#include "../DSPAudio/HiHat.h"

uint8_t fps_mode = 0;

/* Dump state: 0=idle, 1-127=CC range, 128-254=CC2 range,
 * 255-260=LFO targets, 261-293=global state, 294-321=euclidean,
 * 322-342=track scale/rotation/transpose, 343=transpose on/off,
 * 344-351=roll+loop+pattern, 352-354=SOM X/Y/Flux, 355-361=SOM freq[0-6],
 * 362-366=GLOB settings, 367=send done */
static uint16_t fps_dumpIdx = 0;

/* GLOB values cached from AVR response (indexed by sub-cmd - 1: 0=fetch..4=load_perf) */
uint8_t fps_globCache[5] = {0};

/* Step dump state: voice/pat to dump, next step to send (0-15), 0xFF=idle */
static uint8_t fps_stepDumpVoice = 0;
static uint8_t fps_stepDumpPat   = 0;
static uint8_t fps_stepDumpStep  = 0xFF;

/* Selected step for param editing and param dump */
static uint8_t fps_activeStepVoice = 0;
static uint8_t fps_activeStepPat   = 0;
static uint8_t fps_activeStep      = 0;
static uint8_t fps_paramDumpIdx    = 0xFF; /* 0-10=dumping field N, 0xFF=idle */

/* Sub-step dump state: voice/pat/mainStep to dump, next sub-step in group (0-7), 0xFF=idle */
static uint8_t fps_subStepDumpVoice    = 0;
static uint8_t fps_subStepDumpPat      = 0;
static uint8_t fps_subStepDumpMainStep = 0;
static uint8_t fps_subStepDumpIdx      = 0xFF; /* 0-7=dumping sub-step N, 0xFF=idle */

static uint8_t fps_prescalerToIndex(uint8_t pre)
{
    switch (pre) {
        case PRE_1_PPQ:  return 0;
        case PRE_4_PPQ:  return 1;
        case PRE_8_PPQ:  return 2;
        case PRE_16_PPQ: return 3;
        case PRE_32_PPQ: return 4;
        default:         return 1;
    }
}

//------------------------------------------------------
void fps_sendSysEx(uint8_t cmd, uint8_t d1, uint8_t d2)
{
    /* DIN MIDI */
    uart_sendMidiByte(SYSEX_START);
    uart_sendMidiByte(FPS_MFR_ID);
    uart_sendMidiByte(cmd);
    uart_sendMidiByte(d1);
    uart_sendMidiByte(d2);
    uart_sendMidiByte(SYSEX_END);

    /* USB MIDI: pack as two 4-byte USB MIDI event packets.
     * Packet 1 — CIN 0x04 (SysEx start): F0 MFR cmd
     * Packet 2 — CIN 0x07 (SysEx end, 3 bytes): d1 d2 F7 */
    usb_sendByte(0x04);
    usb_sendByte(SYSEX_START);
    usb_sendByte(FPS_MFR_ID);
    usb_sendByte(cmd);
    usb_sendByte(0x07);
    usb_sendByte(d1);
    usb_sendByte(d2);
    usb_sendByte(SYSEX_END);
}

//------------------------------------------------------
void fps_dispatchSysEx(uint8_t cmd, uint8_t d1, uint8_t d2)
{
    if (cmd == FPS_MODE)
    {
        fps_mode = d1 ? 1 : 0;
        return;
    }

    if (cmd == FPS_STATE_DUMP)
    {
        if (!seq_voicesLoading)
            fps_sendStateDump();
        return;
    }

    uint8_t status;
    switch (cmd)
    {
        case FPS_CC:           status = MIDI_CC;                   break;
        case FPS_CC2:          status = FRONT_CC_2;                break;
        case FPS_SEQ_CC:       status = FRONT_SEQ_CC;              break;
        case FPS_SET_BPM:      status = FRONT_SET_BPM;             break;
        case FPS_LFO_TARGET:   status = FRONT_CC_LFO_TARGET;       break;
        case FPS_VELO_TARGET:  status = FRONT_CC_VELO_TARGET;      break;
        case FPS_MACRO_TARGET: status = FRONT_CC_MACRO_TARGET;     break;
        case FPS_SET_P1_DEST:  status = FRONT_SET_P1_DEST;         break;
        case FPS_SET_P2_DEST:  status = FRONT_SET_P2_DEST;         break;
        case FPS_SET_P1_VAL:   status = FRONT_SET_P1_VAL;          break;
        case FPS_SET_P2_VAL:   status = FRONT_SET_P2_VAL;          break;
        case FPS_ARM_AUTOM:    status = FRONT_ARM_AUTOMATION_STEP; break;
        case FPS_TRACK_LEN:
            /* set active track then set length — two dispatches, no fall-through */
            frontParser_dispatchMsg(FRONT_SEQ_CC, FRONT_SEQ_SET_ACTIVE_TRACK, d1);
            frontParser_dispatchMsg(FRONT_SEQ_CC, FRONT_SEQ_TRACK_LENGTH, d2);
            return;
        case FPS_MIDI_CHAN:
            /* d1=trackNr(0-7), d2=channel(0=off, 1-16) — re-encode for nibble handler */
            if (d2 == 0)
                frontParser_dispatchMsg(FRONT_SEQ_CC, FRONT_SEQ_MIDI_CHAN_OFF, d1);
            else
                frontParser_dispatchMsg(FRONT_SEQ_CC, FRONT_SEQ_MIDI_CHAN, ((d1 & 0x07) << 4) | ((d2 - 1) & 0x0F));
            return;
        case FPS_STEP_ON:
        case FPS_STEP_OFF:
            seq_setMainStep(d1 & 0x07, (d1 >> 3) & 0x07, d2, cmd == FPS_STEP_ON ? 1 : 0);
            return;
        case FPS_STEP_DUMP_REQ:
            fps_stepDumpVoice = d1 & 0x07;
            fps_stepDumpPat   = d2 & 0x07;
            fps_stepDumpStep  = 0;
            return;
        case FPS_STEP_SELECT:
            fps_activeStepVoice = (d1 >> 3) & 0x07;
            fps_activeStepPat   = d1 & 0x07;
            fps_activeStep      = d2 & 0x7F;
            fps_paramDumpIdx    = 0;
            return;
        case FPS_SUBSTEP_ON:
            seq_patternSet.seq_subStepPattern[d1 & 0x07][(d1 >> 3) & 0x07][d2].volume |= 0x80;
            return;
        case FPS_SUBSTEP_OFF:
            seq_patternSet.seq_subStepPattern[d1 & 0x07][(d1 >> 3) & 0x07][d2].volume &= ~0x80;
            return;
        case FPS_SUBSTEP_DUMP_REQ:
            fps_subStepDumpVoice    = (d1 >> 3) & 0x07;
            fps_subStepDumpPat      = d1 & 0x07;
            fps_subStepDumpMainStep = d2 & 0x0F;
            fps_subStepDumpIdx      = 0;
            return;
        case FPS_EUKLID_SET: {
            uint8_t track = d1 & 0x07;
            uint8_t pat   = frontParser_shownPattern;
            switch ((d1 >> 3) & 0x03) {
                case 0: euklid_setLength(track, pat, d2);          break;
                case 1: euklid_setSteps(track, d2, pat);           break;
                case 2: euklid_setRotation(track, d2, pat);        break;
                case 3: euklid_setSubStepRotation(track, d2, pat); break;
            }
            return;
        }
        case FPS_TRACK_PARAM_SET: {
            uint8_t track = d1 & 0x07;
            switch ((d1 >> 3) & 0x03) {
                case 0: seq_setTrackScale(track, d2);                break;
                case 1: seq_setTrackRotation(track, d2);             break;
                case 2: seq_transpose_voiceAmount[track] = d2;       break;
                case 3: seq_transposeOnOff = d2;                     break;
            }
            return;
        }
        case FPS_SOM_FREQ:
            som_setFreq(d2, d1 & 0x07);
            return;
        case FPS_GLOB_CC:
            uart_sendFrontpanelByte(FRONT_GLOB_CC);
            uart_sendFrontpanelByte(d1);
            uart_sendFrontpanelByte(d2);
            return;
        case FPS_ROLL_ON_OFF:
            seq_rollChange(d1 & 0x07, d2 & 0x01);
            return;
        case FPS_CLEAR_TRACK:
            seq_clearTrack(d1 & 0x07, frontParser_shownPattern);
            return;
        case FPS_COPY_TRACK:
            seq_copyTrack(d1 & 0x07, d2 & 0x07, frontParser_shownPattern);
            return;
        case FPS_COPY_PATTERN:
            seq_copyPattern(d1 & 0x07, d2 & 0x07);
            return;
        case FPS_COPY_TRACK_PATTERN:
            seq_copyTrackPattern(d1 & 0x07, d2 & 0x07, frontParser_shownPattern);
            return;
        case FPS_CLEAR_AUTOM:
            seq_clearAutomation(d1 & 0x07, frontParser_shownPattern, d2 & 0x01);
            return;
        case FPS_STEP_PARAM_SET: {
            Step *s = &seq_patternSet.seq_subStepPattern[fps_activeStepPat][fps_activeStepVoice][fps_activeStep];
            switch (d1) {
                case 0:  s->note     = d2;                                       break;
                case 1:  s->volume   = (s->volume & 0x80) | (d2 & 0x7F);        break;
                case 2:  s->volume   = (d2 ? 0x80 : 0x00) | (s->volume & 0x7F); break;
                case 3:  s->prob     = (s->prob & 0x80) | (d2 & 0x7F);          break;
                case 4:  s->prob     = (d2 ? 0x80 : 0x00) | (s->prob & 0x7F);   break;
                case 5:  s->param1Nr = (s->param1Nr & 0x80) | (d2 & 0x7F);      break;
                case 6:  s->param1Nr = (d2 ? 0x80 : 0x00) | (s->param1Nr & 0x7F); break;
                case 7:  s->param1Val = d2;                                      break;
                case 8:  s->param2Nr = (s->param2Nr & 0x80) | (d2 & 0x7F);      break;
                case 9:  s->param2Nr = (d2 ? 0x80 : 0x00) | (s->param2Nr & 0x7F); break;
                case 10: s->param2Val = d2;                                      break;
            }
            return;
        }
        default:               return;
    }

    frontParser_dispatchMsg(status, d1, d2);
}

//------------------------------------------------------
void fps_sendStateDump(void)
{
    /* Flush any voices whose params are cached but not yet applied, so the
     * shadow copy (midiParser_originalCcValues) reflects the current preset. */
    for (uint8_t v = 0; v < 7; v++) {
        if (seq_newVoiceAvailable & (1 << v)) {
            frontParser_uncacheVoice(v);
            seq_newVoiceAvailable &= ~(1 << v);
        }
    }
    /* Request GLOB state from AVR so it arrives before we reach index 362 */
    uart_sendFrontpanelByte(FRONT_GLOB_CC);
    uart_sendFrontpanelByte(FRONT_GLOB_STATE_REQ);
    uart_sendFrontpanelByte(0);
    fps_dumpIdx = 1;
}

/* SysTick runs at 4000 Hz (0.25 ms/tick).
 * USB: needs ≥1 ms between sends (1 USB frame); DIN: 6-byte SysEx takes 1.92 ms to
 * transmit at 31.25 kbaud, so the UART FIFO drains ~3 bytes per 1 ms tick. At 4 ticks
 * (1 ms) the FIFO grows by ~3 bytes per message and overflows after ~85 messages.
 * 8 ticks (2 ms) gives 6.25 bytes drained per message — safely above the 6-byte load. */
#define FPS_DUMP_TICKS 8

//------------------------------------------------------
void fps_tick(void)
{
    if (fps_dumpIdx == 0 && fps_stepDumpStep > 15 && fps_paramDumpIdx > 10 && fps_subStepDumpIdx > 7) return;

    static uint32_t fps_lastDumpTick = 0;
    if (systick_ticks - fps_lastDumpTick < FPS_DUMP_TICKS) return;
    fps_lastDumpTick = systick_ticks;

    /* Priority: state dump > step dump > param dump > substep dump */
    if (fps_dumpIdx > 0) goto state_dump;
    if (fps_stepDumpStep <= 15) {
        uint8_t on = (seq_patternSet.seq_mainSteps[fps_stepDumpPat][fps_stepDumpVoice] >> fps_stepDumpStep) & 1;
        fps_sendSysEx(FPS_STEP_STATE,
                      (fps_stepDumpVoice << 3) | fps_stepDumpPat,
                      (uint8_t)((fps_stepDumpStep << 1) | on));
        if (++fps_stepDumpStep > 15)
            fps_stepDumpStep = 0xFF;
        return;
    }
    if (fps_paramDumpIdx <= 10) {
        /* param dump */
        const Step *s = &seq_patternSet.seq_subStepPattern[fps_activeStepPat][fps_activeStepVoice][fps_activeStep];
        uint8_t val;
        switch (fps_paramDumpIdx) {
            case 0:  val = s->note;                    break;
            case 1:  val = s->volume & 0x7F;           break;
            case 2:  val = (s->volume >> 7) & 0x01;    break;
            case 3:  val = s->prob & 0x7F;             break;
            case 4:  val = (s->prob >> 7) & 0x01;      break;
            case 5:  val = s->param1Nr & 0x7F;         break;
            case 6:  val = (s->param1Nr >> 7) & 0x01;  break;
            case 7:  val = s->param1Val;               break;
            case 8:  val = s->param2Nr & 0x7F;         break;
            case 9:  val = (s->param2Nr >> 7) & 0x01;  break;
            default: val = s->param2Val;               break;
        }
        fps_sendSysEx(FPS_STEP_PARAM_STATE, fps_paramDumpIdx, val);
        if (++fps_paramDumpIdx > 10)
            fps_paramDumpIdx = 0xFF;
        return;
    }
    {
        /* sub-step dump */
        uint8_t ssNr = fps_subStepDumpMainStep * 8 + fps_subStepDumpIdx;
        const Step *ss = &seq_patternSet.seq_subStepPattern[fps_subStepDumpPat][fps_subStepDumpVoice][ssNr];
        uint8_t active = (ss->volume >> 7) & 0x01;
        fps_sendSysEx(FPS_SUBSTEP_STATE,
                      (fps_subStepDumpVoice << 3) | fps_subStepDumpPat,
                      (uint8_t)((fps_subStepDumpIdx << 1) | active));
        if (++fps_subStepDumpIdx > 7)
            fps_subStepDumpIdx = 0xFF;
        return;
    }

state_dump:
    if (fps_dumpIdx <= 127) {
        fps_sendSysEx(FPS_CC,
                      (uint8_t)(fps_dumpIdx - 1),
                      midiParser_originalCcValues[fps_dumpIdx]);
    } else if (fps_dumpIdx <= 254) {
        fps_sendSysEx(FPS_CC2,
                      (uint8_t)(fps_dumpIdx - 128),
                      midiParser_originalCcValues[fps_dumpIdx]);
    } else if (fps_dumpIdx <= 260) {
        /* LFO target phase: emit one FPS_LFO_TARGET per LFO (indices 255-260 → lfoNr 0-5) */
        uint8_t lfoNr = (uint8_t)(fps_dumpIdx - 255);
        uint16_t dest;
        switch (lfoNr) {
            case 0: dest = voiceArray[0].lfo.modTarget.destination; break;
            case 1: dest = voiceArray[1].lfo.modTarget.destination; break;
            case 2: dest = voiceArray[2].lfo.modTarget.destination; break;
            case 3: dest = snareVoice.lfo.modTarget.destination;    break;
            case 4: dest = cymbalVoice.lfo.modTarget.destination;   break;
            default: dest = hatVoice.lfo.modTarget.destination;     break;
        }
        fps_sendSysEx(FPS_LFO_TARGET,
                      (uint8_t)((lfoNr << 1) | ((dest >> 7) & 0x01)),
                      (uint8_t)(dest & 0x7F));
    } else if (fps_dumpIdx == 261) {
        uint16_t bpm = seq_getBpm();
        fps_sendSysEx(FPS_SET_BPM, (uint8_t)(bpm & 0x7F), (uint8_t)((bpm >> 7) & 0x7F));
    } else if (fps_dumpIdx == 262) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_MIDI_ROUTING,      midiParser_getRouting());
    } else if (fps_dumpIdx == 263) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_MIDI_TX_FILTER,    (midiParser_txRxFilter >> 4) & 0x0F);
    } else if (fps_dumpIdx == 264) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_MIDI_RX_FILTER,    midiParser_txRxFilter & 0x0F);
    } else if (fps_dumpIdx == 265) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_BAR_RESET_MODE,    seq_resetBarOnPatternChange);
    } else if (fps_dumpIdx == 266) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_PC_TIME_MODE,      switchOnNextStep);
    } else if (fps_dumpIdx == 267) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRIGGER_GATE_MODE, trigger_isGateModeOn());
    } else if (fps_dumpIdx == 268) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRIGGER_IN_PPQ,    fps_prescalerToIndex(trigger_prescalerClockInput));
    } else if (fps_dumpIdx == 269) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRIGGER_OUT1_PPQ,  fps_prescalerToIndex(trigger_dividerClockOut1));
    } else if (fps_dumpIdx == 270) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRIGGER_OUT2_PPQ,  fps_prescalerToIndex(trigger_dividerClockOut2));
    } else if (fps_dumpIdx == 271) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SHUFFLE,           seq_getShuffleRaw());
    } else if (fps_dumpIdx == 272) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SET_QUANT,         seq_getQuantisation());
    } else if (fps_dumpIdx <= 279) {
        /* MIDI channels: indices 273-279 → tracks 0-6 */
        uint8_t t  = (uint8_t)(fps_dumpIdx - 273);
        fps_sendSysEx(FPS_MIDI_CHAN, t, midi_MidiChannels[t]);
    } else if (fps_dumpIdx <= 286) {
        /* MIDI notes: indices 280-286 → tracks 0-6 */
        uint8_t t = (uint8_t)(fps_dumpIdx - 280);
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRACK_NOTE1 + t, midi_NoteOverride[t]);
    } else if (fps_dumpIdx <= 293) {
        /* Track lengths: indices 287-293 → tracks 0-6 */
        uint8_t t = (uint8_t)(fps_dumpIdx - 287);
        fps_sendSysEx(FPS_TRACK_LEN, t, seq_getTrackLength(t));
    } else if (fps_dumpIdx <= 321) {
        /* Euclidean params: indices 294-321 → 7 tracks × 4 params (group by track) */
        uint8_t i         = (uint8_t)(fps_dumpIdx - 294);
        uint8_t trackNr   = i >> 2;   /* 0-6 */
        uint8_t paramType = i & 0x03; /* 0=length 1=steps 2=rotation 3=substep_rotation */
        uint8_t val;
        switch (paramType) {
            case 0:  val = euklid_getLength(trackNr);           break;
            case 1:  val = euklid_getSteps(trackNr);            break;
            case 2:  val = euklid_getRotation(trackNr);         break;
            default: val = euklid_getSubStepRotation(trackNr);  break;
        }
        fps_sendSysEx(FPS_EUKLID_STATE, (uint8_t)((paramType << 3) | trackNr), val);
    } else if (fps_dumpIdx <= 328) {
        /* Track scale: indices 322-328 → tracks 0-6 */
        uint8_t t = (uint8_t)(fps_dumpIdx - 322);
        fps_sendSysEx(FPS_TRACK_PARAM_STATE, (uint8_t)((0 << 3) | t), seq_getTrackScale(t));
    } else if (fps_dumpIdx <= 335) {
        /* Track rotation: indices 329-335 → tracks 0-6 */
        uint8_t t = (uint8_t)(fps_dumpIdx - 329);
        fps_sendSysEx(FPS_TRACK_PARAM_STATE, (uint8_t)((1 << 3) | t), seq_getTrackRotation(t));
    } else if (fps_dumpIdx <= 342) {
        /* Transpose amount: indices 336-342 → tracks 0-6 */
        uint8_t t = (uint8_t)(fps_dumpIdx - 336);
        fps_sendSysEx(FPS_TRACK_PARAM_STATE, (uint8_t)((2 << 3) | t), seq_transpose_voiceAmount[t]);
    } else if (fps_dumpIdx == 343) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRANSPOSE_ON_OFF, seq_transposeOnOff);
    } else if (fps_dumpIdx == 344) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_ROLL_RATE, seq_rollRate);
    } else if (fps_dumpIdx == 345) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_ROLL_NOTE, seq_rollNote);
    } else if (fps_dumpIdx == 346) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_ROLL_VELOCITY, seq_rollVelocity);
    } else if (fps_dumpIdx == 347) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_ROLL_MODE, seq_rollMode);
    } else if (fps_dumpIdx == 348) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_ROLL_MODE,
                      seq_skipFirstRoll ? ROLL_MODE_FIRST_OFF : ROLL_MODE_FIRST_ON);
    } else if (fps_dumpIdx == 349) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SET_LOOP, seq_loopLength);
    } else if (fps_dumpIdx == 350) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SET_PAT_BEAT,
                      seq_patternSet.seq_patternSettings[frontParser_shownPattern].changeBar);
    } else if (fps_dumpIdx == 351) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SET_PAT_NEXT,
                      seq_patternSet.seq_patternSettings[frontParser_shownPattern].nextPattern);
    } else if (fps_dumpIdx == 352) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_POSX,
                      (uint8_t)((somGenerator.x + 1.f) * 63.f));
    } else if (fps_dumpIdx == 353) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_POSY,
                      (uint8_t)((somGenerator.y + 1.f) * 63.f));
    } else if (fps_dumpIdx == 354) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_FLUX,
                      (uint8_t)(somGenerator.flux * 127.f));
    } else if (fps_dumpIdx <= 361) {
        uint8_t t = (uint8_t)(fps_dumpIdx - 355);
        fps_sendSysEx(FPS_SOM_FREQ, t, somGenerator.frequency[t] / 2);
    } else if (fps_dumpIdx <= 366) {
        uint8_t i = (uint8_t)(fps_dumpIdx - 362);
        fps_sendSysEx(FPS_GLOB_CC, (uint8_t)(i + 1), fps_globCache[i]);
    } else if (fps_dumpIdx == 367) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SOM_MODE_ON_OFF, seq_SomModeActive);
    } else {
        /* fps_dumpIdx == 368: all state sent, signal done */
        fps_sendSysEx(FPS_STATE_DUMP, 0, 0);
        fps_dumpIdx = 0;
        return;
    }

    fps_dumpIdx++;
}
