/*
 * frontPanelSysex.c
 *
 * See frontPanelSysex.h for protocol description.
 */

#include "frontPanelSysex.h"
#include "frontPanelDumpDefinitions.h"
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

uint8_t fps_mode = 0;

/* Dump state: 0=idle, 1-127=CC range, 128-254=CC2 range (velo targets 149-154
 * and LFO targets 167-172 emitted with MSB packing as FPS_VELO_TARGET/FPS_LFO_TARGET),
 * 255-287=global state, 288-315=euclidean,
 * 316-336=track scale/rotation/transpose, 337=transpose on/off,
 * 338-345=roll+loop+pattern, 346-348=SOM X/Y/Flux, 349-355=SOM freq[0-6],
 * 356-360=GLOB settings, 361=SOM mode, 362=done */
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
void fps_sendBulkSysEx(uint8_t cmd, uint8_t *data, uint8_t len)
{
    /* DIN MIDI — raw byte stream */
    uart_sendMidiByte(SYSEX_START);
    uart_sendMidiByte(FPS_MFR_ID);
    uart_sendMidiByte(cmd);
    for (uint8_t i = 0; i < len; i++)
        uart_sendMidiByte(data[i]);
    uart_sendMidiByte(SYSEX_END);

    /* USB MIDI — header packet: CIN 0x04, F0 MFR cmd */
    usb_sendByte(0x04); usb_sendByte(SYSEX_START); usb_sendByte(FPS_MFR_ID); usb_sendByte(cmd);

    /* Payload in 3-byte continuation packets (CIN 0x04) */
    uint8_t i = 0;
    while (i + 3 <= len) {
        usb_sendByte(0x04); usb_sendByte(data[i]); usb_sendByte(data[i+1]); usb_sendByte(data[i+2]);
        i += 3;
    }

    /* Final packet with SYSEX_END */
    uint8_t rem = len - i;
    if (rem == 0) {
        usb_sendByte(0x05); usb_sendByte(SYSEX_END); usb_sendByte(0x00); usb_sendByte(0x00);
    } else if (rem == 1) {
        usb_sendByte(0x06); usb_sendByte(data[i]); usb_sendByte(SYSEX_END); usb_sendByte(0x00);
    } else {
        usb_sendByte(0x07); usb_sendByte(data[i]); usb_sendByte(data[i+1]); usb_sendByte(SYSEX_END);
    }
}

//------------------------------------------------------
void fps_sendVoiceDump(uint8_t voiceNr)
{
    if (voiceNr > 5) return;

    const uint8_t *params;
    uint8_t count;
    switch (voiceNr) {
        case 0: params = fps_voiceParams_drum1;   count = sizeof(fps_voiceParams_drum1);   break;
        case 1: params = fps_voiceParams_drum2;   count = sizeof(fps_voiceParams_drum2);   break;
        case 2: params = fps_voiceParams_drum3;   count = sizeof(fps_voiceParams_drum3);   break;
        case 3: params = fps_voiceParams_snare;   count = sizeof(fps_voiceParams_snare);   break;
        case 4: params = fps_voiceParams_cymbal;  count = sizeof(fps_voiceParams_cymbal);  break;
        default: params = fps_voiceParams_hat;    count = sizeof(fps_voiceParams_hat);     break;
    }
    uint8_t buf[37];
    const uint8_t *fp = (const uint8_t *)seq_normalKitState.frontPanelParams;
    uint8_t n = 0;
    buf[n++] = voiceNr;

    for (uint8_t i = 0; i < count; i++) {
        uint8_t pn = params[i];
        buf[n++] = fp[pn < 128 ? pn - 1 : pn];
    }

    fps_sendBulkSysEx(FPS_VOICE_DUMP, buf, n);
}

//------------------------------------------------------
void fps_sendModMatrixDump(void)
{
    uint8_t buf[24];
    uint8_t n = 0;
    for (uint8_t i = 0; i < 6; i++) {
        uint16_t dest = seq_normalKitState.frontPanelAutomationTargets.velocityDestination[i];
        buf[n++] = dest & 0x7F;
        buf[n++] = (dest >> 7) & 0x01;
    }
    for (uint8_t i = 0; i < 6; i++) {
        uint16_t dest = seq_normalKitState.frontPanelAutomationTargets.lfoDestination[i];
        buf[n++] = dest & 0x7F;
        buf[n++] = (dest >> 7) & 0x01;
    }
    fps_sendBulkSysEx(FPS_MOD_MATRIX_DUMP, buf, n);
}

//------------------------------------------------------
void fps_dispatchSysEx(uint8_t cmd, uint8_t *data, uint8_t len)
{
    uint8_t d1 = (len >= 1) ? data[0] : 0;
    uint8_t d2 = (len >= 2) ? data[1] : 0;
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
            uart_sendFrontpanelByte(FRONT_GLOB_STATE);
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
        case FPS_VOICE_DUMP_REQ:
            fps_sendVoiceDump(d1 & 0x07);
            return;
        case FPS_MOD_MATRIX_DUMP_REQ:
            fps_sendModMatrixDump();
            return;
        case FPS_PARAM_QUERY_A: {
            /* Query paramNrs 1–126 (CC range).  Payload bytes are raw paramNrs.
             * Responds with FPS_PARAM_READ_RESP_A: [paramNr, value, ...] pairs.
             * Out-of-range paramNrs are omitted from the response. */
            if (len == 0) return;
            uint8_t buf[252];
            uint8_t n = 0;
            uint8_t lim = len < 126 ? len : 126;
            const uint8_t *fp = (const uint8_t *)seq_normalKitState.frontPanelParams;
            for (uint8_t i = 0; i < lim; i++) {
                uint8_t pn = data[i];
                if (pn >= 1 && pn <= 126) { buf[n++] = pn; buf[n++] = fp[pn]; }
            }
            fps_sendBulkSysEx(FPS_PARAM_READ_RESP_A, buf, n);
            return;
        }
        case FPS_PARAM_QUERY_B: {
            /* Query paramNrs 128–242 (CC2 range, excluding 16-bit mod targets).
             * Payload bytes are paramNr - 128.
             * Responds with FPS_PARAM_READ_RESP_B: [paramNr-128, value, ...] pairs.
             * Out-of-range and excluded paramNrs are omitted from the response. */
            if (len == 0) return;
            uint8_t buf[252];
            uint8_t n = 0;
            uint8_t lim = len < 126 ? len : 126;
            const uint8_t *fp = (const uint8_t *)seq_normalKitState.frontPanelParams;
            for (uint8_t i = 0; i < lim; i++) {
                uint8_t pn = data[i] + 128;
                if (pn >= 128 && pn <= 242 && !(pn >= 149 && pn <= 154) && !(pn >= 167 && pn <= 172))
                    { buf[n++] = data[i]; buf[n++] = fp[pn]; }
            }
            fps_sendBulkSysEx(FPS_PARAM_READ_RESP_B, buf, n);
            return;
        }
        case FPS_PARAM_WRITE_A: {
            /* Write paramNr+value pairs for CC range (paramNrs 1–126).
             * Payload is interleaved [paramNr, value, ...]; odd-length payloads ignore the trailing byte.
             * out-of-range paramNrs are silently skipped. */
            for (uint8_t i = 0; i + 1 < len; i += 2) {
                uint8_t pn  = data[i];
                uint8_t val = data[i + 1];
                if (pn >= 1 && pn <= 126)
                    frontParser_dispatchMsg(MIDI_CC, pn, val);
            }
            return;
        }
        case FPS_PARAM_WRITE_B: {
            /* Write paramNr+value pairs for CC2 range (paramNrs 128–242, excl. 16-bit mod targets).
             * Payload encodes paramNr as paramNr-128; same interleaved format as FPS_PARAM_WRITE_A.
             * 16-bit mod targets (149-154, 167-172) are silently skipped. */
            for (uint8_t i = 0; i + 1 < len; i += 2) {
                uint8_t pn  = data[i] + 128;
                uint8_t val = data[i + 1];
                if (pn >= 128 && pn <= 242 && !(pn >= 149 && pn <= 154) && !(pn >= 167 && pn <= 172))
                    frontParser_dispatchMsg(FRONT_CC_2, pn - 128, val);
            }
            return;
        }
        case FPS_MOD_MATRIX_DUMP: {
            if (len < 24) return;
            for (uint8_t i = 0; i < 6; i++) {
                uint8_t lo = data[i * 2];
                uint8_t hi = data[i * 2 + 1];
                frontParser_dispatchMsg(FRONT_CC_VELO_TARGET, (uint8_t)((i << 1) | (hi & 0x01)), lo & 0x7F);
            }
            for (uint8_t i = 0; i < 6; i++) {
                uint8_t lo = data[12 + i * 2];
                uint8_t hi = data[12 + i * 2 + 1];
                frontParser_dispatchMsg(FRONT_CC_LFO_TARGET, (uint8_t)((i << 1) | (hi & 0x01)), lo & 0x7F);
            }
            return;
        }
        case FPS_VOICE_DUMP: {
            if (len < 2) return;
            uint8_t v = data[0];
            if (v > 5) return;
            const uint8_t *params;
            uint8_t count;
            switch (v) {
                case 0: params = fps_voiceParams_drum1;   count = sizeof(fps_voiceParams_drum1);   break;
                case 1: params = fps_voiceParams_drum2;   count = sizeof(fps_voiceParams_drum2);   break;
                case 2: params = fps_voiceParams_drum3;   count = sizeof(fps_voiceParams_drum3);   break;
                case 3: params = fps_voiceParams_snare;   count = sizeof(fps_voiceParams_snare);   break;
                case 4: params = fps_voiceParams_cymbal;  count = sizeof(fps_voiceParams_cymbal);  break;
                default: params = fps_voiceParams_hat;    count = sizeof(fps_voiceParams_hat);     break;
            }
            if (len < (uint8_t)(count + 1)) return;
            for (uint8_t i = 0; i < count; i++) {
                uint8_t pn = params[i];
                uint8_t val = data[1 + i];
                if (pn < 128)
                    frontParser_dispatchMsg(MIDI_CC, pn - 1, val); // check if this shoudl really be - 1, it's probably an error
                else
                    frontParser_dispatchMsg(FRONT_CC_2, pn - 128, val);
            }
            return;
        }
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
    uart_sendFrontpanelByte(FRONT_GLOB_STATE);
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
                      seq_normalKitState.frontPanelParams[fps_dumpIdx - 1]);
    } else if (fps_dumpIdx <= 254) {
        if (fps_dumpIdx >= 149 && fps_dumpIdx <= 154) {
            uint8_t n      = (uint8_t)(fps_dumpIdx - 149);
            uint16_t dest  = seq_normalKitState.frontPanelAutomationTargets.velocityDestination[n];
            fps_sendSysEx(FPS_VELO_TARGET, (n << 1) | ((dest >> 7) & 0x01), (uint8_t)(dest & 0x7F));
        } else if (fps_dumpIdx >= 167 && fps_dumpIdx <= 172) {
            uint8_t n      = (uint8_t)(fps_dumpIdx - 167);
            uint16_t dest  = seq_normalKitState.frontPanelAutomationTargets.lfoDestination[n];
            fps_sendSysEx(FPS_LFO_TARGET, (n << 1) | ((dest >> 7) & 0x01), (uint8_t)(dest & 0x7F));
        } else {
            fps_sendSysEx(FPS_CC2, (uint8_t)(fps_dumpIdx - 128),
                          seq_normalKitState.frontPanelParams[fps_dumpIdx]);
        }
    } else if (fps_dumpIdx == 255) {
        uint16_t bpm = seq_getBpm();
        fps_sendSysEx(FPS_SET_BPM, (uint8_t)(bpm & 0x7F), (uint8_t)((bpm >> 7) & 0x7F));
    } else if (fps_dumpIdx == 256) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_MIDI_ROUTING,      midiParser_getRouting());
    } else if (fps_dumpIdx == 257) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_MIDI_TX_FILTER,    (midiParser_txRxFilter >> 4) & 0x0F);
    } else if (fps_dumpIdx == 258) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_MIDI_RX_FILTER,    midiParser_txRxFilter & 0x0F);
    } else if (fps_dumpIdx == 259) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_BAR_RESET_MODE,    seq_resetBarOnPatternChange);
    } else if (fps_dumpIdx == 260) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_PC_TIME_MODE,      switchOnNextStep);
    } else if (fps_dumpIdx == 261) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRIGGER_GATE_MODE, trigger_isGateModeOn());
    } else if (fps_dumpIdx == 262) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRIGGER_IN_PPQ,    fps_prescalerToIndex(trigger_prescalerClockInput));
    } else if (fps_dumpIdx == 263) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRIGGER_OUT1_PPQ,  fps_prescalerToIndex(trigger_dividerClockOut1));
    } else if (fps_dumpIdx == 264) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRIGGER_OUT2_PPQ,  fps_prescalerToIndex(trigger_dividerClockOut2));
    } else if (fps_dumpIdx == 265) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SHUFFLE,           seq_getShuffleRaw());
    } else if (fps_dumpIdx == 266) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SET_QUANT,         seq_getQuantisation());
    } else if (fps_dumpIdx <= 273) {
        /* MIDI channels: indices 267-273 → tracks 0-6 */
        uint8_t t  = (uint8_t)(fps_dumpIdx - 267);
        fps_sendSysEx(FPS_MIDI_CHAN, t, midi_MidiChannels[t]);
    } else if (fps_dumpIdx <= 280) {
        /* MIDI notes: indices 274-280 → tracks 0-6 */
        uint8_t t = (uint8_t)(fps_dumpIdx - 274);
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRACK_NOTE1 + t, midi_NoteOverride[t]);
    } else if (fps_dumpIdx <= 287) {
        /* Track lengths: indices 281-287 → tracks 0-6 */
        uint8_t t = (uint8_t)(fps_dumpIdx - 281);
        fps_sendSysEx(FPS_TRACK_LEN, t, seq_getTrackLength(t));
    } else if (fps_dumpIdx <= 315) {
        /* Euclidean params: indices 288-315 → 7 tracks × 4 params (group by track) */
        uint8_t i         = (uint8_t)(fps_dumpIdx - 288);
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
    } else if (fps_dumpIdx <= 322) {
        /* Track scale: indices 316-322 → tracks 0-6 */
        uint8_t t = (uint8_t)(fps_dumpIdx - 316);
        fps_sendSysEx(FPS_TRACK_PARAM_STATE, (uint8_t)((0 << 3) | t), seq_getTrackScale(t));
    } else if (fps_dumpIdx <= 329) {
        /* Track rotation: indices 323-329 → tracks 0-6 */
        uint8_t t = (uint8_t)(fps_dumpIdx - 323);
        fps_sendSysEx(FPS_TRACK_PARAM_STATE, (uint8_t)((1 << 3) | t), seq_getTrackRotation(t));
    } else if (fps_dumpIdx <= 336) {
        /* Transpose amount: indices 330-336 → tracks 0-6 */
        uint8_t t = (uint8_t)(fps_dumpIdx - 330);
        fps_sendSysEx(FPS_TRACK_PARAM_STATE, (uint8_t)((2 << 3) | t), seq_transpose_voiceAmount[t]);
    } else if (fps_dumpIdx == 337) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRANSPOSE_ON_OFF, seq_transposeOnOff);
    } else if (fps_dumpIdx == 338) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_ROLL_RATE, seq_rollRate);
    } else if (fps_dumpIdx == 339) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_ROLL_NOTE, seq_rollNote);
    } else if (fps_dumpIdx == 340) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_ROLL_VELOCITY, seq_rollVelocity);
    } else if (fps_dumpIdx == 341) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_ROLL_MODE, seq_rollMode);
    } else if (fps_dumpIdx == 342) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_ROLL_MODE,
                      seq_skipFirstRoll ? ROLL_MODE_FIRST_OFF : ROLL_MODE_FIRST_ON);
    } else if (fps_dumpIdx == 343) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SET_LOOP, seq_loopLength);
    } else if (fps_dumpIdx == 344) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SET_PAT_BEAT,
                      seq_patternSet.seq_patternSettings[frontParser_shownPattern].changeBar);
    } else if (fps_dumpIdx == 345) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SET_PAT_NEXT,
                      seq_patternSet.seq_patternSettings[frontParser_shownPattern].nextPattern);
    } else if (fps_dumpIdx == 346) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_POSX,
                      (uint8_t)((somGenerator.x + 1.f) * 63.f));
    } else if (fps_dumpIdx == 347) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_POSY,
                      (uint8_t)((somGenerator.y + 1.f) * 63.f));
    } else if (fps_dumpIdx == 348) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_FLUX,
                      (uint8_t)(somGenerator.flux * 127.f));
    } else if (fps_dumpIdx <= 355) {
        uint8_t t = (uint8_t)(fps_dumpIdx - 349);
        fps_sendSysEx(FPS_SOM_FREQ, t, somGenerator.frequency[t] / 2);
    } else if (fps_dumpIdx <= 360) {
        uint8_t i = (uint8_t)(fps_dumpIdx - 356);
        fps_sendSysEx(FPS_GLOB_CC, (uint8_t)(i + 1), fps_globCache[i]);
    } else if (fps_dumpIdx == 361) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SOM_MODE_ON_OFF, seq_SomModeActive);
    } else {
        /* fps_dumpIdx == 362: all state sent, signal done */
        fps_sendSysEx(FPS_STATE_DUMP, 0, 0);
        fps_dumpIdx = 0;
        return;
    }

    fps_dumpIdx++;
}
