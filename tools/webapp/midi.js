// FPS SysEx constants
const FPS_MFR_ID    = 0x7D;
const FPS_MODE      = 0x00;
const FPS_CC        = 0x01;
const FPS_CC2       = 0x02;
const FPS_SEQ_CC    = 0x03;
const FPS_SET_BPM   = 0x04;
const FPS_LFO_TARGET = 0x05;
const FPS_STATE_DUMP = 0x7F;

const SYSEX_START = 0xF0;
const SYSEX_END   = 0xF7;

class FPSMidi {
    constructor() {
        this.access = null;
        this.input = null;
        this.output = null;
        this.onParam = null;       // (paramNr, value) called on incoming FPS_CC/CC2
        this.onLfoTarget = null;   // (lfoNr, dest) called on incoming FPS_LFO_TARGET (lfoNr 0-based)
        this.onDumpDone = null;    // () called when FPS_STATE_DUMP done arrives
        this.onConnectionChange = null;
    }

    async init() {
        try {
            this.access = await navigator.requestMIDIAccess({ sysex: true });
            this.access.onstatechange = () => this.onConnectionChange?.();
            return true;
        } catch (e) {
            console.error('MIDI access denied:', e);
            return false;
        }
    }

    inputs() {
        return [...this.access.inputs.values()];
    }

    outputs() {
        return [...this.access.outputs.values()];
    }

    connect(inputId, outputId) {
        if (this.input) this.input.onmidimessage = null;

        this.input  = this.access.inputs.get(inputId)  ?? null;
        this.output = this.access.outputs.get(outputId) ?? null;

        if (this.input) {
            this.input.onmidimessage = (e) => this._onMessage(e.data);
        }

        return !!(this.input && this.output);
    }

    disconnect() {
        if (this.input) this.input.onmidimessage = null;
        this.input = null;
        this.output = null;
    }

    enableHeadless() {
        this._send(FPS_MODE, 0x01, 0x00);
    }

    disableHeadless() {
        this._send(FPS_MODE, 0x00, 0x00);
    }

    requestDump() {
        this._send(FPS_STATE_DUMP, 0x00, 0x00);
    }

    // Send a param change. paramNr is 1-based (matches ParamEnums).
    setParam(paramNr, value) {
        if (paramNr < 1 || paramNr > 254) return;
        value = Math.max(0, Math.min(127, value));
        if (paramNr <= 127) {
            this._send(FPS_CC, paramNr - 1, value);
        } else {
            this._send(FPS_CC2, paramNr - 128, value);
        }
    }

    // lfoNr is 0-based (0=LFO1..5=LFO6), dest is the global modTarget destination index.
    setLfoTarget(lfoNr, dest) {
        this._send(FPS_LFO_TARGET,
                   ((lfoNr & 0x3F) << 1) | ((dest >> 7) & 0x01),
                   dest & 0x7F);
    }

    setBpm(bpm) {
        bpm = Math.max(0, Math.min(16383, bpm));
        this._send(FPS_SET_BPM, bpm & 0x7F, (bpm >> 7) & 0x7F);
    }

    runStop(run) {
        this._send(FPS_SEQ_CC, 0x01, run ? 1 : 0);
    }

    seqCC(subCmd, data) {
        this._send(FPS_SEQ_CC, subCmd & 0x7F, data & 0x7F);
    }

    muteTrack(trackNr, muted) {
        this._send(FPS_SEQ_CC, muted ? 0x09 : 0x0a, trackNr & 0x7F);
    }

    // Sets active track then sends length — only way to target a specific track.
    setTrackLength(trackNr, length) {
        this._send(FPS_SEQ_CC, 0x15, trackNr & 0x7F);
        this._send(FPS_SEQ_CC, 0x26, length & 0x7F);
    }

    // d2 encoding: (trackNr << 4) | (channel 0-15)
    setMidiChan(trackNr, channel) {
        this._send(FPS_SEQ_CC, 0x2d, ((trackNr & 0x07) << 4) | (channel & 0x0F));
    }

    // Global MIDI channel uses trackNr=7 in the same encoding (0=off, 1-16=channel)
    setGlobalMidiChan(channel) {
        if (channel === 0) this.setMidiChanOff(7);
        else this._send(FPS_SEQ_CC, 0x2d, (0x07 << 4) | ((channel - 1) & 0x0F));
    }

    setMidiChanOff(trackNr) {
        this._send(FPS_SEQ_CC, 0x59, trackNr & 0x7F);
    }

    // Sub-commands 0x52–0x58 address tracks 0–6 directly.
    setTrackNote(trackNr, note) {
        this._send(FPS_SEQ_CC, 0x52 + (trackNr & 0x07), note & 0x7F);
    }

    _send(cmd, d1, d2) {
        if (!this.output) return;
        const msg = [SYSEX_START, FPS_MFR_ID, cmd, d1, d2, SYSEX_END];
        // console.log('MIDI out:', msg.map(b => b.toString(16).padStart(2,'0')).join(' '));
        this.output.send(msg);
    }

    _onMessage(data) {
        console.log('MIDI in:', Array.from(data).map(b => b.toString(16).padStart(2,'0')).join(' '));
        if (data.length !== 6) return;
        if (data[0] !== SYSEX_START) return;
        if (data[1] !== FPS_MFR_ID) return;
        if (data[5] !== SYSEX_END) return;

        const cmd = data[2], d1 = data[3], d2 = data[4];

        if (cmd === FPS_CC) {
            this.onParam?.(d1 + 0, d2);
        } else if (cmd === FPS_CC2) {
            this.onParam?.(d1 + 128, d2);
        } else if (cmd === FPS_LFO_TARGET) {
            const lfoNr = (d1 & 0xFE) >> 1;
            const dest  = ((d1 & 0x01) << 7) | d2;
            this.onLfoTarget?.(lfoNr, dest);
        } else if (cmd === FPS_STATE_DUMP && d1 === 0 && d2 === 0) {
            this.onDumpDone?.();
        }
    }
}
