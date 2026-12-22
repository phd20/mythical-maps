/** Tests run in Node, which has no `window`; the plugin reads timers and globals from it. */
Object.assign(globalThis, { window: globalThis });
