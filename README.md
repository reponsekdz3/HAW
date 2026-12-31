# HAW — How Africa Wished

HAW is a fictional Africa-wide grand-strategy and tactical simulation. It combines a continent map, nation selection, campaign progression, resource management, diplomacy, tactical encounters, visual effects, audio feedback and optional cloud-backed player records.

> **Fictional simulation:** all campaigns, outcomes, damage values and battle events are generated game scenarios. They are not live intelligence, real-world operational data, or instructions for real-world violence.

## Experience

- Select a playable nation and lead a persistent campaign.
- Explore an Africa map with country selection, zoom and pan.
- Manage campaign resources, upgrades, diplomacy and alliances.
- Play fictional tactical encounters with animated effects and audio feedback.
- Review campaign history and personal progress when signed in.
- Desktop: move with **WASD / arrow keys**; aim with the pointer; hold left-click or Space to fire.
- Mobile: use the on-screen directional pad to move; drag/tap the battlefield to aim and hold to fire. The command deck remains touch-operable.
- Keyboard shortcuts do not trigger while typing in text fields, and held-key repeat will not repeatedly spend command points.
- Reduced-motion and high-contrast preferences are respected.

## Controls

- **Enter / Space:** advance from the title screen.
- **P / Escape:** pause or resume.
- **M:** mute or unmute audio.
- **1 / 2 / 3 / 4:** change campaign simulation speed (3 and 4 use the fastest supported setting).
- **R:** reset the map view while playing.
- **Map:** select a country; drag to pan; use the on-screen zoom controls or supported trackpad gestures.

Controls can vary by screen and device. Use the in-game interface as the source of truth.

## Development

Requirements: Node.js compatible with the Vite version in `package.json`.

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

TypeScript check:

```bash
npm run lint
```

## Configuration and data

Firebase-backed features require the appropriate Firebase project configuration and deployed Firestore rules. Do not commit private service-account credentials, private keys, or production secrets. Review Firebase rules and environment configuration before enabling public access or deploying.

## Scope and safety

HAW is designed as entertainment and fictional strategy gameplay. It does not provide real-world targeting, weapons guidance, intelligence gathering, military command integration, or operational planning. Do not use real classified or sensitive operational information as game content.

## License

See the repository's license files, if present.
