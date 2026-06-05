/*
 * frontPanelSysex.h
 *
 * Bidirectional SysEx protocol for front-panel (web app) remote control of the LXR.
 *
 * Wire format (both directions):  F0  7D  <cmd>  <d1>  <d2>  F7
 *   F0     = MIDI SysEx start
 *   7D     = non-commercial manufacturer ID
 *   cmd    = FPS_* command type (7-bit, 0x00-0x7F)
 *   d1,d2  = payload bytes (7-bit each, same encoding as front panel UART)
 *   F7     = MIDI SysEx end
 *
 * Inbound (web -> device): web app sends the above; firmware dispatches to the
 * same handler functions that frontPanelParser.c uses.
 *
 * Outbound (device -> web): when fps_mode is non-zero, every 3-byte
 * front-panel response is also mirrored as a SysEx message on the MIDI output.
 */

#ifndef FRONTPANELSYSEX_H_
#define FRONTPANELSYSEX_H_

#include "stm32f4xx.h"

#define FPS_MFR_ID        0x7D

/* Command types - all values must be 0x00-0x7F */
#define FPS_MODE          0x00  /* d1=0 disable / d1=1 enable front panel sysex    */
#define FPS_CC            0x01  /* sound param 0-127: d1=paramNr(0-based), d2=val  */
#define FPS_CC2           0x02  /* sound param 128+:  d1=offset(0-based), d2=val   */
#define FPS_SEQ_CC        0x03  /* sequencer cmd: d1=FRONT_SEQ_* sub-cmd, d2=data  */
#define FPS_SET_BPM       0x04  /* BPM: d1=low 7 bits, d2=high 7 bits              */
#define FPS_LFO_TARGET    0x05  /* LFO routing: d1=upper, d2=lower (front encoding)*/
#define FPS_VELO_TARGET   0x06  /* velocity mod routing: d1=upper, d2=lower        */
#define FPS_MACRO_TARGET  0x07  /* macro target: d1=upper, d2=lower                */
#define FPS_SET_P1_DEST   0x0A  /* step param1 dest: d1=hi, d2=lo                  */
#define FPS_SET_P2_DEST   0x0B  /* step param2 dest: d1=hi, d2=lo                  */
#define FPS_SET_P1_VAL    0x0C  /* step param1 val:  d1=stepNr, d2=value           */
#define FPS_SET_P2_VAL    0x0D  /* step param2 val:  d1=stepNr, d2=value           */
#define FPS_ARM_AUTOM     0x0E  /* arm automation:   d1=stepNr, d2=track|onOff     */
#define FPS_STEP_LED      0x0F  /* LED state (outbound): d1=ledType, d2=data       */
#define FPS_TRACK_LEN     0x10  /* track length: d1=trackNr(0-6), d2=length(1-16)       */
#define FPS_MIDI_CHAN     0x11  /* track MIDI ch: d1=trackNr(0-7), d2=ch(0=off,1-16)    */
#define FPS_STEP_ON        0x12  /* set main step on:  d1=(voice<<3)|pat, d2=stepNr           */
#define FPS_STEP_OFF       0x13  /* set main step off: d1=(voice<<3)|pat, d2=stepNr           */
#define FPS_STEP_DUMP_REQ  0x14  /* request step dump: d1=voice(0-6), d2=pat(0-7)             */
#define FPS_STEP_STATE     0x15  /* step state (outbound): d1=(voice<<3)|pat, d2=(stepNr<<1)|on */
#define FPS_STEP_SELECT    0x16  /* select step for param editing + arm param dump: d1=(voice<<3)|pat, d2=stepNr */
#define FPS_STEP_PARAM_SET 0x17  /* set param on selected step: d1=fieldId(0-10), d2=value    */
#define FPS_STEP_PARAM_STATE 0x18 /* step param (outbound): d1=fieldId(0-10), d2=value        */
/* fieldIds: 0=note 1=vol_val 2=vol_active 3=prob_val 4=prob_skip
 *           5=p1nr_lo 6=p1nr_hi 7=p1val 8=p2nr_lo 9=p2nr_hi 10=p2val */
#define FPS_SUBSTEP_ON       0x19  /* set sub-step active:   d1=(voice<<3)|pat, d2=subStepNr(0-127) */
#define FPS_SUBSTEP_OFF      0x1A  /* clear sub-step active: d1=(voice<<3)|pat, d2=subStepNr(0-127) */
#define FPS_SUBSTEP_DUMP_REQ 0x1B  /* req 8 sub-step flags:  d1=(voice<<3)|pat, d2=mainStepNr(0-15)*/
#define FPS_SUBSTEP_STATE    0x1C  /* sub-step flag (outbound): d1=(voice<<3)|pat, d2=(ssInGroup<<1)|active */
#define FPS_EUKLID_SET       0x1D  /* set Euclidean param: d1=(paramType<<3)|trackNr, d2=value      */
#define FPS_EUKLID_STATE     0x1E  /* Euclidean state (outbound): d1=(paramType<<3)|trackNr, d2=value */
/* paramType: 0=length(1-16), 1=steps(1-16), 2=rotation(0-15), 3=substep_rotation(0-15) */
#define FPS_TRACK_PARAM_SET  0x1F  /* set per-track param: d1=(paramType<<3)|trackNr, d2=value      */
#define FPS_TRACK_PARAM_STATE 0x20 /* per-track param (outbound): d1=(paramType<<3)|trackNr, d2=value */
/* paramType: 0=scale(0-7), 1=rotation(0-15), 2=transpose_amount(0-127) */
#define FPS_SOM_FREQ      0x21  /* SOM freq per track: d1=trackNr(0-6), d2=freq(0-127)  */
#define FPS_GLOB_CC       0x22  /* global AVR device settings: d1=FRONT_GLOB_* sub-cmd, d2=value */
#define FPS_ROLL_ON_OFF        0x23  /* roll on/off per voice: d1=trackNr(0-6), d2=onOff(0/1)         */
#define FPS_CLEAR_TRACK        0x24  /* clear track: d1=trackNr(0-6), d2=0 (uses shownPattern)        */
#define FPS_COPY_TRACK         0x25  /* copy track: d1=srcTrack(0-6), d2=dstTrack(0-6) (shownPattern) */
#define FPS_COPY_PATTERN       0x26  /* copy pattern: d1=srcPat(0-7), d2=dstPat(0-7)                  */
#define FPS_COPY_TRACK_PATTERN 0x27  /* copy track to pattern: d1=trackNr(0-6), d2=dstPat(0-7)        */
#define FPS_CLEAR_AUTOM        0x28  /* clear automation: d1=voice(0-6), d2=slot(0=P1,1=P2)           */
#define FPS_VOICE_DUMP         0x29  /* bulk voice dump: payload=[voiceNr(0-5), params...] bidirectional */
#define FPS_VOICE_DUMP_REQ     0x2A  /* request voice dump: d1=voiceNr(0-5), d2=0                        */
#define FPS_MOD_MATRIX_DUMP    0x2B  /* bulk mod matrix dump: payload=[v0lo,v0hi,...,v5hi,l0lo,...,l5hi] bidirectional */
#define FPS_MOD_MATRIX_DUMP_REQ 0x2C /* request mod matrix dump: d1=0, d2=0                              */
#define FPS_PARAM_QUERY_A      0x2D  /* inbound: query paramNrs in the range 1–126 (frontPanelParams CC range).
                                      * payload = [paramNr, ...] raw (all < 128), max 120 entries.
                                      * firmware replies with FPS_PARAM_QUERY_RESP_A, one value per entry
                                      * in the same order.  out-of-range paramNrs return 0. */
#define FPS_PARAM_QUERY_RESP_A 0x2E  /* outbound (deprecated): values-only response for FPS_PARAM_QUERY_A.
                                      * superseded by FPS_PARAM_READ_RESP_A (0x33). */
#define FPS_PARAM_QUERY_B      0x2F  /* inbound: query paramNrs in the range 128–242 (frontPanelParams CC2 range).
                                      * payload = [paramNr - 128, ...] (all < 128), max 120 entries.
                                      * 16-bit mod target paramNrs (149-154, 167-172) are excluded — use
                                      * FPS_MOD_MATRIX_DUMP_REQ for those.  out-of-range entries return 0. */
#define FPS_PARAM_QUERY_RESP_B 0x30  /* outbound (deprecated): values-only response for FPS_PARAM_QUERY_B.
                                      * superseded by FPS_PARAM_READ_RESP_B (0x34). */
#define FPS_PARAM_WRITE_A      0x31  /* inbound: write paramNr+value pairs in the CC range (1–126).
                                      * payload = [paramNr, value, paramNr, value, ...] (all bytes < 128).
                                      * max 63 pairs (126 bytes) per message.  out-of-range or excluded
                                      * paramNrs are silently skipped.  16-bit mod targets (149-154,
                                      * 167-172) are excluded — use FPS_MOD_MATRIX_DUMP for those. */
#define FPS_PARAM_WRITE_B      0x32  /* inbound: write paramNr+value pairs in the CC2 range (128–242).
                                      * payload = [paramNr-128, value, paramNr-128, value, ...] (all < 128).
                                      * same exclusions and skip behaviour as FPS_PARAM_WRITE_A. */
#define FPS_PARAM_READ_RESP_A  0x33  /* outbound: paramNr+value pairs in response to FPS_PARAM_QUERY_A.
                                      * payload = [paramNr, value, paramNr, value, ...] (all bytes < 128).
                                      * one pair per requested paramNr; out-of-range entries omitted. */
#define FPS_PARAM_READ_RESP_B  0x34  /* outbound: paramNr+value pairs in response to FPS_PARAM_QUERY_B.
                                      * payload = [paramNr-128, value, paramNr-128, value, ...] (all < 128).
                                      * same exclusions as FPS_PARAM_QUERY_B; out-of-range entries omitted. */
#define FPS_STATE_DUMP    0x7F  /* inbound: request state dump; outbound: dump done     */

/* FRONT_GLOB_STATE sub-commands (also used as GLOB_CC sub-commands on the AVR) */
#define FRONT_GLOB_STATE            0xca
#define FRONT_GLOB_FETCH         0x01  /* parameter fetch mode on/off */
#define FRONT_GLOB_FOLLOW        0x02  /* follow pattern changes on/off */
#define FRONT_GLOB_SCREENSAVER   0x03  /* screensaver on/off */
#define FRONT_GLOB_SHIFT_MODE    0x04  /* shift button toggle mode on/off */
#define FRONT_GLOB_LOAD_PERF     0x05  /* load perf on bank change on/off */
#define FRONT_GLOB_STATE_REQ     0x06  /* request all 5 glob values from AVR */

/* Cache of GLOB values received from AVR (indexed by sub-command - 1) */
extern uint8_t fps_globCache[5];

extern uint8_t fps_mode;

/* Send one SysEx message on the MIDI output port */
void fps_sendSysEx(uint8_t cmd, uint8_t d1, uint8_t d2);

/* Send a variable-length SysEx message */
void fps_sendBulkSysEx(uint8_t cmd, uint8_t *data, uint8_t len);

/* Send all parameters for one voice as a single FPS_VOICE_DUMP message */
void fps_sendVoiceDump(uint8_t voiceNr);

/* Send all velo and LFO mod targets as a single FPS_MOD_MATRIX_DUMP message */
void fps_sendModMatrixDump(void);

/* Called by MidiParser when a complete front panel SysEx message arrives */
void fps_dispatchSysEx(uint8_t cmd, uint8_t *data, uint8_t len);

/* Trigger a state dump; the actual send is spread across fps_tick() calls */
void fps_sendStateDump(void);

/* Call once per main-loop iteration to drain the pending state dump one message at a time */
void fps_tick(void);

#endif /* FRONTPANELSYSEX_H_ */
