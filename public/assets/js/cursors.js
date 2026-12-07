// Cmail — the cursor wardrobe (v3.2.8).
// The pointer stops being an accident of the OS and becomes part of the
// room's look: a small wardrobe of glass-drawn cursors, each with a main
// face and a "hand" face for the things one can press. Choice lives in
// localStorage, applies before the first paint (no flicker), and every
// design is an inline SVG data-URI — no network, no asset, no request.
// The I-beam stays native inside text fields: pretty must never cost
// usability.
export const CURSORS = [
  { id: 'default', key: 'cursorDefault' },
  { id: 'orb', key: 'cursorOrb' },
  { id: 'heart', key: 'cursorHeart' },
  { id: 'star', key: 'cursorStar' },
  { id: 'paw', key: 'cursorPaw' },
  { id: 'gem', key: 'cursorGem' },
  { id: 'comet', key: 'cursorComet' },
];

const LS_KEY = 'cmail_cursor';

// every face: main (everywhere) + hand (things one can press). 32 px, the
// hotspot sits where the eye expects the point to live.
const FACES = {
  orb: {
    hot: [16, 16],
    main: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><radialGradient id="g" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#bfeaff"/><stop offset=".45" stop-color="#5fc8ef"/><stop offset="1" stop-color="#1f7fb8"/></radialGradient></defs><circle cx="16" cy="16" r="11" fill="url(#g)" stroke="#ffffff" stroke-opacity=".9" stroke-width="1.6"/><ellipse cx="12" cy="11.5" rx="4" ry="2.6" fill="#ffffff" fill-opacity=".75" transform="rotate(-24 12 11.5)"/></svg>',
    hand: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><radialGradient id="g" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#d8f4ff"/><stop offset=".45" stop-color="#6fd2f5"/><stop offset="1" stop-color="#1f7fb8"/></radialGradient></defs><circle cx="16" cy="16" r="14" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="1.4"/><circle cx="16" cy="16" r="10" fill="url(#g)" stroke="#ffffff" stroke-opacity=".95" stroke-width="1.6"/><ellipse cx="12.4" cy="11.8" rx="3.6" ry="2.3" fill="#ffffff" fill-opacity=".8" transform="rotate(-24 12.4 11.8)"/></svg>',
  },
  heart: {
    hot: [16, 12],
    main: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9db8"/><stop offset="1" stop-color="#e8346d"/></linearGradient></defs><path d="M16 26C8.6 20.4 4.5 15.8 4.5 10.9 4.5 7.2 7.4 4.5 10.9 4.5c2.1 0 4 1 5.1 2.7a6.2 6.2 0 0 1 5.1-2.7c3.5 0 6.4 2.7 6.4 6.4 0 4.9-4.1 9.5-11.5 15.1z" fill="url(#g)" stroke="#ffffff" stroke-opacity=".9" stroke-width="1.5"/><ellipse cx="10.5" cy="9.5" rx="2.6" ry="1.6" fill="#ffffff" fill-opacity=".7" transform="rotate(-20 10.5 9.5)"/></svg>',
    hand: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb3c9"/><stop offset="1" stop-color="#ee4478"/></linearGradient></defs><circle cx="16" cy="16" r="14" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="1.4"/><path d="M16 26C8.6 20.4 4.5 15.8 4.5 10.9 4.5 7.2 7.4 4.5 10.9 4.5c2.1 0 4 1 5.1 2.7a6.2 6.2 0 0 1 5.1-2.7c3.5 0 6.4 2.7 6.4 6.4 0 4.9-4.1 9.5-11.5 15.1z" fill="url(#g)" stroke="#ffffff" stroke-opacity=".95" stroke-width="1.5"/></svg>',
  },
  star: {
    hot: [16, 14],
    main: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset="1" stop-color="#f0a41f"/></linearGradient></defs><path d="M16 3l3.5 7.6 8.5 1-6.2 5.9 1.6 8.5-7.4-4.2-7.4 4.2 1.6-8.5L4 11.6l8.5-1z" fill="url(#g)" stroke="#ffffff" stroke-opacity=".9" stroke-width="1.4" stroke-linejoin="round"/><circle cx="12.4" cy="11.6" r="1.6" fill="#ffffff" fill-opacity=".8"/></svg>',
    hand: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c2"/><stop offset="1" stop-color="#f4b02c"/></linearGradient></defs><circle cx="16" cy="16" r="14" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="1.4"/><path d="M16 4l3.2 7 7.8 1-5.7 5.4 1.5 7.8-6.8-3.8-6.8 3.8 1.5-7.8L4.9 12l7.8-1z" fill="url(#g)" stroke="#ffffff" stroke-opacity=".95" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  },
  paw: {
    hot: [16, 16],
    main: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdb6ff"/><stop offset="1" stop-color="#8a5cf0"/></linearGradient></defs><ellipse cx="16" cy="19.5" rx="6.6" ry="5.6" fill="url(#g)" stroke="#ffffff" stroke-opacity=".9" stroke-width="1.4"/><ellipse cx="8.6" cy="11.8" rx="2.7" ry="3.4" fill="url(#g)" stroke="#ffffff" stroke-opacity=".9" stroke-width="1.3" transform="rotate(-14 8.6 11.8)"/><ellipse cx="14" cy="8.6" rx="2.7" ry="3.5" fill="url(#g)" stroke="#ffffff" stroke-opacity=".9" stroke-width="1.3"/><ellipse cx="19.6" cy="8.8" rx="2.7" ry="3.5" fill="url(#g)" stroke="#ffffff" stroke-opacity=".9" stroke-width="1.3" transform="rotate(8 19.6 8.8)"/><ellipse cx="24" cy="12.4" rx="2.5" ry="3.2" fill="url(#g)" stroke="#ffffff" stroke-opacity=".9" stroke-width="1.3" transform="rotate(16 24 12.4)"/></svg>',
    hand: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dcc9ff"/><stop offset="1" stop-color="#9266f2"/></linearGradient></defs><circle cx="16" cy="16" r="14.5" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="1.3"/><ellipse cx="16" cy="20" rx="6" ry="5" fill="url(#g)" stroke="#ffffff" stroke-opacity=".95" stroke-width="1.4"/><ellipse cx="9" cy="12.4" rx="2.4" ry="3" fill="url(#g)" stroke="#ffffff" stroke-opacity=".95" stroke-width="1.2" transform="rotate(-14 9 12.4)"/><ellipse cx="14" cy="9.4" rx="2.4" ry="3.1" fill="url(#g)" stroke="#ffffff" stroke-opacity=".95" stroke-width="1.2"/><ellipse cx="19.2" cy="9.6" rx="2.4" ry="3.1" fill="url(#g)" stroke="#ffffff" stroke-opacity=".95" stroke-width="1.2" transform="rotate(8 19.2 9.6)"/><ellipse cx="23.2" cy="12.8" rx="2.2" ry="2.8" fill="url(#g)" stroke="#ffffff" stroke-opacity=".95" stroke-width="1.2" transform="rotate(16 23.2 12.8)"/></svg>',
  },
  gem: {
    hot: [16, 16],
    main: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b6fff4"/><stop offset="1" stop-color="#12a9b5"/></linearGradient></defs><path d="M10 8h12l5 7-11 13L5 15z" fill="url(#g)" stroke="#ffffff" stroke-opacity=".92" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 8l6 7-6 7-5-7z" fill="#ffffff" fill-opacity=".28"/><path d="M22 8l-6 7 6 7 5-7z" fill="#ffffff" fill-opacity=".14"/></svg>',
    hand: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9fff7"/><stop offset="1" stop-color="#17b3bf"/></linearGradient></defs><circle cx="16" cy="16" r="14.5" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="1.3"/><path d="M10.5 9h11l4.4 6.4L16 26.6 6.1 15.4z" fill="url(#g)" stroke="#ffffff" stroke-opacity=".95" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  },
  comet: {
    hot: [21, 11],
    main: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><linearGradient id="g" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#2fd8c2" stop-opacity="0"/><stop offset="1" stop-color="#2fd8c2"/></linearGradient><radialGradient id="h" cx="40%" cy="35%" r="80%"><stop offset="0" stop-color="#eafffb"/><stop offset=".5" stop-color="#57e6cf"/><stop offset="1" stop-color="#0f9d8f"/></radialGradient></defs><path d="M22.5 9.5 4 27l20-13.2z" fill="url(#g)"/><circle cx="21.5" cy="10.5" r="7" fill="url(#h)" stroke="#ffffff" stroke-opacity=".92" stroke-width="1.5"/><circle cx="19.4" cy="8.2" r="2" fill="#ffffff" fill-opacity=".85"/></svg>',
    hand: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><linearGradient id="g" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#2fd8c2" stop-opacity="0"/><stop offset="1" stop-color="#3fe6d0"/></linearGradient><radialGradient id="h" cx="40%" cy="35%" r="80%"><stop offset="0" stop-color="#f2fffd"/><stop offset=".5" stop-color="#66ecd6"/><stop offset="1" stop-color="#10a898"/></radialGradient></defs><circle cx="16" cy="16" r="14.5" fill="none" stroke="#ffffff" stroke-opacity=".4" stroke-width="1.2"/><path d="M22.5 9.5 5 26l19.2-12.6z" fill="url(#g)"/><circle cx="21.5" cy="10.5" r="6.4" fill="url(#h)" stroke="#ffffff" stroke-opacity=".95" stroke-width="1.5"/></svg>',
  },
};

const uriAt = (svg, hx, hy) => `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hx} ${hy}, auto`;

export function currentCursor() { return localStorage.getItem(LS_KEY) || 'default'; }

// apply(id) — paints the wardrobe choice onto the document. The CSS reads
// --cur-main / --cur-hand; 'default' clears both and removes the attribute,
// so the native pointer breathes again.
export function applyCursor(id) {
  const html = document.documentElement;
  const face = FACES[id];
  if (!face) { id = 'default'; }
  if (id === 'default' || !face) {
    html.style.removeProperty('--cur-main');
    html.style.removeProperty('--cur-hand');
    html.dataset.cursor = 'default';
  } else {
    html.style.setProperty('--cur-main', uriAt(face.main, face.hot[0], face.hot[1]));
    html.style.setProperty('--cur-hand', uriAt(face.hand, face.hot[0], face.hot[1]));
    html.dataset.cursor = id;
  }
  localStorage.setItem(LS_KEY, id);
}

// a face enlarged for the picker's tiles (the same drawing, 64 px stage)
export function cursorPreview(id) {
  const face = FACES[id];
  if (!face) return '';
  return `data:image/svg+xml,${encodeURIComponent(face.main)}`;
}

export const HAS_DESIGN = (id) => id !== 'default' && !!FACES[id];
