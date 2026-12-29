# Heavy Machinery

Open **Settings → Sound mixer** during a pause or from the title. The six sliders change the live mix and save on this device. **Small speakers** rolls off deep bass, lifts the midrange and compresses loud peaks. **Dispatch radio** starts on with **Dispatch voice** at 86%. Choose **Off** to silence dispatch calls and their radio clicks without muting sirens. Choose **On** to restore the voice level. **Reset mix** restores full range and the default levels, including dispatch. The on-screen notices carry the meaning of each call. The **Vehicles** slider controls the radio key clicks, squelch and sirens separately. **Sound check** auditions sixteen effects with the selected settings.

## Listening checks

1. Start [the ranch](http://localhost:5173/?sandbox=1&ranch=1&weather=clear&season=summer). Let the engine idle. Press W and hold Space until the south wall gives way. Back up with S. Listen for the change in engine load and the smaller roof and debris impacts after reversing.
2. Compare the same drive at street and overview zoom. On a populated map, follow a passing car and let a standing building pass between the camera and the car. In a storm, compare rain on the machine with the water and steam near a ruptured tank.
3. During a challenge, listen for a response wave. Turn off Dispatch radio, reload, and confirm the notices and sirens still work without the chatter. Turn the radio back on. Pause in the middle of a collapse. The machine, sirens, radio and delayed debris should fall silent. Return to play and check that ignition does not repeat.
4. Run `npm test -- src/audio` and `node scripts/verify-audio.mjs`. The second command runs headless Chromium against a temporary local server. It checks every decoded clip, dispatch defaults and saved preferences, controls at landscape phone width, grouped collapse playback, mute, pause and recovery. Run `npm run build` followed by `npm run test:pwa` for packaging.

## Audio path

The first menu gesture unlocks one Web Audio context and loads the machine bank for interface cues. The mixer loads other banks as needed for samples. Entering a site keeps that context and the saved mix, then prepares the remaining gameplay audio. The service worker caches all four files for offline play independently of decoding. AudioBus retains lightweight synthesis for startup, unavailable banks and special effects. Stage reads the existing simulation events and clocks. It never writes simulation state or draws from the simulation random stream.

The machine follows throttle, track speed, resistance, steering, heat, blade load, ground and attachments. County checks local buildings, power, mounted equipment, weather, traffic, patrols, hazards and the visible spotter. Climate and selected city plans influence the shared regional sounds. The listener moves toward the camera at wide zoom. Walls attenuate and filter distant sources until they fall.

Each channel limits overlapping one-shots. A collapse uses the strongest nearby event in a batch, the number of pieces and material to select a main failure and staggered debris. A tower losing its supports gets a warning groan. Its first floor triggers one full collapse sound, with later floor impacts adding material-specific debris. Large close impacts and dispatch chatter briefly lower machine, traffic and environment levels. Damage, rewards, camera shake and haptics still process individual events.

## Assets

The original effects and dispatcher performances were created with OpenAI Sound for this game. They were trimmed, leveled and edited into four mono MP3 banks at 24 kHz. The machine bank includes the office and shop. Demolition includes structural failures and hazards. County includes environmental and vehicle sounds. Dispatch contains ten distinct calls assembled from short, repitched fragments of the original performances. Pitch glides, clipped peaks, narrowband filtering, brief dropouts and radio hiss are baked into the clips. Each call starts 300 ms after keying the mic. Its duration in the cue index sets the closing click and the return of the background sounds. No score was added.

`src/audio/cues.ts` indexes each clip by offset and length in seconds. A short reference pulse at 50 ms precedes all playable material to compensate for decoder padding. Keep the pulse and the silent gap before the first cue when repacking. Loops use crossfaded seams. The mixer decodes each bank once and slices it into separate buffers. The dispatcher bank is decoded when enabled. The service worker caches all four hashed assets for offline play.
