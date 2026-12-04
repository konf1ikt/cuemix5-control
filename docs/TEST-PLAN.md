# Validation and rebuild plan

This plan is intentionally conservative. The recovered bridge changes live mixer state, and the protocol notes have not yet been revalidated on the current installation.

## Phase 1: verify the environment

- [ ] Record the installed CueMix 5 version and whether the UltraLite-mk5 is connected.
- [ ] Confirm CueMix is open and its renderer is fully initialized before testing any injected JavaScript.
- [ ] Confirm the current hardware address and whether TCP port `1280` is still used for the interface-side WebSocket connection.
- [ ] Re-check whether the local CueMix proxy at `127.0.0.1:1281` exists and whether the path `/UL5XXXXXXX` is still valid.

## Phase 2: verify renderer state without writing

- [ ] In CueMix's renderer developer console, inspect whether `gApp` exists.
- [ ] Inspect `gApp.appdata.datastore.ds.kiMixFader.v` and record the type and length of the array.
- [ ] Inspect `gApp.appdata.datastore.ds.kiMixMute.v` and record the type and length of the array.
- [ ] Inspect `gApp.appdata.datastore.ds.koBusFader.v` and `koBusMute` separately.
- [ ] Compare the observed array indices with `MATRIX-NOTES.md`; do not assume the historical index map is unchanged.

## Phase 3: isolated channel test

- [ ] Choose a channel whose output is safe to adjust and whose index has been verified in the live arrays.
- [ ] Record its current fader and mute values.
- [ ] Test one `up` action and verify the expected `+0.05` change.
- [ ] Test one `down` action and verify the expected `-0.05` change.
- [ ] Test the lower and upper clamps only in a safe test condition.
- [ ] Test mute once, inspect the resulting state, then restore the original state.
- [ ] Confirm that the HTTP response is not being mistaken for proof of a successful renderer write.

## Phase 4: rebuild and harden

- [ ] Decide whether the next implementation should retain the HTTP bridge or talk to the local CueMix WebSocket proxy directly.
- [ ] If retaining HTTP, bind to loopback, validate an explicit set of channel indices, and add reliable result/error handling.
- [ ] Add state-readback before implementing feedback LEDs or displayed fader levels.
- [ ] Add bus controls only after their datastore indices and write semantics are verified.
- [ ] Keep the recovered `src/motu-control.js` unchanged as the historical reference; place any new implementation in a separate file.

## Done criteria

The bridge is considered revalidated only when a test command changes the intended live CueMix control, a readback confirms the new state, and the test can be repeated without affecting an unintended channel or bus.
