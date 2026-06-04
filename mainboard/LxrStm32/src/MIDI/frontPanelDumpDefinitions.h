#ifndef FRONT_PANEL_DUMP_DEFINITIONS_H
#define FRONT_PANEL_DUMP_DEFINITIONS_H

#include <stdint.h>

static const uint8_t fps_voiceParams_drum1[] = {
    1,           /* Wave */
    8,  9,       /* Coarse Fine */
    20,          /* ModWave */
    82, 83,      /* FMAmt FMFreq */
    134,         /* Mod/Mix */
    37, 43, 128, /* FilterFreq Res FiltDrive */
    191,         /* FilterType */
    49, 50, 62,  /* VeloAtk VeloDcy Slope */
    221,         /* EnvPos */
    70, 74, 78,  /* VModDcy VModAmt VModPS */
    137, 143,    /* VolModOO VeloModAmt */
    88, 94, 102, 108,  /* Vol Pan Drive Decim */
    215,         /* AudioOut */
    115, 121,    /* LFOFreq LFOAmt */
    155, 161,    /* LFOWave LFOVoice */
    173, 179, 185,     /* LFORetrig Sync Offset */
    197, 203, 209,     /* TransVol TransWave TransFreq */
    229,         /* Morph */
};

static const uint8_t fps_voiceParams_drum2[] = {
    2,           /* Wave */
    10, 11,      /* Coarse Fine */
    21,          /* ModWave */
    84, 85,      /* FMAmt FMFreq */
    135,         /* Mod/Mix */
    38, 44, 129, /* FilterFreq Res FiltDrive */
    192,         /* FilterType */
    51, 52, 63,  /* VeloAtk VeloDcy Slope */
    222,         /* EnvPos */
    71, 75, 79,  /* VModDcy VModAmt VModPS */
    138, 144,    /* VolModOO VeloModAmt */
    89, 95, 103, 109,  /* Vol Pan Drive Decim */
    216,         /* AudioOut */
    116, 122,    /* LFOFreq LFOAmt */
    156, 162,    /* LFOWave LFOVoice */
    174, 180, 186,     /* LFORetrig Sync Offset */
    198, 204, 210,     /* TransVol TransWave TransFreq */
    230,         /* Morph */
};

static const uint8_t fps_voiceParams_drum3[] = {
    3,           /* Wave */
    12, 13,      /* Coarse Fine */
    22,          /* ModWave */
    86, 87,      /* FMAmt FMFreq */
    136,         /* Mod/Mix */
    39, 45, 130, /* FilterFreq Res FiltDrive */
    193,         /* FilterType */
    53, 54, 64,  /* VeloAtk VeloDcy Slope */
    223,         /* EnvPos */
    72, 76, 80,  /* VModDcy VModAmt VModPS */
    139, 145,    /* VolModOO VeloModAmt */
    90, 96, 104, 110,  /* Vol Pan Drive Decim */
    217,         /* AudioOut */
    117, 123,    /* LFOFreq LFOAmt */
    157, 163,    /* LFOWave LFOVoice */
    175, 181, 187,     /* LFORetrig Sync Offset */
    199, 205, 211,     /* TransVol TransWave TransFreq */
    231,         /* Morph */
};

static const uint8_t fps_voiceParams_snare[] = {
    4,           /* Wave */
    14, 15,      /* Coarse Fine */
    27, 28, 68,  /* NoiseFreq NoiseMix Repeat */
    40, 46, 131, 194,  /* FilterFreq Res FiltDrive FilterType */
    55, 56, 65, 224,   /* VeloAtk VeloDcy Slope EnvPos */
    73, 77, 81,  /* VModDcy VModAmt VModPS */
    140, 146,    /* VolModOO VeloModAmt */
    91, 99, 105, 111,  /* Vol Pan Drive Decim */
    218,         /* AudioOut */
    118, 124,    /* LFOFreq LFOAmt */
    158, 164,    /* LFOWave LFOVoice */
    176, 182, 188,     /* LFORetrig Sync Offset */
    200, 206, 212,     /* TransVol TransWave TransFreq */
    232,         /* Morph */
};

static const uint8_t fps_voiceParams_cymbal[] = {
    6,           /* Wave */
    16, 17,      /* Coarse Fine */
    23, 24,      /* ModWave1 ModWave2 */
    29, 30,      /* Freq1 Freq2 */
    31, 32,      /* Gain1 Gain2 */
    41, 47, 132, /* FilterFreq Res FiltDrive */
    195,         /* FilterType */
    57, 58, 66,  /* VeloAtk VeloDcy Slope */
    225,         /* EnvPos */
    69,          /* Repeat */
    141, 147,    /* VolModOO VeloModAmt */
    92, 100, 106, 112, /* Vol Pan Drive Decim */
    219,         /* AudioOut */
    119, 125,    /* LFOFreq LFOAmt */
    159, 165,    /* LFOWave LFOVoice */
    177, 183, 189,     /* LFORetrig Sync Offset */
    201, 207, 213,     /* TransVol TransWave TransFreq */
    233,         /* Morph */
};

static const uint8_t fps_voiceParams_hat[] = {
    7,           /* Wave */
    18, 19,      /* Coarse Fine */
    25, 26,      /* ModWave1 ModWave2 */
    33, 34,      /* Freq1 Freq2 */
    35, 36,      /* Gain1 Gain2 */
    42, 48, 133, /* FilterFreq Res FiltDrive */
    196,         /* FilterType */
    59,          /* VeloAtk */
    60, 61,      /* VeloDcyOpen VeloDcyClose */
    67,          /* Slope */
    226,         /* EnvPos */
    142, 148,    /* VolModOO VeloModAmt */
    93, 101, 107, 113, /* Vol Pan Drive Decim */
    220,         /* AudioOut */
    120, 126,    /* LFOFreq LFOAmt */
    160, 166,    /* LFOWave LFOVoice */
    178, 184, 190,     /* LFORetrig Sync Offset */
    202, 208, 214,     /* TransVol TransWave TransFreq */
    234,         /* Morph */
};


#endif /* FRONT_PANEL_DUMP_DEFINITIONS_H */
