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
#define FPS_STEP_CC       0x08  /* toggle substep: d1=(voice<<4)|pat, d2=stepNr    */
#define FPS_MAIN_STEP_CC  0x09  /* main step: d1=(voice<<4)|pat, d2=flags|stepNr   */
#define FPS_SET_P1_DEST   0x0A  /* step param1 dest: d1=hi, d2=lo                  */
#define FPS_SET_P2_DEST   0x0B  /* step param2 dest: d1=hi, d2=lo                  */
#define FPS_SET_P1_VAL    0x0C  /* step param1 val:  d1=stepNr, d2=value           */
#define FPS_SET_P2_VAL    0x0D  /* step param2 val:  d1=stepNr, d2=value           */
#define FPS_ARM_AUTOM     0x0E  /* arm automation:   d1=stepNr, d2=track|onOff     */
#define FPS_STEP_LED      0x0F  /* LED state (outbound): d1=ledType, d2=data       */
#define FPS_STATE_DUMP    0x7F  /* inbound: request state dump; outbound: dump done */

extern uint8_t fps_mode;

/* Send one SysEx message on the MIDI output port */
void fps_sendSysEx(uint8_t cmd, uint8_t d1, uint8_t d2);

/* Called by frontPanel_send3() - mirrors a front-panel response to MIDI SysEx
 * when fps_mode is non-zero. frontStatus is the raw front-panel status byte
 * (may be > 0x7F); it is mapped to the appropriate FPS_* cmd_type internally. */
void fps_mirror(uint8_t frontStatus, uint8_t d1, uint8_t d2);

/* Called by MidiParser when a complete front panel SysEx message arrives */
void fps_dispatchSysEx(uint8_t cmd, uint8_t d1, uint8_t d2);

/* Trigger a state dump; the actual send is spread across fps_tick() calls */
void fps_sendStateDump(void);

/* Call once per main-loop iteration to drain the pending state dump one message at a time */
void fps_tick(void);

#endif /* FRONTPANELSYSEX_H_ */
