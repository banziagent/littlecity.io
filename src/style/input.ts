// How the pointer is read (design section 7, "Actions"). Owner: Interface.
// Distances are CSS pixels, times are milliseconds.

import { defineStyle } from '@/core/style';

export const INPUT = defineStyle(
  'input',
  {
    /** Mouse: press and release within this many pixels is a click; further is a drag. */
    clickSlop: 5,
    /** Touch: a tap stays within this many pixels; any press lifted before the long press fires is a tap. */
    tapSlop: 10,
    /** Touch: holding still this long erases. */
    longPressMs: 450,
    /** Touch: the ring under a held finger starts filling this long after it went down (a quick tap shows none). */
    pressRingMs: 120,
    /** Touch: two fingers each move half this far (pixels) before they choose between tilting and the rest. */
    twoFingerSlop: 8,
    /** Touch: two fingers twist this many degrees before the town starts turning with them. */
    twistStart: 15,
    /** Touch fling: the speed of a drag is read over its last this many milliseconds… */
    flingWindowMs: 90,
    /** …and is nothing if the finger had stopped this long before it lifted. */
    flingStillMs: 60,
    /** Slower than this (pixels per millisecond, degrees per millisecond for a twist) is no fling. */
    flingMinSpeed: 0.25,
    flingMinTurn: 0.03,
    /** Seconds for a fling's speed to fall to about a third (larger glides further). */
    flingGlide: 0.42,
    /** Touch: a twist that ends this close (degrees) to a straight view settles on it. */
    straightSnap: 10,
    /** Fences and walls: the outer part of a top face, on each side, that means "this edge". */
    edgeStrip: 0.25,
    /** Degrees of orbit per pixel dragged. */
    orbitYaw: 0.4,
    orbitPitch: 0.3,
    /** Zoom per wheel pixel (exponent), for a plain scroll and for a trackpad pinch. */
    wheelZoom: 0.0015,
    pinchZoom: 0.01,
    /** Held length (design section 7): a trackpad scroll of this many pixels is one step of length… */
    lengthScroll: 40,
    /** …and one wheel event this big or bigger is a mouse-wheel notch: always exactly one step. */
    wheelNotch: 50,
    /** The most ✨ markers drawn at once while the Change tool is selected. */
    maxMarkers: 240,
  },
  {
    clickSlop: [1, 20, 1],
    tapSlop: [2, 30, 1],
    longPressMs: [200, 1000, 10],
    pressRingMs: [0, 400, 10],
    twoFingerSlop: [2, 30, 1],
    twistStart: [0, 45, 1],
    flingWindowMs: [30, 200, 5],
    flingStillMs: [20, 200, 5],
    flingMinSpeed: [0.05, 1.5, 0.05],
    flingMinTurn: [0.005, 0.2, 0.005],
    flingGlide: [0.1, 1.2, 0.02],
    straightSnap: [0, 30, 1],
    edgeStrip: [0.05, 0.45, 0.01],
    orbitYaw: [0.1, 1, 0.05],
    orbitPitch: [0.1, 1, 0.05],
    wheelZoom: [0.0002, 0.006, 0.0001],
    pinchZoom: [0.002, 0.03, 0.001],
    lengthScroll: [10, 120, 1],
    wheelNotch: [20, 200, 1],
    maxMarkers: [20, 600, 10],
  },
);
