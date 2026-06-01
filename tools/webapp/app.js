const midi = new FPSMidi();
const state = new Uint8Array(255); // index 0 unused, 1-254

// slider elements keyed by param number
const sliders = {};

// pending slider sends (throttle to ~20ms per param)
const pending = {};

function sendThrottled(paramNr, value) {
    state[paramNr] = value;
    if (pending[paramNr]) return;
    pending[paramNr] = true;
    requestAnimationFrame(() => {
        midi.setParam(paramNr, state[paramNr]);
        delete pending[paramNr];
    });
}

// --- MIDI callbacks ---

midi.onParam = (paramNr, value) => {
    state[paramNr] = value;
    const el = sliders[paramNr];
    if (el) {
        el.input.value = value;
        el.display.textContent = value;
    }
};

midi.onDumpDone = () => {
    setStatus('Dump complete');
};

midi.onConnectionChange = () => populatePorts();

// --- DOM helpers ---

function setStatus(msg) {
    document.getElementById('status').textContent = msg;
}

function populatePorts() {
    const inSel  = document.getElementById('sel-input');
    const outSel = document.getElementById('sel-output');
    const inVal  = inSel.value;
    const outVal = outSel.value;

    inSel.innerHTML  = '<option value="">-- input --</option>';
    outSel.innerHTML = '<option value="">-- output --</option>';

    for (const p of midi.inputs()) {
        const o = new Option(p.name, p.id);
        if (p.id === inVal) o.selected = true;
        inSel.appendChild(o);
    }
    for (const p of midi.outputs()) {
        const o = new Option(p.name, p.id);
        if (p.id === outVal) o.selected = true;
        outSel.appendChild(o);
    }
}

// --- UI building ---

function buildSlider(paramNr, label, min = 0, max = 127) {
    const wrap = document.createElement('div');
    wrap.className = 'param';

    const lbl = document.createElement('span');
    lbl.className = 'param-label';
    lbl.textContent = label;

    const row = document.createElement('div');
    row.className = 'param-row';

    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = min;
    inp.max = max;
    inp.value = min;

    const disp = document.createElement('span');
    disp.className = 'param-value';
    disp.textContent = '0';

    inp.addEventListener('input', () => {
        disp.textContent = inp.value;
        sendThrottled(paramNr, parseInt(inp.value, 10));
    });

    row.appendChild(inp);
    row.appendChild(disp);
    wrap.appendChild(lbl);
    wrap.appendChild(row);

    sliders[paramNr] = { input: inp, display: disp };
    return wrap;
}

function buildVoiceSection(voice) {
    const voiceName = voice.id === 0 ? 'Global' : voice.name;

    // Collect params for this voice, grouped
    const groups = {};
    for (const [nStr, p] of Object.entries(PARAMS)) {
        if (p.voice !== voice.id) continue;
        const n = parseInt(nStr, 10);
        if (!groups[p.group]) groups[p.group] = [];
        groups[p.group].push({ n, label: p.label });
    }
    if (Object.keys(groups).length === 0) return null;

    const details = document.createElement('details');
    details.open = voice.id === 1; // first voice open by default

    const summary = document.createElement('summary');
    summary.textContent = voiceName;
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = 'voice-body';

    for (const [groupName, params] of Object.entries(groups)) {
        const groupEl = document.createElement('div');
        groupEl.className = 'group';

        const heading = document.createElement('h3');
        heading.textContent = groupName;
        groupEl.appendChild(heading);

        const grid = document.createElement('div');
        grid.className = 'param-grid';

        for (const { n, label } of params) {
            const p = PARAMS[n];
            grid.appendChild(buildSlider(n, label, p.min ?? 0, p.max ?? 127));
        }

        groupEl.appendChild(grid);
        body.appendChild(groupEl);
    }

    details.appendChild(body);
    return details;
}

// --- Global / sequencer section ---

const SEQ_TRACKS = ['Drum 1', 'Drum 2', 'Drum 3', 'Snare', 'Cymbal', 'Hihat', 'Track 7'];
const muteState = new Array(7).fill(false);

function buildSeqSlider(label, subCmd, min = 0, max = 127) {
    const wrap = document.createElement('div');
    wrap.className = 'param';

    const lbl = document.createElement('span');
    lbl.className = 'param-label';
    lbl.textContent = label;

    const row = document.createElement('div');
    row.className = 'param-row';

    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = min;
    inp.max = max;
    inp.value = min;

    const disp = document.createElement('span');
    disp.className = 'param-value';
    disp.textContent = min;

    inp.addEventListener('input', () => {
        disp.textContent = inp.value;
        midi.seqCC(subCmd, parseInt(inp.value, 10));
    });

    row.appendChild(inp);
    row.appendChild(disp);
    wrap.appendChild(lbl);
    wrap.appendChild(row);
    return wrap;
}

function buildToggle(label, onChange) {
    const wrap = document.createElement('div');
    wrap.className = 'param';

    const lbl = document.createElement('span');
    lbl.className = 'param-label';
    lbl.textContent = label;

    const btn = document.createElement('button');
    btn.className = 'toggle-btn';
    btn.textContent = 'Off';

    let on = false;
    btn.addEventListener('click', () => {
        on = !on;
        btn.textContent = on ? 'On' : 'Off';
        btn.classList.toggle('active', on);
        onChange(on);
    });

    wrap.appendChild(lbl);
    wrap.appendChild(btn);
    return wrap;
}

function buildGlobalSection() {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Sequencer & Global';
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = 'voice-body';

    // -- Pattern group --
    const patGroup = document.createElement('div');
    patGroup.className = 'group';
    const patH = document.createElement('h3');
    patH.textContent = 'Pattern';
    patGroup.appendChild(patH);

    const patGrid = document.createElement('div');
    patGrid.className = 'param-grid';
    patGrid.appendChild(buildSeqSlider('Shuffle',          0x25));
    patGrid.appendChild(buildSeqSlider('Quantise',         0x22));
    patGrid.appendChild(buildSeqSlider('Transpose Amount', 0x43));
    patGrid.appendChild(buildToggle('Transpose On/Off', on => midi.seqCC(0x44, on ? 1 : 0)));
    patGrid.appendChild(buildSeqSlider('Loop',             0x45));
    patGrid.appendChild(buildSeqSlider('Pattern Beat',     0x1d));
    patGrid.appendChild(buildSeqSlider('Pattern Next',     0x1e));
    patGrid.appendChild(buildToggle('Record',     on => midi.seqCC(0x1b, on ? 1 : 0)));
    patGrid.appendChild(buildToggle('Bar Reset',  on => midi.seqCC(0x32, on ? 1 : 0)));
    patGroup.appendChild(patGrid);
    body.appendChild(patGroup);

    // -- Track settings table --
    const trackGroup = document.createElement('div');
    trackGroup.className = 'group';
    const trackH = document.createElement('h3');
    trackH.textContent = 'Track Settings';
    trackGroup.appendChild(trackH);

    const table = document.createElement('table');
    table.className = 'track-table';

    const thead = table.createTHead();
    const hrow = thead.insertRow();
    hrow.appendChild(document.createElement('th')); // label column
    for (const name of SEQ_TRACKS) {
        const th = document.createElement('th');
        th.textContent = name;
        hrow.appendChild(th);
    }

    const tbody = table.createTBody();

    // Mute
    const muteRow = tbody.insertRow();
    muteRow.insertCell().textContent = 'Mute';
    SEQ_TRACKS.forEach((_, i) => {
        const cell = muteRow.insertCell();
        const btn = document.createElement('button');
        btn.className = 'mute-btn';
        btn.textContent = '—';
        btn.addEventListener('click', () => {
            muteState[i] = !muteState[i];
            btn.classList.toggle('muted', muteState[i]);
            btn.textContent = muteState[i] ? 'M' : '—';
            midi.muteTrack(i, muteState[i]);
        });
        cell.appendChild(btn);
    });

    // Length
    const lenRow = tbody.insertRow();
    lenRow.insertCell().textContent = 'Length';
    SEQ_TRACKS.forEach((_, i) => {
        const cell = lenRow.insertCell();
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.min = 1;
        inp.max = 16;
        inp.value = 16;
        inp.className = 'track-num';
        inp.addEventListener('change', () => midi.setTrackLength(i, parseInt(inp.value, 10)));
        cell.appendChild(inp);
    });

    // MIDI Channel
    const chanRow = tbody.insertRow();
    chanRow.insertCell().textContent = 'MIDI Ch';
    SEQ_TRACKS.forEach((_, i) => {
        const cell = chanRow.insertCell();
        const sel = document.createElement('select');
        sel.className = 'track-sel';
        sel.appendChild(new Option('Off', 'off'));
        for (let ch = 1; ch <= 16; ch++) sel.appendChild(new Option(ch, ch - 1));
        sel.addEventListener('change', () => {
            if (sel.value === 'off') midi.setMidiChanOff(i);
            else midi.setMidiChan(i, parseInt(sel.value, 10));
        });
        cell.appendChild(sel);
    });

    // MIDI Note
    const noteRow = tbody.insertRow();
    noteRow.insertCell().textContent = 'MIDI Note';
    SEQ_TRACKS.forEach((_, i) => {
        const cell = noteRow.insertCell();
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.min = 0;
        inp.max = 127;
        inp.value = 36 + i;
        inp.className = 'track-num';
        inp.addEventListener('change', () => midi.setTrackNote(i, parseInt(inp.value, 10)));
        cell.appendChild(inp);
    });

    trackGroup.appendChild(table);
    body.appendChild(trackGroup);

    // -- Roll group --
    const rollGroup = document.createElement('div');
    rollGroup.className = 'group';
    const rollH = document.createElement('h3');
    rollH.textContent = 'Roll';
    rollGroup.appendChild(rollH);

    const rollGrid = document.createElement('div');
    rollGrid.className = 'param-grid';
    rollGrid.appendChild(buildSeqSlider('Rate',     0x11));
    rollGrid.appendChild(buildSeqSlider('Mode',     0x42));
    rollGrid.appendChild(buildSeqSlider('Note',     0x40));
    rollGrid.appendChild(buildSeqSlider('Velocity', 0x41));
    rollGroup.appendChild(rollGrid);
    body.appendChild(rollGroup);

    details.appendChild(body);
    return details;
}

function buildUI() {
    const container = document.getElementById('voices');
    container.innerHTML = '';

    for (const voice of VOICES) {
        const el = buildVoiceSection(voice);
        if (el) container.appendChild(el);
    }

    container.appendChild(buildGlobalSection());
}

// --- Event wiring ---

document.getElementById('btn-connect').addEventListener('click', async () => {
    const inId  = document.getElementById('sel-input').value;
    const outId = document.getElementById('sel-output').value;
    if (!inId || !outId) { setStatus('Select input and output ports'); return; }

    if (midi.connect(inId, outId)) {
        setStatus('Connected — enabling headless mode…');
        midi.enableHeadless();
        setStatus('Connected');
        document.getElementById('btn-dump').disabled = false;
        document.getElementById('btn-runstop').disabled = false;
        document.getElementById('bpm-input').disabled = false;
        document.getElementById('btn-connect').textContent = 'Reconnect';
    } else {
        setStatus('Connection failed');
    }
});

document.getElementById('btn-dump').addEventListener('click', () => {
    setStatus('Requesting dump…');
    midi.requestDump();
});

let running = false;
document.getElementById('btn-runstop').addEventListener('click', () => {
    running = !running;
    midi.runStop(running);
    document.getElementById('btn-runstop').textContent = running ? '⏹ Stop' : '▶ Run';
});

document.getElementById('bpm-input').addEventListener('change', (e) => {
    const bpm = parseInt(e.target.value, 10);
    if (bpm >= 1 && bpm <= 300) midi.setBpm(bpm);
});

// --- Boot ---

(async () => {
    buildUI();

    const ok = await midi.init();
    if (!ok) {
        setStatus('Web MIDI not available — use Chrome or Edge');
        return;
    }

    populatePorts();
    setStatus('Select MIDI ports and connect');
})();
